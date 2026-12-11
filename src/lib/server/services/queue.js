import redis from '../redis.js';
import prisma from '../prisma.js';

/**
 * Initialize the queue in Redis by fetching WAITING candidates from Postgres
 */
export async function initializeQueue(panelId) {
    const candidates = await prisma.panelCandidate.findMany({
        where: { panelId, status: 'WAITING' },
        orderBy: { queueOrder: 'asc' },
        select: { candidateId: true },
    });

    const key = `room:${panelId}:queue`;
    await redis.del(key);

    if (candidates.length > 0) {
        await redis.rpush(key, ...candidates.map(c => c.candidateId));
    }
}

/**
 * Get current queue state for broadcasting
 */
export async function getQueueState(panelId) {
    const queue = await redis.lrange(`room:${panelId}:queue`, 0, -1);
    const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
    const estimatedTime = await calculateEstimatedWaitTime(panelId);

    return {
        queue,
        currentCandidate,
        estimatedTimePerCandidate: estimatedTime,
    };
}

/**
 * Move to the next candidate
 */
export async function nextCandidate(panelId) {
    // 1. Record duration of current interview and mark COMPLETED
    const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
    if (currentCandidate) {
        const joinedAt = await redis.get(`room:${panelId}:candidateJoinedAt`);
        if (joinedAt) {
            const duration = Date.now() - parseInt(joinedAt);
            await redis.rpush(`room:${panelId}:interviewTimes`, duration);
        }

        await prisma.panelCandidate.update({
            where: { panelId_candidateId: { panelId, candidateId: currentCandidate } },
            data: { status: 'COMPLETED', leftAt: new Date() },
        });
    }

    // 2. Pop next candidate
    const nextId = await redis.lpop(`room:${panelId}:queue`);

    if (nextId) {
        await redis.set(`room:${panelId}:currentCandidate`, nextId);
        await redis.set(`room:${panelId}:candidateJoinedAt`, Date.now().toString());
    } else {
        await redis.del(`room:${panelId}:currentCandidate`);
        await redis.del(`room:${panelId}:candidateJoinedAt`);
    }

    return { previousCandidate: currentCandidate, nextCandidate: nextId };
}

/**
 * Bring back the previous candidate
 */
export async function previousCandidate(panelId) {
    const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
    if (currentCandidate) {
        // Push current back to the front of the queue
        await redis.lpush(`room:${panelId}:queue`, currentCandidate);
        
        // Change status back to WAITING
        await prisma.panelCandidate.update({
            where: { panelId_candidateId: { panelId, candidateId: currentCandidate } },
            data: { status: 'WAITING', leftAt: null, joinedAt: null },
        });
    }

    // Find the last COMPLETED candidate
    const lastCompleted = await prisma.panelCandidate.findFirst({
        where: { panelId, status: 'COMPLETED' },
        orderBy: { leftAt: 'desc' },
    });

    if (lastCompleted) {
        await redis.set(`room:${panelId}:currentCandidate`, lastCompleted.candidateId);
        await prisma.panelCandidate.update({
            where: { id: lastCompleted.id },
            data: { status: 'IN_ROOM', leftAt: null },
        });
        return { restoredCandidate: lastCompleted.candidateId };
    }

    return { restoredCandidate: null };
}

/**
 * Skip current candidate
 */
export async function kickCandidate(panelId) {
    const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
    if (currentCandidate) {
        await prisma.panelCandidate.update({
            where: { panelId_candidateId: { panelId, candidateId: currentCandidate } },
            data: { status: 'SKIPPED', leftAt: new Date() },
        });
    }

    return nextCandidate(panelId);
}

/**
 * Skip a candidate who is waiting in queue
 */
export async function skipWaitingCandidate(panelId, candidateId) {
    await redis.lrem(`room:${panelId}:queue`, 0, candidateId);
    
    await prisma.panelCandidate.update({
        where: { panelId_candidateId: { panelId, candidateId } },
        data: { status: 'SKIPPED', leftAt: new Date() },
    });
}

/**
 * Reorder the queue
 */
export async function reorderQueue(panelId, newOrder) {
    const key = `room:${panelId}:queue`;
    const currentQueue = await redis.lrange(key, 0, -1);
    const currentSet = new Set(currentQueue);
    
    const valid = newOrder.every(id => currentSet.has(id)) && newOrder.length === currentQueue.length;
    if (!valid) throw new Error('Invalid reorder: IDs do not match current queue');

    await redis.del(key);
    if (newOrder.length > 0) {
        await redis.rpush(key, ...newOrder);
    }

    await prisma.$transaction(
        newOrder.map((candidateId, index) =>
            prisma.panelCandidate.update({
                where: { panelId_candidateId: { panelId, candidateId } },
                data: { queueOrder: index + 1 },
            })
        )
    );
}

/**
 * Calculate rolling average wait time
 */
export async function calculateEstimatedWaitTime(panelId) {
    const times = await redis.lrange(`room:${panelId}:interviewTimes`, 0, -1);
    if (times.length === 0) return 15 * 60; // default 15 mins if no data

    const durations = times.map(Number);
    const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
    return Math.round(avg / 1000); // Return in seconds
}

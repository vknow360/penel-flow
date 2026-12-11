import {
    getQueueState,
    nextCandidate,
    previousCandidate,
    kickCandidate,
    reorderQueue,
    skipWaitingCandidate
} from '../services/queue.js';
import redis from '../redis.js';

export function setupQueueHandlers(socket, io, peers) {
    // Used to map a user's ID to their socket connection
    socket.on('queue:joinWaiting', async ({ panelId, userId }, callback) => {
        try {
            socket.join(`waiting:${panelId}`);
            await redis.set(`socket:${userId}`, socket.id);
            
            const state = await getQueueState(panelId);
            socket.emit('queue:update', state);
            
            if (callback) callback({ success: true });
        } catch (err) {
            console.error('queue:joinWaiting error', err);
            if (callback) callback({ error: err.message });
        }
    });

    socket.on('queue:next', async ({ panelId }, callback) => {
        try {
            const result = await nextCandidate(panelId);

            // Disconnect previous candidate if they exist
            if (result.previousCandidate) {
                const prevSocketId = await redis.get(`socket:${result.previousCandidate}`);
                if (prevSocketId) {
                    io.to(prevSocketId).emit('room:kicked', { reason: 'Interview complete' });
                }
            }

            // Notify next candidate
            if (result.nextCandidate) {
                const nextSocketId = await redis.get(`socket:${result.nextCandidate}`);
                if (nextSocketId) {
                    io.to(nextSocketId).emit('queue:yourTurn', { panelId, timeout: 30000 });
                }

                // Start 30s server timeout to auto-skip if they don't join
                setTimeout(async () => {
                    const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
                    if (currentCandidate === result.nextCandidate) {
                        // Check if they actually joined the socket room
                        const roomSockets = await io.in(`panel:${panelId}`).fetchSockets();
                        const candidateInRoom = roomSockets.some(s => s.id === nextSocketId);
                        
                        if (!candidateInRoom) {
                            await kickCandidate(panelId);
                            const updatedState = await getQueueState(panelId);
                            io.to(`panel:${panelId}`).emit('queue:update', updatedState);
                            io.to(`waiting:${panelId}`).emit('queue:update', updatedState);
                            if (nextSocketId) io.to(nextSocketId).emit('queue:skipped');
                        }
                    }
                }, 30000);
            }

            const queueState = await getQueueState(panelId);
            io.to(`panel:${panelId}`).emit('queue:update', queueState);
            io.to(`waiting:${panelId}`).emit('queue:update', queueState);
            
            if (callback) callback({ success: true });
        } catch (err) {
            console.error('queue:next error', err);
            if (callback) callback({ error: err.message });
        }
    });

    socket.on('queue:prev', async ({ panelId }, callback) => {
        try {
            const result = await previousCandidate(panelId);
            if (result.restoredCandidate) {
                // We don't auto-pull them back in via socket as they might have left the app,
                // but the queue updates to show they are the current candidate again.
                // We emit queue:update so if they are in the waiting room they see their position.
                
                // If the currently in-room candidate was pushed back to the queue
                const newQueueState = await getQueueState(panelId);
                const currentCandidateInRoom = newQueueState.queue[0]; // because previousCandidate puts them at index 0
                
                // Kick the currently active candidate back to waiting if they are in the room
                if (currentCandidateInRoom) {
                    const sockId = await redis.get(`socket:${currentCandidateInRoom}`);
                    if (sockId) {
                        io.to(sockId).emit('room:kicked', { reason: 'Returned to queue' });
                    }
                }
            }
            
            const queueState = await getQueueState(panelId);
            io.to(`panel:${panelId}`).emit('queue:update', queueState);
            io.to(`waiting:${panelId}`).emit('queue:update', queueState);
            
            if (callback) callback({ success: true });
        } catch (err) {
            console.error('queue:prev error', err);
            if (callback) callback({ error: err.message });
        }
    });

    socket.on('queue:kick', async ({ panelId }, callback) => {
        try {
            const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
            if (currentCandidate) {
                const sockId = await redis.get(`socket:${currentCandidate}`);
                if (sockId) {
                    io.to(sockId).emit('room:kicked', { reason: 'Skipped by interviewer' });
                }
            }
            
            await kickCandidate(panelId);
            
            const queueState = await getQueueState(panelId);
            io.to(`panel:${panelId}`).emit('queue:update', queueState);
            io.to(`waiting:${panelId}`).emit('queue:update', queueState);
            
            if (callback) callback({ success: true });
        } catch (err) {
            console.error('queue:kick error', err);
            if (callback) callback({ error: err.message });
        }
    });

    socket.on('queue:reorder', async ({ panelId, newOrder }, callback) => {
        try {
            await reorderQueue(panelId, newOrder);
            
            const queueState = await getQueueState(panelId);
            io.to(`panel:${panelId}`).emit('queue:update', queueState);
            io.to(`waiting:${panelId}`).emit('queue:update', queueState);
            
            if (callback) callback({ success: true });
        } catch (err) {
            console.error('queue:reorder error', err);
            if (callback) callback({ error: err.message });
        }
    });
}

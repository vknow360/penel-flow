import prisma from '$lib/server/prisma.js';
import { fail, redirect } from '@sveltejs/kit';

export const load = async ({ params }) => {
    const { id: driveId, panelId } = params;
    
    const panel = await prisma.panel.findUnique({
        where: { id: panelId, driveId },
        include: {
            drive: { select: { name: true, evaluationCriteria: true } },
            interviewers: {
                include: { interviewer: { select: { id: true, name: true, email: true } } }
            },
            candidates: {
                include: { candidate: { select: { id: true, name: true, email: true } } },
                orderBy: { queueOrder: 'asc' }
            }
        }
    });

    if (!panel) throw redirect(303, `/admin/drives/${driveId}`);

    const allInterviewers = await prisma.user.findMany({ where: { role: 'INTERVIEWER' }, select: { id: true, name: true, email: true } });
    const allCandidates = await prisma.user.findMany({ where: { role: 'CANDIDATE' }, select: { id: true, name: true, email: true } });

    return { panel, allInterviewers, allCandidates };
};

export const actions = {
    assignInterviewers: async ({ request, params }) => {
        const { panelId } = params;
        const data = await request.formData();
        const interviewerIdsStr = data.get('interviewerIds')?.toString() || '[]';
        
        let interviewerIds = [];
        try {
            interviewerIds = JSON.parse(interviewerIdsStr);
        } catch (e) {
            return fail(400, { assignError: 'Invalid interviewer selection' });
        }

        try {
            await prisma.$transaction([
                prisma.panelInterviewer.deleteMany({ where: { panelId } }),
                prisma.panelInterviewer.createMany({
                    data: interviewerIds.map(userId => ({
                        panelId,
                        interviewerId: userId,
                        assignedAt: new Date(),
                    })),
                }),
            ]);
            return { success: true };
        } catch (e) {
            console.error(e);
            return fail(500, { assignError: 'Failed to assign interviewers' });
        }
    },
    assignCandidates: async ({ request, params }) => {
        const { panelId } = params;
        const data = await request.formData();
        const candidateIdsStr = data.get('candidateIds')?.toString() || '[]';
        
        let candidateIds = [];
        try {
            candidateIds = JSON.parse(candidateIdsStr);
        } catch (e) {
            return fail(400, { assignError: 'Invalid candidate selection' });
        }

        try {
            await prisma.$transaction([
                prisma.panelCandidate.deleteMany({ where: { panelId } }),
                prisma.panelCandidate.createMany({
                    data: candidateIds.map((userId, index) => ({
                        panelId,
                        candidateId: userId,
                        queueOrder: index + 1,
                        status: 'WAITING',
                        assignedAt: new Date(),
                    })),
                }),
            ]);
            return { success: true };
        } catch (e) {
            console.error(e);
            return fail(500, { assignError: 'Failed to assign candidates' });
        }
    },
    reorderCandidates: async ({ request, params }) => {
        const { panelId } = params;
        const data = await request.formData();
        const candidateIdsStr = data.get('candidateIds')?.toString() || '[]';
        
        let candidateIds = [];
        try {
            candidateIds = JSON.parse(candidateIdsStr);
        } catch (e) {
            return fail(400, { reorderError: 'Invalid order data' });
        }

        try {
            await prisma.$transaction(
                candidateIds.map((userId, index) =>
                    prisma.panelCandidate.update({
                        where: { panelId_candidateId: { panelId, candidateId: userId } },
                        data: { queueOrder: index + 1 },
                    })
                )
            );
            return { success: true };
        } catch (e) {
            console.error(e);
            return fail(500, { reorderError: 'Failed to reorder candidates' });
        }
    }
};

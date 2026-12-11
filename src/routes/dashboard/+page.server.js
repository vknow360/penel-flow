import { redirect } from '@sveltejs/kit';
import { prisma } from '$lib/server/prisma.js';

export const load = async ({ locals }) => {
    if (!locals.user) {
        throw redirect(303, '/login');
    }

    let assignedPanels = [];
    const currentUserId = locals.user.id || locals.user.userId;

    if (locals.user.role === 'CANDIDATE') {
        const candidatePanels = await prisma.panelCandidate.findMany({
            where: { candidateId: currentUserId },
            include: {
                panel: {
                    include: { drive: true }
                }
            }
        });
        assignedPanels = candidatePanels.map(cp => ({
            ...cp.panel,
            queueOrder: cp.queueOrder,
            candidateStatus: cp.status
        }));
    } else if (locals.user.role === 'INTERVIEWER') {
        const interviewerPanels = await prisma.panelInterviewer.findMany({
            where: { interviewerId: currentUserId },
            include: {
                panel: {
                    include: { drive: true }
                }
            }
        });
        assignedPanels = interviewerPanels.map(ip => ip.panel);
    }

    return {
        user: locals.user,
        assignedPanels
    };
};

export const actions = {
    logout: async ({ cookies }) => {
        cookies.delete('accessToken', { path: '/' });
        cookies.delete('refreshToken', { path: '/' });
        throw redirect(303, '/login');
    }
};

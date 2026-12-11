import prisma from '$lib/server/prisma.js';
import { redirect } from '@sveltejs/kit';

export const load = async () => {
    const [
        totalDrives,
        activeDrives,
        activePanels,
        totalUsers,
        adminUsers,
        interviewerUsers,
        candidateUsers
    ] = await Promise.all([
        prisma.drive.count(),
        prisma.drive.count({ where: { status: 'ACTIVE' } }),
        prisma.panel.count({ where: { status: 'ACTIVE' } }),
        prisma.user.count(),
        prisma.user.count({ where: { role: 'ADMIN' } }),
        prisma.user.count({ where: { role: 'INTERVIEWER' } }),
        prisma.user.count({ where: { role: 'CANDIDATE' } })
    ]);

    return {
        stats: {
            totalDrives,
            activeDrives,
            activePanels,
            totalUsers,
            adminUsers,
            interviewerUsers,
            candidateUsers
        }
    };
};

export const actions = {
    logout: async ({ cookies }) => {
        cookies.delete('accessToken', { path: '/' });
        cookies.delete('refreshToken', { path: '/' });
        throw redirect(303, '/login');
    }
};

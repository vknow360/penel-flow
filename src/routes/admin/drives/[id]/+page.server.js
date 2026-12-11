import prisma from '$lib/server/prisma.js';
import { fail, redirect } from '@sveltejs/kit';

export const load = async ({ params }) => {
    const driveId = params.id;
    
    const drive = await prisma.drive.findUnique({
        where: { id: driveId },
        include: {
            panels: {
                include: {
                    _count: { select: { interviewers: true, candidates: true } }
                },
                orderBy: { createdAt: 'asc' }
            }
        }
    });

    if (!drive) throw redirect(303, '/admin/drives');

    return { drive };
};

export const actions = {
    createPanel: async ({ request, params }) => {
        const driveId = params.id;
        const data = await request.formData();
        const name = data.get('name')?.toString();

        if (!name) return fail(400, { error: 'Panel name is required' });

        try {
            await prisma.panel.create({
                data: {
                    name,
                    driveId,
                    status: 'PENDING'
                }
            });
            return { success: true };
        } catch (e) {
            return fail(500, { error: 'Failed to create panel' });
        }
    },
    updateStatus: async ({ request, params }) => {
        const driveId = params.id;
        const data = await request.formData();
        const status = data.get('status')?.toString();

        if (!['DRAFT', 'ACTIVE', 'COMPLETED'].includes(status)) {
            return fail(400, { error: 'Invalid status' });
        }

        try {
            if (status === 'COMPLETED') {
                await prisma.$transaction([
                    prisma.drive.update({ where: { id: driveId }, data: { status } }),
                    prisma.panel.updateMany({ where: { driveId }, data: { status: 'COMPLETED' } })
                ]);
            } else {
                await prisma.drive.update({ where: { id: driveId }, data: { status } });
            }
            return { success: true };
        } catch (e) {
            return fail(500, { error: 'Failed to update status' });
        }
    },
    deleteDrive: async ({ params }) => {
        try {
            await prisma.drive.delete({ where: { id: params.id } });
            throw redirect(303, '/admin/drives');
        } catch (e) {
            if (e.status === 303) throw e;
            return fail(500, { error: 'Failed to delete drive' });
        }
    }
};

import prisma from '$lib/server/prisma.js';
import { fail } from '@sveltejs/kit';

export const load = async () => {
    const drives = await prisma.drive.findMany({
        include: {
            _count: {
                select: { panels: true }
            },
            createdBy: {
                select: { name: true }
            }
        },
        orderBy: { createdAt: 'desc' }
    });

    return { drives };
};

export const actions = {
    create: async ({ request, locals }) => {
        const data = await request.formData();
        const name = data.get('name')?.toString();
        const description = data.get('description')?.toString() || '';
        const evaluationCriteriaStr = data.get('evaluationCriteria')?.toString() || '[]';
        
        let evaluationCriteria;
        try {
            evaluationCriteria = JSON.parse(evaluationCriteriaStr);
        } catch (e) {
            return fail(400, { error: 'Invalid evaluation criteria' });
        }

        if (!name) {
            return fail(400, { error: 'Name is required' });
        }

        try {
            await prisma.drive.create({
                data: {
                    name,
                    description,
                    evaluationCriteria,
                    status: 'DRAFT',
                    createdById: locals.user.userId
                }
            });
            return { success: true };
        } catch (e) {
            console.error(e);
            return fail(500, { error: 'Failed to create drive' });
        }
    }
};

import { error } from '@sveltejs/kit';
import { prisma } from '$lib/server/prisma.js';

export async function load({ params, locals }) {
    if (!locals.user) {
        throw error(401, 'Unauthorized');
    }

    const panelId = params.id;

    // Check if panel exists
    const panel = await prisma.panel.findUnique({
        where: { id: panelId },
        include: { drive: true }
    });

    if (!panel) {
        throw error(404, 'Panel not found');
    }

    // Pass panel and user to client
    return {
        panel,
        user: {
            userId: locals.user.id,
            name: locals.user.email.split('@')[0], // Fallback name
            role: locals.user.role
        }
    };
}

import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import prisma from '$lib/server/prisma.js';
import { comparePassword, hashPassword } from '$lib/server/auth.js';

const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(6, 'New password must be at least 6 characters')
});

export const load = async ({ locals }) => {
    if (!locals.user) throw redirect(303, '/login');
    return {};
};

export const actions = {
    default: async ({ request, locals }) => {
        if (!locals.user) throw redirect(303, '/login');

        const data = await request.formData();
        const currentPassword = data.get('currentPassword');
        const newPassword = data.get('newPassword');

        const result = changePasswordSchema.safeParse({ currentPassword, newPassword });
        if (!result.success) {
            return fail(400, {
                errors: result.error.flatten().fieldErrors
            });
        }

        const user = await prisma.user.findUnique({ where: { id: locals.user.userId } });
        if (!user) {
            return fail(400, { error: 'User not found' });
        }

        const isMatch = await comparePassword(result.data.currentPassword, user.passwordHash);
        if (!isMatch) {
            return fail(400, { error: 'Incorrect current password' });
        }

        const newPasswordHash = await hashPassword(result.data.newPassword);

        await prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash: newPasswordHash,
                mustChangePassword: false,
            },
        });

        if (user.role === 'admin') throw redirect(303, '/admin');
        throw redirect(303, '/dashboard');
    }
};

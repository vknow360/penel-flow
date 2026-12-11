import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import prisma from '$lib/server/prisma.js';
import { comparePassword, generateTokens } from '$lib/server/auth.js';

const loginSchema = z.object({
    email: z.string().email('Invalid email format'),
    password: z.string().min(6, 'Password must be at least 6 characters')
});

export const actions = {
    default: async ({ request, cookies }) => {
        const data = await request.formData();
        const email = data.get('email');
        const password = data.get('password');

        const result = loginSchema.safeParse({ email, password });
        if (!result.success) {
            return fail(400, {
                email,
                errors: result.error.flatten().fieldErrors
            });
        }

        const user = await prisma.user.findUnique({ where: { email: result.data.email } });
        if (!user) {
            return fail(400, { email, error: 'Invalid email or password' });
        }

        const isMatch = await comparePassword(result.data.password, user.passwordHash);
        if (!isMatch) {
            return fail(400, { email, error: 'Invalid email or password' });
        }

        const tokens = generateTokens(user);

        cookies.set('accessToken', tokens.accessToken, {
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            maxAge: 15 * 60
        });

        cookies.set('refreshToken', tokens.refreshToken, {
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            maxAge: 7 * 24 * 60 * 60
        });

        if (user.mustChangePassword) {
            throw redirect(303, '/change-password');
        }

        if (user.role === 'ADMIN') {
            throw redirect(303, '/admin');
        } else {
            throw redirect(303, '/dashboard');
        }
    }
};

export const load = async ({ locals }) => {
    if (locals.user) {
        if (locals.user.role === 'ADMIN') throw redirect(303, '/admin');
        throw redirect(303, '/dashboard');
    }
    return {};
};

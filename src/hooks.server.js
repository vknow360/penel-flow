import { verifyAccessToken, verifyRefreshToken, generateTokens } from '$lib/server/auth.js';
import prisma from '$lib/server/prisma.js';
import { redirect } from '@sveltejs/kit';

export async function handle({ event, resolve }) {
    const accessToken = event.cookies.get('accessToken');
    const refreshToken = event.cookies.get('refreshToken');

    let user = null;

    if (accessToken) {
        user = verifyAccessToken(accessToken);
        if (user && !user.id) user.id = user.userId;
    }

    if (!user && refreshToken) {
        const decoded = verifyRefreshToken(refreshToken);
        if (decoded) {
            const dbUser = await prisma.user.findUnique({ where: { id: decoded.userId } });
            if (dbUser) {
                const tokens = generateTokens(dbUser);
                event.cookies.set('accessToken', tokens.accessToken, {
                    path: '/',
                    httpOnly: true,
                    sameSite: 'lax',
                    secure: process.env.NODE_ENV === 'production',
                    maxAge: 15 * 60 // 15 minutes
                });
                
                user = {
                    id: dbUser.id,
                    userId: dbUser.id,
                    email: dbUser.email,
                    role: dbUser.role
                };
            } else {
                event.cookies.delete('accessToken', { path: '/' });
                event.cookies.delete('refreshToken', { path: '/' });
            }
        } else {
            event.cookies.delete('accessToken', { path: '/' });
            event.cookies.delete('refreshToken', { path: '/' });
        }
    }

    event.locals.user = user;

    // Route Protection
    if (event.url.pathname.startsWith('/admin')) {
        if (!user) throw redirect(303, '/login');
        if (user.role !== 'ADMIN') throw redirect(303, '/dashboard');
    }
    
    if (event.url.pathname.startsWith('/dashboard') && !user) {
        throw redirect(303, '/login');
    }

    return await resolve(event);
}

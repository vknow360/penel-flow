import prisma from '$lib/server/prisma.js';
import { fail } from '@sveltejs/kit';
import { hashPassword } from '$lib/server/auth.js';
import { z } from 'zod';

export const load = async () => {
    const users = await prisma.user.findMany({
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            createdAt: true
        },
        orderBy: {
            createdAt: 'desc'
        }
    });

    return { users };
};

const userSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    email: z.string().email('Invalid email address'),
    role: z.enum(['ADMIN', 'INTERVIEWER', 'CANDIDATE'])
});

export const actions = {
    create: async ({ request }) => {
        const data = await request.formData();
        const name = data.get('name');
        const email = data.get('email');
        const role = data.get('role');

        const result = userSchema.safeParse({ name, email, role });
        if (!result.success) {
            return fail(400, {
                error: 'Invalid input',
                errors: result.error.flatten().fieldErrors,
                values: { name, email, role }
            });
        }

        const existing = await prisma.user.findUnique({ where: { email: result.data.email } });
        if (existing) {
            return fail(400, {
                error: 'User with this email already exists',
                values: { name, email, role }
            });
        }

        const passwordHash = await hashPassword('password123');

        await prisma.user.create({
            data: {
                name: result.data.name,
                email: result.data.email,
                role: result.data.role,
                passwordHash,
                mustChangePassword: true
            }
        });

        return { success: true };
    },
    bulkImport: async ({ request }) => {
        const data = await request.formData();
        const csvContent = data.get('csvContent');

        if (!csvContent || typeof csvContent !== 'string') {
             return fail(400, { bulkError: 'Invalid CSV content' });
        }

        const rows = csvContent.split('\n').map(row => row.trim()).filter(Boolean);
        let startIndex = 0;
        if (rows.length > 0 && rows[0].toLowerCase().includes('email')) {
             startIndex = 1;
        }

        let created = 0;
        let skipped = 0;
        let errors = [];

        for (let i = startIndex; i < rows.length; i++) {
             const row = rows[i];
             const parts = row.split(',').map(s => s.trim());
             if (parts.length < 3) {
                 errors.push(`Row ${i + 1}: Missing fields`);
                 continue;
             }
             const [name, email, role] = parts;
             
             const normalizedRole = role.toUpperCase();
             if (!['ADMIN', 'INTERVIEWER', 'CANDIDATE'].includes(normalizedRole)) {
                 errors.push(`Row ${i + 1}: Invalid role ${role}`);
                 continue;
             }

             const existing = await prisma.user.findUnique({ where: { email } });
             if (existing) {
                 skipped++;
                 continue;
             }

             const passwordHash = await hashPassword('password123');
             await prisma.user.create({
                 data: { name, email, role: normalizedRole, passwordHash, mustChangePassword: true }
             });
             created++;
        }

        return { bulkSuccess: true, summary: { created, skipped, errors } };
    }
};

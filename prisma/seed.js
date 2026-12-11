import { prisma } from '../src/prisma/index.js';
import bcrypt from 'bcrypt';

async function main() {
    console.log('🌱 Seeding database...');

    const adminEmail = 'admin@convgo.dev';
    const adminPassword = 'admin123';
    const passwordHash = await bcrypt.hash(adminPassword, 10);

    const admin = await prisma.user.upsert({
        where: { email: adminEmail },
        update: {
            name: 'Convgo Admin',
            role: 'ADMIN',
            passwordHash,
            mustChangePassword: false,
        },
        create: {
            email: adminEmail,
            name: 'Convgo Admin',
            role: 'ADMIN',
            passwordHash,
            mustChangePassword: false,
        },
    });

    console.log(`✅ Default admin created/updated:`);
    console.log(`   Email: ${admin.email}`);
    console.log(`   Password: ${adminPassword}`);
    console.log(`   Role: ${admin.role}`);
}

main()
    .catch((e) => {
        console.error('❌ Seeding error:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

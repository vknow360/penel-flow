import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { env } from '$env/dynamic/private';

const connectionString = env.DATABASE_URL;

let adapter;
let pool;
if (connectionString) {
  pool = new pg.Pool({ connectionString });
  adapter = new PrismaPg(pool);
}

export const prisma = new PrismaClient(adapter ? { adapter } : undefined);
export default prisma;

import Redis from 'ioredis';
import { env } from '$env/dynamic/private';

const redisUrl = env.REDIS_URL || 'redis://localhost:6379';

const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
});

redis.on('error', (err) => {
  console.error('Redis connection error:', err);
});

export default redis;

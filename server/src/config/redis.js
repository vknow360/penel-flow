import { Redis } from "ioredis"
import config from "./env.js"
import logger from "../utils/logger.js"

export const redis = new Redis(config.redis.url).on('connect', () => {
    logger.info('Redis connected')
}).on('error', (err) => {
    logger.error('Redis connection error', err)
})
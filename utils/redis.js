// utils/redis.js
import { Redis } from 'ioredis';

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

// Client 1: For normal reads, writes, and history caching
export const redisClient = new Redis(redisUrl);

// Client 2: Exclusively for subscribing to Redis Pub/Sub channels
export const redisSub = new Redis(redisUrl);

redisClient.on('connect', () => console.log('Redis Publisher/Cache Connected'));
redisSub.on('connect', () => console.log('Redis Subscriber Connected'));
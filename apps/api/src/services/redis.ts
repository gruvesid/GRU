import 'dotenv/config';
import Redis from 'ioredis';

let _redisClient: Redis | null = null;
let _redisAvailable = false;

const url = process.env.REDIS_URL || 'redis://localhost:6379';

try {
  _redisClient = new Redis(url, {
    maxRetriesPerRequest: 1,
    retryStrategy(times: number) {
      if (times > 3) {
        _redisAvailable = false;
        return null;
      }
      return Math.min(times * 200, 2000);
    },
    enableOfflineQueue: true,
    lazyConnect: false,
    connectTimeout: 3000,
  });

  _redisClient.on('ready', () => {
    _redisAvailable = true;
    console.log('Redis connected and ready');
  });

  _redisClient.on('error', () => {
    // ioredis fires error on every failed retry — only log once
  });

  _redisClient.on('close', () => {
    if (_redisAvailable) {
      _redisAvailable = false;
      console.warn('Redis connection closed — falling back to in-memory');
    }
  });
} catch (e) {
  console.warn('Redis init failed:', (e as Error).message, '— running without cache');
  _redisClient = null;
  _redisAvailable = false;
}

const noopRedis: Record<string, any> = {
  get: async () => null,
  set: async () => 'OK',
  setex: async () => 'OK',
  del: async () => 0,
  keys: async () => [],
  incr: async () => 1,
  expire: async () => 1,
  ttl: async () => -2,
  ping: async () => { throw new Error('Redis not available'); },
  info: async () => { throw new Error('Redis not available'); },
  zadd: async () => 0,
  zcard: async () => 0,
  zremrangebyscore: async () => 0,
  pexpire: async () => 0,
  publish: async () => 0,
  subscribe: async () => {},
  xadd: async () => '0-0',
  xgroup: async () => 'OK',
  xreadgroup: async () => null,
  multi: () => ({
    zremrangebyscore: function() { return this; },
    zadd: function() { return this; },
    zcard: function() { return this; },
    pexpire: function() { return this; },
    incr: function() { return this; },
    expire: function() { return this; },
    exec: async () => [[null, 0], [null, 0], [null, 0], [null, 0]],
  }),
  eval: async () => 0,
  status: 'end',
};

function getRedis() {
  if (_redisClient && _redisAvailable) return _redisClient;
  return noopRedis;
}

const handler: ProxyHandler<any> = {
  get(_target, prop) {
    const client = getRedis();
    const value = (client as any)[prop];
    if (typeof value === 'function') {
      return value.bind(client);
    }
    return value;
  },
};

export const redis = new Proxy({}, handler) as any;

export function isRedisAvailable(): boolean {
  return _redisAvailable;
}

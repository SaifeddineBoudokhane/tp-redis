import { createClient, type RedisClientOptions, type RedisClientType } from "redis";

type RedisInstance = RedisClientType;

declare global {
  var redisClient: RedisInstance | undefined;
}

/**
 * Create or reuse a singleton Redis connection for the application runtime.
 */
let redisClient: RedisInstance | undefined = globalThis.redisClient;

/**
 * Configure the Redis client with environment variables and optional TLS support.
 */
async function initializeClient(): Promise<RedisClientType> {
  const { REDIS_HOST, REDIS_PORT, REDIS_PW, REDIS_USE_TLS } = process.env;

  if (!REDIS_HOST || !REDIS_PORT || !REDIS_PW) {
    throw new Error("Missing Redis connection environment variables.");
  }

  const useTls = (REDIS_USE_TLS ?? "").toLowerCase() === "true";

  const socketOptions: RedisClientOptions["socket"] = useTls
    ? {
        host: REDIS_HOST,
        port: Number(REDIS_PORT),
        tls: {
          servername: REDIS_HOST,
        },
      }
    : {
        host: REDIS_HOST,
        port: Number(REDIS_PORT),
      };

  const client = createClient({
    password: REDIS_PW,
    socket: socketOptions,
  });

  client.on("error", (error) => {
    console.error("Redis client error", error);
  });

  await client.connect();
  return client as RedisClientType;
}

export async function getRedisClient(): Promise<RedisClientType> {
  if (!redisClient) {
    redisClient = await initializeClient();
    globalThis.redisClient = redisClient;
  } else if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  return redisClient;
}

export type ZooRedisClient = RedisInstance;

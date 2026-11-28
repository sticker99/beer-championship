import { Redis } from '@upstash/redis';

const isMock = !process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN;

if (isMock) {
  console.warn("⚠️ Warning: UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN is not defined. Falling back to an in-memory mock database for local verification!");
}

const realDb = isMock ? null : new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

// Kept on globalThis so every route sees the same mock data during `next dev`.
const globalForMock = globalThis as unknown as { beerMockStore?: Map<string, unknown> };
const mockStore = (globalForMock.beerMockStore ??= new Map<string, unknown>());

function mockSet(key: string): Set<string> {
  if (!mockStore.has(key)) mockStore.set(key, new Set<string>());
  return mockStore.get(key) as Set<string>;
}

// Saves a new session value only if the stored one is still at the expected
// version. Also succeeds if the new value is already stored, so retrying after
// a lost response doesn't look like a conflict.
const COMPARE_AND_SET_SCRIPT = `
local current = redis.call('GET', KEYS[1])
if not current then return 0 end
if current == ARGV[2] then return 1 end
local data = cjson.decode(current)
if tostring(data.version or 0) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1
`;

// Retries a Redis call a few times with short exponential backoff, to ride
// out transient Upstash errors (timeouts, brief rate-limit blips) instead of
// failing a write on the first hiccup.
async function withRetry<T>(fn: () => Promise<T>, attempts = 3, baseDelayMs = 150): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise(r => setTimeout(r, baseDelayMs * 2 ** i));
      }
    }
  }
  throw lastErr;
}

export const db = {
  get: async (key: string) => {
    if (isMock) return mockStore.get(key) || null;
    return withRetry(() => realDb!.get(key));
  },
  set: async (key: string, value: unknown) => {
    if (isMock) {
      mockStore.set(key, value);
      return "OK";
    }
    return withRetry(() => realDb!.set(key, value));
  },
  // Returns false, without writing, if the key already exists.
  setIfAbsent: async (key: string, value: unknown) => {
    if (isMock) {
      if (mockStore.has(key)) return false;
      mockStore.set(key, value);
      return true;
    }
    return (await withRetry(() => realDb!.set(key, value, { nx: true }))) !== null;
  },
  setIfVersion: async (key: string, expectedVersion: number, value: { version: number }) => {
    if (isMock) {
      const current = mockStore.get(key) as { version?: number } | undefined;
      if (!current || (current.version ?? 0) !== expectedVersion) return false;
      mockStore.set(key, value);
      return true;
    }
    const result = await withRetry(() =>
      realDb!.eval(COMPARE_AND_SET_SCRIPT, [key], [String(expectedVersion), JSON.stringify(value)])
    );
    return Number(result) === 1;
  },
  incrementWithExpiry: async (key: string, ttlSeconds: number): Promise<number> => {
    if (isMock) {
      const next = Number(mockStore.get(key) ?? 0) + 1;
      mockStore.set(key, next);
      return next;
    }
    // Not retried: a retry after a lost response would count the request twice.
    const tx = realDb!.multi();
    tx.incr(key);
    tx.expire(key, ttlSeconds);
    const [count] = await tx.exec();
    return Number(count);
  },
  sadd: async (key: string, member: string) => {
    if (isMock) {
      mockSet(key).add(member);
      return 1;
    }
    return withRetry(() => realDb!.sadd(key, member));
  },
  smembers: async (key: string) => {
    if (isMock) {
      const set = mockStore.get(key) as Set<string> | undefined;
      return set ? Array.from(set) : [];
    }
    return withRetry(() => realDb!.smembers(key));
  },
  // Writes a rating blob and adds the user to the session's participants set
  // in a single round trip via a Redis MULTI, instead of two independently
  // awaited calls. Closes the gap where a rating could be saved but the user
  // never lands in `participants` (making their scores invisible to
  // /results, which only aggregates over that set) because the second call
  // failed or the process died between the two writes.
  submitRating: async (ratingKey: string, ratingValue: unknown, participantsKey: string, userName: string) => {
    if (isMock) {
      mockStore.set(ratingKey, ratingValue);
      mockSet(participantsKey).add(userName);
      return ['OK', 1];
    }
    return withRetry(() => {
      const tx = realDb!.multi();
      tx.set(ratingKey, ratingValue);
      tx.sadd(participantsKey, userName);
      return tx.exec();
    });
  },
};

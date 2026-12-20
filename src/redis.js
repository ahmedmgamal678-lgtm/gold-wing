import "dotenv/config";
import session from "express-session";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

if (!url || !token) {
  throw new Error("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be configured");
}

export const redis = new Redis({ url, token, enableTelemetry: false });

class UpstashSessionStore extends session.Store {
  constructor(client, prefix = "gw:sess:") {
    super();
    this.client = client;
    this.prefix = prefix;
  }

  key(sid) {
    return this.prefix + sid;
  }

  get(sid, callback) {
    this.client.get(this.key(sid))
      .then(value => callback(null, value ?? null))
      .catch(callback);
  }

  set(sid, sess, callback) {
    const expiresAt = sess?.cookie?.expires
      ? new Date(sess.cookie.expires).getTime()
      : Date.now() + Number(sess?.cookie?.maxAge || 8 * 60 * 60 * 1000);
    const ttl = Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000));
    this.client.set(this.key(sid), sess, { ex: ttl })
      .then(() => callback?.(null))
      .catch(error => callback?.(error));
  }

  destroy(sid, callback) {
    this.client.del(this.key(sid))
      .then(() => callback?.(null))
      .catch(error => callback?.(error));
  }

  touch(sid, sess, callback) {
    this.set(sid, sess, callback);
  }
}

export const sessionStore = new UpstashSessionStore(redis);

const makeLimiter = (prefix, requests, duration) => new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(requests, duration),
  prefix,
  analytics: false,
  enableProtection: true
});

export const apiLimiter = makeLimiter("gw:rl:api", 120, "60 s");
export const adminLimiter = makeLimiter("gw:rl:admin", 10, "15 m");
export const accountLimiter = makeLimiter("gw:rl:account", 12, "15 m");
export const orderLimiter = makeLimiter("gw:rl:orders", 12, "60 s");

export function rateLimitMiddleware(limiter) {
  return async (req, res, next) => {
    try {
      const identifier = req.ip || req.socket?.remoteAddress || "unknown";
      const result = await limiter.limit(identifier);
      res.setHeader("RateLimit-Remaining", String(result.remaining));
      res.setHeader("RateLimit-Reset", String(Math.ceil(result.reset / 1000)));
      if (!result.success) {
        const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
        res.setHeader("Retry-After", String(retryAfter));
        return res.status(429).json({ error: "Too many requests. Please try again later." });
      }
      return next();
    } catch (error) {
      console.error("Upstash rate-limit error:", error?.message || error);
      return next(error);
    }
  };
}

import type { Request, Response, NextFunction } from "express";

type Bucket = { count: number; resetAt: number };

export function rateLimit(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, Bucket>();
  let nextSweepAt = 0;

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now >= nextSweepAt) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(key);
      }
      nextSweepAt = now + Math.min(windowMs, 60_000);
    }

    const key = `${req.ip ?? req.socket.remoteAddress ?? "unknown"}:${req.path}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= 20_000) {
        return res.status(503).json({ error: "Authentication service is temporarily busy. Try again shortly." });
      }
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    const remaining = Math.max(0, maxRequests - bucket.count);
    res.setHeader("RateLimit-Limit", String(maxRequests));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(Math.ceil((bucket.resetAt - now) / 1000)));
    if (bucket.count >= maxRequests) {
      res.setHeader("Retry-After", String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ error: "Too many attempts. Try again later." });
    }
    bucket.count++;
    next();
  };
}

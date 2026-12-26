// Đăng nhập quản trị và giới hạn số lần gọi theo IP.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const HOURS_12 = 12 * 3600 * 1000;
export const MIN_PASSWORD = 10;
const digest = (value) => createHash('sha256').update(value).digest();

export function createAuth(password, { secure }) {
  const enabled = typeof password === 'string' && password.length >= MIN_PASSWORD;
  const sessions = new Map();
  const cookie = (value, age) =>
    `phien=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
  const tokenOf = (req) => /(?:^|;\s*)phien=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1];
  return {
    enabled,
    login(attempt) {
      if (!enabled || !timingSafeEqual(digest(String(attempt ?? '')), digest(password))) return null;
      const now = Date.now();
      for (const [token, expires] of sessions) if (expires < now) sessions.delete(token);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, now + HOURS_12);
      return cookie(token, HOURS_12 / 1000);
    },
    logout(req) {
      sessions.delete(tokenOf(req));
      return cookie('', 0);
    },
    check: (req) => (sessions.get(tokenOf(req)) ?? 0) > Date.now(),
  };
}

export function createLimiter({ max, windowMs }) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, hit] of hits) if (hit.until < now) hits.delete(k);
    const hit = hits.get(key);
    if (!hit || hit.until < now) {
      hits.set(key, { count: 1, until: now + windowMs });
      return true;
    }
    hit.count += 1;
    return hit.count <= max;
  };
}

// Báo về điện thoại của chủ web khi có khách hỏi phòng, bằng Web Push của trình duyệt.
// Tin báo không mang nội dung gì, nên thông tin của khách không đi qua máy chủ của Google, Apple hay Mozilla.
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';

// Chỉ gửi tới máy chủ thông báo của các trình duyệt, để không ai dùng web này gọi sang nơi khác.
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
const HOURS_12 = 12 * 3600;

export function isPushEndpoint(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && HOSTS.test(url.hostname) && value.length <= 1000;
  } catch {
    return false;
  }
}

export const newPushKey = () => generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });

// Khoá công khai dạng điểm không nén, như trình duyệt cần khi đăng ký nhận tin.
export const publicPushKey = ({ x, y }) => Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]).toString('base64url');

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

export function pushToken({ jwk, endpoint, contact, now = Date.now() }) {
  const text = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + HOURS_12, sub: contact })}`;
  const key = createPrivateKey({ key: jwk, format: 'jwk' });
  return `${text}.${sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

// Trả về số máy đã nhận. `drop` được gọi với máy đã tắt thông báo.
export async function pushAll({ jwk, endpoints, contact, drop, fetchImpl = fetch }) {
  const sent = await Promise.all(endpoints.map(async (endpoint) => {
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { Authorization: `vapid t=${pushToken({ jwk, endpoint, contact })}, k=${publicPushKey(jwk)}`, TTL: '86400', Urgency: 'high' },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 404 || response.status === 410) drop(endpoint);
      else if (!response.ok) console.error(`Không gửi được thông báo: ${new URL(endpoint).hostname} trả về ${response.status}`);
      return response.ok;
    } catch (error) {
      console.error(`Không gửi được thông báo: ${error.message}`);
      return false;
    }
  }));
  return sent.filter(Boolean).length;
}

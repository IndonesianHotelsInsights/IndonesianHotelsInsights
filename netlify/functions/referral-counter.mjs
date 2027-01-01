import { getStore } from '@netlify/blobs';
import { randomUUID, timingSafeEqual } from 'node:crypto';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const reply = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...headers, ...extra } });
function authorized(req) {
  const password = process.env.IHI_COUNTER_PASSWORD;
  if (!password) return false;
  const actual = Buffer.from(req.headers.get('authorization') || '');
  const expected = Buffer.from('Basic ' + Buffer.from('ihi:' + password).toString('base64'));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export default async (req) => {
  const url = new URL(req.url);
  const test = url.searchParams.get('test') === '1';
  if (req.method === 'GET' && !authorized(req)) {
    return reply('Counter login required.', 401, { 'WWW-Authenticate': 'Basic realm="IHI referral counter", charset="UTF-8"' });
  }
  if (req.method === 'POST' && req.headers.get('origin') !== url.origin) return reply('Forbidden', 403);
  if (!['GET', 'POST'].includes(req.method)) return reply('Method not allowed', 405, { Allow: 'GET, POST' });
  try {
    const store = getStore({ name: test ? 'ihi-referrals-test' : 'ihi-referrals', consistency: 'strong' });
    if (req.method === 'POST') {
      await store.set(randomUUID(), '1');
      return reply(null, 204);
    }
    let total = 0;
    for await (const page of store.list({ paginate: true })) total += page.blobs.length;
    return reply(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IHI referral counter</title><body style="font:18px system-ui;background:#f2ebe2;color:#39342d;text-align:center;padding:60px 16px"><h1>Indonesian Hotels Insights</h1><p>${test ? 'Test referrals (not included in production)' : 'Total Official Hotel Website Referrals'}</p><p style="font-size:64px;font-weight:bold">${total.toLocaleString('en-AU')}</p><p>Recorded redirect visits, not unique visitors or bookings.</p><a href="${url.pathname}${test ? '?test=1' : ''}">Refresh total</a></body></html>`, 200, { 'Content-Type': 'text/html; charset=utf-8' });
  } catch (error) {
    console.error('IHI counter storage operation failed:', error.message);
    return reply('Counter temporarily unavailable.', 503);
  }
};

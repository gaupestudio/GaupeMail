import { deliverInbound } from '../mail/inbound';

// Inbound endpoint for the Cloudflare Email Worker.
// (Removed in v2 step 2: receiving moves into plugins.)
// Headers: Content-Type: message/rfc822
//          X-Token: <NUXT_RECV_VERIFY_TOKEN>   (or Authorization: Bearer <token>)
//          X-To: <envelope recipient>          (used to route to a mailbox)
//          X-From: <envelope sender>
export default defineEventHandler(async (event) => {
  const expected = useRuntimeConfig(event).recvVerifyToken;
  if (!expected) throw createError({ statusCode: 500, statusMessage: 'Server not configured' });

  const auth = getHeader(event, 'authorization') ?? '';
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  const token = getHeader(event, 'x-token') || bearer || (getQuery(event).token as string) || '';
  if (token !== expected) throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });

  const contentType = (getHeader(event, 'content-type') ?? '').toLowerCase();
  let raw: string;
  if (contentType.includes('application/json')) {
    const body = await readBody<{ raw?: string; message?: string }>(event);
    raw = body?.raw ?? body?.message ?? '';
  } else {
    raw = (await readRawBody(event, 'utf-8')) ?? '';
  }

  return deliverInbound(raw, { to: getHeader(event, 'x-to'), from: getHeader(event, 'x-from') });
});

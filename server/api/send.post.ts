import { buildOutbound, storeSent, type ComposeInput } from '../mail/outbound';
import type { OutboundMessage } from '../mail/types';

// Send from one of the caller's mailboxes.
// Body: { mailboxId, to, cc?, bcc?, replyTo?, subject, text?, html?, attachments? }
// to/cc/bcc accept a comma-separated string or an array of strings.
// attachments: [{ filename, type?, contentBase64 }]

// Cloudflare Email Sending caps the whole message (body + attachments) at 5 MiB;
// stay under it with margin for MIME/base64 overhead.
// (v2 step 2: this limit comes from the sending plugin.)
const MAX_MESSAGE_BYTES = 4 * 1024 * 1024;

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const body = await readBody<ComposeInput & { mailboxId?: number }>(event);

  if (!Number.isInteger(body?.mailboxId)) throw createError({ statusCode: 400, statusMessage: 'mailboxId required' });
  const mailbox = await accessibleMailbox(event, user, body!.mailboxId!);

  const msg = await buildOutbound(mailbox, body, { maxMessageBytes: MAX_MESSAGE_BYTES });
  await cfSend(mailbox.domain, toCloudflarePayload(msg));

  const mail = await storeSent(mailbox.id, msg, mailbox.label || user.displayName || null);
  return { ok: true, id: mail.id };
});

// (v2 step 2: moves into the Cloudflare plugin.)
function toCloudflarePayload(msg: OutboundMessage): Record<string, unknown> {
  return {
    from: msg.from.name ? { address: msg.from.address, name: msg.from.name } : msg.from.address,
    to: msg.to,
    subject: msg.subject,
    ...(msg.cc.length ? { cc: msg.cc } : {}),
    ...(msg.bcc.length ? { bcc: msg.bcc } : {}),
    ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
    ...(msg.text != null ? { text: msg.text } : {}),
    ...(msg.html ? { html: msg.html } : {}),
    ...(msg.attachments.length
      ? {
          attachments: msg.attachments.map((f) => ({
            content: f.content.toString('base64'),
            filename: f.filename,
            type: f.contentType,
            disposition: 'attachment',
          })),
        }
      : {}),
  };
}

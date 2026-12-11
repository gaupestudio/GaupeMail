import { createError } from 'h3';
import { prisma } from '../utils/prisma';
import { cleanMailHtml } from '../utils/sanitizeHtml';
import { getSetting } from '../utils/settings';
import type { OutboundMessage } from './types';

/** What a client posts to /api/send (minus mailboxId). */
export interface ComposeInput {
  to?: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string;
  subject?: string;
  text?: string;
  html?: string;
  attachments?: { filename?: string; type?: string; contentBase64?: string }[];
}

const addrs = (v: unknown): string[] =>
  (Array.isArray(v) ? v : String(v ?? '').split(','))
    .map((s) => String(s).trim())
    .filter(Boolean);

/**
 * Validate a compose request and build the final outbound message:
 * sanitised HTML, mailbox signature + organization footer, decoded attachments.
 */
export async function buildOutbound(
  mailbox: { address: string; label: string | null; signatureHtml: string | null },
  input: ComposeInput,
  opts: { maxMessageBytes?: number } = {},
): Promise<OutboundMessage> {
  const to = addrs(input.to);
  const cc = addrs(input.cc);
  const bcc = addrs(input.bcc);
  const subject = input.subject?.trim();

  if (!to.length) throw createError({ statusCode: 400, statusMessage: 'Add at least one recipient' });
  if (to.length + cc.length + bcc.length > 50) {
    throw createError({ statusCode: 400, statusMessage: 'Too many recipients (max 50)' });
  }
  if (!subject) throw createError({ statusCode: 400, statusMessage: 'Missing subject' });
  if (!input.text && !input.html) throw createError({ statusCode: 400, statusMessage: 'Missing body' });

  // Body + per-mailbox footer + organization footer (both optional).
  const mailboxFooter = mailbox.signatureHtml ? cleanMailHtml(mailbox.signatureHtml) : '';
  const orgFooter = (await getSetting('orgFooterHtml')) || '';
  let html = input.html ? cleanMailHtml(input.html) : null;
  let text = input.text ?? null;
  for (const footer of [mailboxFooter, orgFooter]) {
    if (!footer) continue;
    html = `${html ?? textToHtml(text ?? '')}<br><br>${footer}`;
    if (text != null) text = `${text}\n\n${htmlToText(footer)}`;
  }

  const attachments = (Array.isArray(input.attachments) ? input.attachments : [])
    .filter((a) => a?.contentBase64)
    .map((a) => ({
      filename: (a.filename || 'attachment').replace(/[\r\n"]/g, '_').slice(0, 200),
      contentType: a.type || 'application/octet-stream',
      content: Buffer.from(a.contentBase64!, 'base64'),
    }));

  if (opts.maxMessageBytes) {
    const total =
      Buffer.byteLength(html ?? '') +
      Buffer.byteLength(text ?? '') +
      attachments.reduce((n, f) => n + f.content.length, 0);
    if (total > opts.maxMessageBytes) {
      const mb = Math.floor(opts.maxMessageBytes / (1024 * 1024));
      throw createError({ statusCode: 400, statusMessage: `Message + attachments exceed ${mb} MB` });
    }
  }

  return {
    from: mailbox.label ? { address: mailbox.address, name: mailbox.label } : { address: mailbox.address },
    to,
    cc,
    bcc,
    ...(input.replyTo?.trim() ? { replyTo: input.replyTo.trim() } : {}),
    subject,
    text,
    html,
    attachments,
  };
}

/** Store a sent message in the mailbox's Sent Items. */
export async function storeSent(mailboxId: number, msg: OutboundMessage, fromName: string | null) {
  return prisma.mail.create({
    data: {
      direction: 'OUTBOUND',
      from: msg.from.address,
      fromName,
      to: msg.to.join(', '),
      cc: msg.cc.length ? msg.cc.join(', ') : null,
      subject: msg.subject,
      bodyText: msg.text,
      bodyHTML: msg.html,
      read: true,
      mailboxId,
      attachments: {
        create: msg.attachments.map((f) => ({
          filename: f.filename,
          contentType: f.contentType,
          size: f.content.length,
          data: f.content,
        })),
      },
    },
  });
}

export function textToHtml(t: string) {
  return t
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
}

export function htmlToText(h: string) {
  return h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

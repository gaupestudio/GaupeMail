import PostalMime from 'postal-mime';
import { createError } from 'h3';
import { prisma } from '../utils/prisma';
import { cleanMailHtml } from '../utils/sanitizeHtml';
import { checkSpamFiltering } from '../utils/spamFiltering';
import type { DeliveryResult, InboundEnvelope } from './types';

/**
 * Parse a raw RFC822 message, route it to a mailbox by recipient address,
 * spam-check it and store it. Transport-agnostic: whatever received the
 * message (a plugin webhook, a poller, the test CLI) hands it in here.
 */
export async function deliverInbound(raw: string, envelope: InboundEnvelope = {}): Promise<DeliveryResult> {
  if (!raw.trim()) throw createError({ statusCode: 400, statusMessage: 'Empty message' });

  const email = await PostalMime.parse(raw);

  const recipient = (envelope.to || email.to?.[0]?.address || '').trim().toLowerCase();
  if (!recipient) throw createError({ statusCode: 400, statusMessage: 'No recipient' });

  const mailbox = await prisma.mailbox.findUnique({ where: { address: recipient } });
  if (!mailbox) throw createError({ statusCode: 422, statusMessage: `No mailbox for ${recipient}` });

  if (email.messageId) {
    const dupe = await prisma.mail.findUnique({ where: { messageId: email.messageId } });
    if (dupe) return { ok: true, id: dupe.id, duplicate: true };
  }

  const spam = await checkSpamFiltering(raw);

  const mail = await prisma.mail.create({
    data: {
      direction: 'INBOUND',
      messageId: email.messageId ?? null,
      from: email.from?.address ?? envelope.from ?? 'unknown',
      fromName: email.from?.name || null,
      to: (email.to ?? []).map((a) => a.address).filter(Boolean).join(', ') || recipient,
      cc: (email.cc ?? []).map((a) => a.address).filter(Boolean).join(', ') || null,
      subject: email.subject ?? '(no subject)',
      bodyText: email.text ?? null,
      bodyHTML: email.html ? cleanMailHtml(email.html) : null,
      spam: spam?.isSpam ?? false,
      spamScore: spam?.score ?? null,
      mailboxId: mailbox.id,
      attachments: {
        create: (email.attachments ?? []).map((a) => ({
          filename: a.filename ?? 'attachment',
          contentType: a.mimeType ?? 'application/octet-stream',
          size: typeof a.content === 'string' ? a.content.length : a.content.byteLength,
          data: Buffer.from(
            typeof a.content === 'string'
              ? Buffer.from(a.content, 'base64')
              : new Uint8Array(a.content),
          ),
        })),
      },
    },
  });

  return { ok: true, id: mail.id, mailbox: mailbox.address, spam: mail.spam, spamScore: mail.spamScore };
}

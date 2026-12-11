// Transport-neutral mail shapes shared by core and plugins.

export interface Address {
  address: string;
  name?: string;
}

export interface OutboundAttachment {
  filename: string;
  contentType: string;
  content: Buffer;
}

/** A fully composed message (footers applied, HTML sanitised) ready for a sending plugin. */
export interface OutboundMessage {
  from: Address;
  to: string[];
  cc: string[];
  bcc: string[];
  replyTo?: string;
  subject: string;
  text: string | null;
  html: string | null;
  attachments: OutboundAttachment[];
}

/** SMTP envelope addresses, when the receiving side knows them. */
export interface InboundEnvelope {
  to?: string;
  from?: string;
}

export interface DeliveryResult {
  ok: true;
  id: number;
  duplicate?: boolean;
  mailbox?: string;
  spam?: boolean;
  spamScore?: number | null;
}

import type { EmailMessage, EmailProvider, EmailSendResult } from "../types.ts";

export interface ResendProviderConfig {
  apiKey: string;
  from: string;
  replyTo?: string;
}

export function createResendEmailProvider(config: ResendProviderConfig): EmailProvider {
  if (!config.apiKey) {
    throw new Error("Missing server configuration: RESEND_API_KEY");
  }
  if (!config.from) {
    throw new Error("Missing server configuration: EMAIL_FROM");
  }

  return {
    name: "resend",
    async send(message: EmailMessage): Promise<EmailSendResult> {
      const payload: Record<string, unknown> = {
        from: message.from ?? config.from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      };
      const replyTo = message.replyTo ?? config.replyTo;
      if (replyTo) {
        payload.reply_to = replyTo;
      }
      if (message.tags && message.tags.length > 0) {
        payload.tags = message.tags;
      }

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) {
        throw new Error(`Resend API error: HTTP ${response.status}`);
      }

      const data = (await response.json()) as { id?: string };
      return {
        id: data.id ?? "resend_unknown",
        provider: "resend",
      };
    },
  };
}

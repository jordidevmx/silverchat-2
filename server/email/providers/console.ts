import { randomUUID } from "node:crypto";
import type { EmailMessage, EmailProvider, EmailSendResult } from "../types.ts";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local[0] ?? "*"}***@${domain}`;
}

export function createConsoleEmailProvider(): EmailProvider {
  return {
    name: "console",
    async send(message: EmailMessage): Promise<EmailSendResult> {
      const id = `console_${randomUUID()}`;
      console.info(
        `[email:console] id=${id} to=${maskEmail(message.to)} subject="${message.subject}"`,
      );
      return { id, provider: "console" };
    },
  };
}

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { EmailMessage, EmailProvider, EmailSendResult } from "../types.ts";

export function createFileEmailProvider(outboxDir: string): EmailProvider {
  return {
    name: "file",
    async send(message: EmailMessage): Promise<EmailSendResult> {
      await mkdir(outboxDir, { recursive: true });
      const id = `file_${randomUUID()}`;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const base = join(outboxDir, `${stamp}-${id}`);
      await Promise.all([
        writeFile(`${base}.html`, message.html, "utf8"),
        writeFile(
          `${base}.json`,
          JSON.stringify(
            {
              id,
              to: message.to,
              from: message.from,
              replyTo: message.replyTo,
              subject: message.subject,
              text: message.text,
              tags: message.tags,
              createdAt: new Date().toISOString(),
            },
            null,
            2,
          ),
          "utf8",
        ),
      ]);
      return { id, provider: "file" };
    },
  };
}

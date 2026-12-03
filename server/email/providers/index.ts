import type { EmailProvider } from "../types.ts";
import { createConsoleEmailProvider } from "./console.ts";
import { createFileEmailProvider } from "./file.ts";
import { createResendEmailProvider } from "./resend.ts";

export const DEFAULT_EMAIL_FROM = "SilverChat <no-reply@silverchat.online>";

export function createEmailProvider(
  env: Record<string, string | undefined> = process.env,
): EmailProvider {
  const kind = (env.EMAIL_PROVIDER ?? "console").trim().toLowerCase();
  const from = env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;
  const replyTo = env.EMAIL_REPLY_TO?.trim() || undefined;

  switch (kind) {
    case "resend": {
      const apiKey = env.RESEND_API_KEY?.trim() ?? "";
      if (!apiKey) {
        throw new Error("Missing server configuration: RESEND_API_KEY");
      }
      return createResendEmailProvider({ apiKey, from, replyTo });
    }
    case "file":
      return createFileEmailProvider(env.EMAIL_OUTBOX_DIR?.trim() || ".tmp/email-outbox");
    case "console":
      return createConsoleEmailProvider();
    default:
      throw new Error(`Unsupported EMAIL_PROVIDER: ${kind}`);
  }
}

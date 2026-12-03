import { renderEmailLayout } from "../brand.ts";
import { sanitizeHttpUrl } from "../escape.ts";
import { EMAIL_COPY } from "../i18n.ts";
import type { AuthEmailVariables, Locale, RenderedEmail } from "../types.ts";

export function buildPlainText(parts: {
  heading: string;
  paragraphs: string[];
  meta?: Array<{ label: string; value: string }>;
  code?: string;
  actionUrl?: string;
  expiryNote?: string;
  safetyNote: string;
  footer: string;
}): string {
  const lines: string[] = [parts.heading, "", ...parts.paragraphs];
  if (parts.meta && parts.meta.length > 0) {
    lines.push("");
    for (const item of parts.meta) {
      lines.push(`${item.label}: ${item.value}`);
    }
  }
  if (parts.code) {
    lines.push("", parts.code);
  }
  if (parts.actionUrl) {
    lines.push("", parts.actionUrl);
  }
  if (parts.expiryNote) {
    lines.push("", parts.expiryNote);
  }
  lines.push("", parts.safetyNote, "", `--`, parts.footer);
  return lines.join("\n");
}

export function renderActionLinkEmail(
  template: "magic_link" | "signup_link" | "email_change_current" | "email_change_new",
  locale: Locale,
  variables: AuthEmailVariables,
): RenderedEmail {
  if (!variables.actionUrl) {
    throw new Error(`Missing required actionUrl for ${template}`);
  }
  const safeUrl = sanitizeHttpUrl(variables.actionUrl);
  const dict = EMAIL_COPY[locale];
  const copy = dict[template];
  const meta: Array<{ label: string; value: string }> = [];

  if (
    (template === "email_change_current" || template === "email_change_new") &&
    variables.currentEmail
  ) {
    meta.push({ label: dict.labels.currentEmail, value: variables.currentEmail });
  }
  if (
    (template === "email_change_current" || template === "email_change_new") &&
    variables.newEmail
  ) {
    meta.push({ label: dict.labels.newEmail, value: variables.newEmail });
  }

  const paragraphs = [copy.intro];
  const html = renderEmailLayout({
    locale,
    title: copy.subject,
    preheader: copy.preheader,
    badge: copy.badge,
    tone: copy.tone,
    heading: copy.heading,
    paragraphs,
    meta,
    cta: {
      label: copy.ctaLabel ?? copy.heading,
      url: safeUrl,
      fallbackText: copy.fallbackText ?? "",
      fallbackLinkText: copy.fallbackLinkText ?? "",
    },
    expiryNote: copy.expiryNote,
    safetyNote: copy.safetyNote,
    footer: dict.labels.footer,
  });

  const text = buildPlainText({
    heading: copy.heading,
    paragraphs,
    meta,
    actionUrl: safeUrl,
    expiryNote: copy.expiryNote,
    safetyNote: copy.safetyNote,
    footer: dict.labels.footer,
  });

  return { subject: copy.subject, html, text };
}

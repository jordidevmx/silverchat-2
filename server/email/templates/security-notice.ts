import { renderEmailLayout } from "../brand.ts";
import { sanitizeHttpUrl } from "../escape.ts";
import { EMAIL_COPY } from "../i18n.ts";
import type { AuthEmailVariables, Locale, RenderedEmail } from "../types.ts";
import { buildPlainText } from "./action-link.ts";

export function renderSecurityNoticeEmail(
  template:
    | "security_email_changed"
    | "security_mfa_enrolled"
    | "security_mfa_unenrolled"
    | "security_notice",
  locale: Locale,
  variables: AuthEmailVariables,
): RenderedEmail {
  const dict = EMAIL_COPY[locale];
  const copy = dict[template];
  const meta: Array<{ label: string; value: string }> = [];

  if (template === "security_email_changed") {
    if (variables.currentEmail) {
      meta.push({ label: dict.labels.currentEmail, value: variables.currentEmail });
    }
    if (variables.newEmail) {
      meta.push({ label: dict.labels.newEmail, value: variables.newEmail });
    }
  } else if (template === "security_notice" && variables.actionName) {
    meta.push({ label: dict.labels.event, value: variables.actionName });
  }

  const safeUrl = variables.actionUrl ? sanitizeHttpUrl(variables.actionUrl) : undefined;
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
    cta:
      safeUrl && copy.ctaLabel
        ? {
            label: copy.ctaLabel,
            url: safeUrl,
            fallbackText: copy.fallbackText ?? "",
            fallbackLinkText: copy.fallbackLinkText ?? "",
          }
        : undefined,
    safetyNote: copy.safetyNote,
    footer: dict.labels.footer,
  });

  const text = buildPlainText({
    heading: copy.heading,
    paragraphs,
    meta,
    actionUrl: safeUrl,
    safetyNote: copy.safetyNote,
    footer: dict.labels.footer,
  });

  return { subject: copy.subject, html, text };
}

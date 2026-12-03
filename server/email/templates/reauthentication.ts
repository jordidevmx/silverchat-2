import { renderEmailLayout } from "../brand.ts";
import { EMAIL_COPY } from "../i18n.ts";
import type { AuthEmailVariables, Locale, RenderedEmail } from "../types.ts";
import { buildPlainText } from "./action-link.ts";

export function renderReauthenticationEmail(
  locale: Locale,
  variables: AuthEmailVariables,
): RenderedEmail {
  const code = variables.code?.trim();
  if (!code) {
    throw new Error("Missing required verification code for reauthentication");
  }
  const dict = EMAIL_COPY[locale];
  const copy = dict.reauthentication;
  const paragraphs = [copy.intro];

  const html = renderEmailLayout({
    locale,
    title: copy.subject,
    preheader: copy.preheader,
    badge: copy.badge,
    tone: copy.tone,
    heading: copy.heading,
    paragraphs,
    otpCode: code,
    otpLabel: copy.otpLabel,
    expiryNote: copy.expiryNote,
    safetyNote: copy.safetyNote,
    footer: dict.labels.footer,
  });

  const text = buildPlainText({
    heading: copy.heading,
    paragraphs,
    code,
    expiryNote: copy.expiryNote,
    safetyNote: copy.safetyNote,
    footer: dict.labels.footer,
  });

  return { subject: copy.subject, html, text };
}

import {
  DEFAULT_LANGUAGE,
  type Language,
  SUPPORTED_LANGUAGES,
} from "../../src/lib/language-registry.ts";

export const SUPPORTED_LOCALES = SUPPORTED_LANGUAGES;

export type Locale = Language;

export const DEFAULT_LOCALE = DEFAULT_LANGUAGE;

export const AUTH_EMAIL_TEMPLATES = [
  "magic_link",
  "signup_link",
  "email_change_current",
  "email_change_new",
  "reauthentication",
  "security_email_changed",
  "security_mfa_enrolled",
  "security_mfa_unenrolled",
  "security_notice",
] as const;

export type AuthEmailTemplateId = (typeof AUTH_EMAIL_TEMPLATES)[number];

export type EmailTone = "default" | "warning" | "success";

export interface AuthEmailVariables {
  actionUrl?: string;
  code?: string;
  currentEmail?: string;
  newEmail?: string;
  actionName?: string;
}

export interface AuthEmailInput {
  template: AuthEmailTemplateId;
  locale: Locale;
  variables?: AuthEmailVariables;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string;
  replyTo?: string;
  tags?: Array<{ name: string; value: string }>;
}

export interface EmailSendResult {
  id: string;
  provider: string;
}

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<EmailSendResult>;
}

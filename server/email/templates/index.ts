import type { AuthEmailInput, RenderedEmail } from "../types.ts";
import { renderActionLinkEmail } from "./action-link.ts";
import { renderReauthenticationEmail } from "./reauthentication.ts";
import { renderSecurityNoticeEmail } from "./security-notice.ts";

export function renderAuthEmail(input: AuthEmailInput): RenderedEmail {
  const variables = input.variables ?? {};
  switch (input.template) {
    case "magic_link":
    case "signup_link":
    case "email_change_current":
    case "email_change_new":
      return renderActionLinkEmail(input.template, input.locale, variables);
    case "reauthentication":
      return renderReauthenticationEmail(input.locale, variables);
    case "security_email_changed":
    case "security_mfa_enrolled":
    case "security_mfa_unenrolled":
    case "security_notice":
      return renderSecurityNoticeEmail(input.template, input.locale, variables);
  }
}

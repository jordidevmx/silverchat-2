import { getLanguageOption } from "../../src/lib/language-registry.ts";
import { escapeHtml, sanitizeHttpUrl } from "./escape.ts";
import type { EmailTone, Locale } from "./types.ts";

export interface LayoutCta {
  label: string;
  url: string;
  fallbackText: string;
  fallbackLinkText: string;
}

export interface LayoutMetaItem {
  label: string;
  value: string;
}

export interface LayoutOptions {
  locale: Locale;
  title: string;
  preheader: string;
  badge: string;
  tone: EmailTone;
  heading: string;
  paragraphs: string[];
  cta?: LayoutCta;
  otpCode?: string;
  otpLabel?: string;
  meta?: LayoutMetaItem[];
  expiryNote?: string;
  safetyNote: string;
  footer: string;
}

const BADGE_STYLE: Record<
  EmailTone,
  { lightBg: string; lightBorder: string; lightText: string; icon: string }
> = {
  default: {
    lightBg: "#EFF6FF",
    lightBorder: "#BFDBFE",
    lightText: "#0369A1",
    icon: "&#9670;",
  },
  warning: {
    lightBg: "#FFFBEB",
    lightBorder: "#FDE68A",
    lightText: "#B45309",
    icon: "&#9888;",
  },
  success: {
    lightBg: "#ECFDF5",
    lightBorder: "#A7F3D0",
    lightText: "#047857",
    icon: "&#10003;",
  },
};

export function renderEmailLayout(options: LayoutOptions): string {
  const safeTitle = escapeHtml(options.title);
  const safePreheader = escapeHtml(options.preheader);
  const safeBadge = escapeHtml(options.badge);
  const safeHeading = escapeHtml(options.heading);
  const safeSafety = escapeHtml(options.safetyNote);
  const safeFooter = escapeHtml(options.footer);
  const badgePalette = BADGE_STYLE[options.tone];

  const paragraphsHtml = options.paragraphs
    .map(
      (paragraph) =>
        `<p class="sc-body" style="margin:0 0 14px 0;font-size:15px;line-height:1.55;color:#334155;overflow-wrap:break-word;text-wrap:pretty;">${escapeHtml(paragraph)}</p>`,
    )
    .join("");

  const metaHtml =
    options.meta && options.meta.length > 0
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:16px 0 18px 0;border-collapse:separate;">
          <tr>
            <td class="sc-panel" style="padding:14px 16px;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;">
              ${options.meta
                .map(
                  (item, index) =>
                    `<div style="margin:${index === 0 ? "0" : "8px 0 0 0"};font-size:13px;line-height:1.45;">
                      <span class="sc-muted" style="color:#64748B;font-weight:600;">${escapeHtml(item.label)}: </span>
                      <span class="sc-strong" style="color:#0F172A;font-weight:600;overflow-wrap: anywhere;">${escapeHtml(item.value)}</span>
                    </div>`,
                )
                .join("")}
            </td>
          </tr>
        </table>`
      : "";

  const otpHtml = options.otpCode
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:18px 0 18px 0;border-collapse:separate;">
        <tr>
          <td class="sc-panel" align="center" style="padding:20px 16px;background-color:#F8FAFC;border:1px solid #CBD5E1;border-radius:14px;">
            ${
              options.otpLabel
                ? `<div class="sc-muted" style="margin:0 0 8px 0;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#64748B;">${escapeHtml(options.otpLabel)}</div>`
                : ""
            }
            <div class="sc-otp" style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.24em;line-height:1.2;color:#0F172A;overflow-wrap: anywhere;">${escapeHtml(options.otpCode)}</div>
          </td>
        </tr>
      </table>`
    : "";

  const ctaUrl = options.cta ? sanitizeHttpUrl(options.cta.url) : null;
  const escapedCtaUrl = ctaUrl ? escapeHtml(ctaUrl) : null;
  const fallbackParts = options.cta?.fallbackText?.split("{link}") ?? [];
  const hasFallbackCopy =
    options.cta && (options.cta.fallbackLinkText?.length ?? 0) > 0 && fallbackParts.length === 2;
  if (options.cta && !hasFallbackCopy) {
    throw new Error(
      "CTA fallback copy requires fallbackLinkText and exactly one {link} placeholder",
    );
  }
  const fallbackBefore = escapeHtml(fallbackParts[0] ?? "");
  const fallbackAfter = escapeHtml(fallbackParts[1] ?? "");
  const fallbackLinkText = escapeHtml(options.cta?.fallbackLinkText ?? "");

  const ctaHtml =
    options.cta && escapedCtaUrl
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0 18px 0;">
          <tr>
            <td align="left">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="sc-cta-wrap">
                <tr>
                  <td align="center" style="border-radius:12px;background-color:#0084FF;background-image:linear-gradient(135deg,#0084FF 0%,#0EA5E9 100%);">
                    <a href="${escapedCtaUrl}" target="_blank" rel="noopener noreferrer" class="sc-cta" style="display:inline-block;min-height: 44px;box-sizing:border-box;padding:13px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;line-height:1.25;color:#FFFFFF;text-decoration:none;border-radius:12px;border:1px solid #0084FF;">${escapeHtml(options.cta.label)}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 18px 0;border-collapse:separate;">
          <tr>
            <td class="sc-fallback-accent" style="height:2px;line-height:2px;font-size:1px;background-color:#0084FF;background-image:linear-gradient(90deg,#0084FF 0%,#38BDF8 50%,#0084FF 100%);border-radius:14px 14px 0 0;">&nbsp;</td>
          </tr>
          <tr>
            <td class="sc-fallback" style="padding:13px 16px;background-color:#F8FAFC;background-image:linear-gradient(135deg,#F8FAFC 0%,#EFF6FF 100%);border:1px solid #DBEAFE;border-top:0;border-radius:0 0 14px 14px;">
              <span class="sc-fallback-icon" aria-hidden="true" style="display:inline-block;width:22px;height:22px;margin:0 9px 0 0;border-radius:11px;background-color:#E0F2FE;color:#0284C7;font-size:11px;line-height:22px;text-align:center;vertical-align:middle;">&#9670;</span>
              <span class="sc-muted" style="font-size:13px;line-height:1.7;color:#475569;vertical-align:middle;">${fallbackBefore}<a href="${escapedCtaUrl}" target="_blank" rel="noopener noreferrer" class="sc-link" style="color:#0369A1;font-weight:600;text-decoration:underline;text-underline-offset:2px;display:inline-block;padding:2px 0;">${fallbackLinkText}</a>${fallbackAfter}</span>
            </td>
          </tr>
        </table>`
      : "";

  const expiryHtml = options.expiryNote
    ? `<p class="sc-muted" style="margin:0 0 14px 0;font-size:13px;line-height:1.5;color:#475569;overflow-wrap:break-word;">${escapeHtml(options.expiryNote)}</p>`
    : "";

  const safetyBorder = options.tone === "warning" ? "#F59E0B" : "#CBD5E1";
  const safetyBg = options.tone === "warning" ? "#FFFBEB" : "#F8FAFC";
  const safetyColor = options.tone === "warning" ? "#92400E" : "#475569";

  return `<!DOCTYPE html>
<html lang="${options.locale}" dir="${getLanguageOption(options.locale).dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${safeTitle}</title>
  <style>
    :root {
      color-scheme: light dark;
      supported-color-schemes: light dark;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      background-color: #EEF2F7;
      color: #0F172A;
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    .sc-heading {
      font-size: 22px;
      font-size: clamp(1.25rem, 1.1rem + 0.8vw, 1.5rem);
      text-wrap: balance;
    }
    .sc-body {
      text-wrap: pretty;
    }
    @media only screen and (max-width: 480px) {
      .sc-outer {
        padding: 18px 10px 26px 10px !important;
      }
      .sc-card-pad {
        padding: 22px 18px 20px 18px !important;
      }
      .sc-cta-wrap, .sc-cta {
        width: 100% !important;
        text-align: center !important;
      }
    }
    @media (prefers-color-scheme: dark) {
      html, body, .sc-canvas {
        background-color: #070B12 !important;
        color: #F8FAFC !important;
      }
      .sc-card {
        background-color: #0F1623 !important;
        border-color: #1E293B !important;
        box-shadow: 0 18px 40px -16px rgba(0, 0, 0, 0.75) !important;
      }
      .sc-wordmark {
        color: #F8FAFC !important;
      }
      .sc-wordmark-accent, .sc-link {
        color: #38BDF8 !important;
      }
      .sc-heading, .sc-strong, .sc-otp {
        color: #F8FAFC !important;
      }
      .sc-body {
        color: #CBD5E1 !important;
      }
      .sc-muted, .sc-footer {
        color: #94A3B8 !important;
      }
      .sc-panel {
        background-color: #162033 !important;
        border-color: #27354D !important;
      }
      .sc-fallback {
        background-color: #162033 !important;
        background-image: none !important;
        border-color: #27354D !important;
      }
      .sc-fallback-icon {
        background-color: #0C2340 !important;
        color: #7DD3FC !important;
      }
      .sc-safety {
        background-color: #131C2D !important;
        border-color: #334155 !important;
        color: #CBD5E1 !important;
      }
      .sc-safety-warning {
        background-color: #291D0B !important;
        border-color: #D97706 !important;
        color: #FDE68A !important;
      }
      .sc-badge-default {
        background-color: #0C2340 !important;
        border-color: #1D4ED8 !important;
        color: #7DD3FC !important;
      }
      .sc-badge-warning {
        background-color: #2C1B07 !important;
        border-color: #D97706 !important;
        color: #FCD34D !important;
      }
      .sc-badge-success {
        background-color: #052E23 !important;
        border-color: #059669 !important;
        color: #6EE7B7 !important;
      }
    }
    [data-ogsc] .sc-canvas, [data-ogsb] .sc-canvas {
      background-color: #070B12 !important;
    }
    [data-ogsc] .sc-card, [data-ogsb] .sc-card {
      background-color: #0F1623 !important;
      border-color: #1E293B !important;
    }
    [data-ogsc] .sc-fallback, [data-ogsb] .sc-fallback {
      background-color: #162033 !important;
      background-image: none !important;
      border-color: #27354D !important;
    }
    [data-ogsc] .sc-fallback-icon, [data-ogsb] .sc-fallback-icon {
      background-color: #0C2340 !important;
      color: #7DD3FC !important;
    }
    [data-ogsc] .sc-heading, [data-ogsc] .sc-wordmark, [data-ogsc] .sc-strong, [data-ogsc] .sc-otp {
      color: #F8FAFC !important;
    }
    [data-ogsc] .sc-body {
      color: #CBD5E1 !important;
    }
    [data-ogsc] .sc-muted, [data-ogsc] .sc-footer {
      color: #94A3B8 !important;
    }
    @media (forced-colors: active) {
      .sc-canvas, .sc-card, .sc-panel, .sc-safety {
        background-color: Canvas !important;
        color: CanvasText !important;
        border-color: CanvasText !important;
      }
      .sc-fallback, .sc-fallback-icon {
        background-color: Canvas !important;
        background-image: none !important;
        color: CanvasText !important;
        border-color: CanvasText !important;
      }
      .sc-fallback-accent {
        background-color: Highlight !important;
        background-image: none !important;
      }
      .sc-cta {
        background-color: ButtonFace !important;
        background-image: none !important;
        color: ButtonText !important;
        border: 2px solid ButtonText !important;
      }
      .sc-link {
        color: LinkText !important;
      }
      .sc-badge {
        border: 1px solid Highlight !important;
        color: CanvasText !important;
      }
    }
  </style>
</head>
<body class="sc-canvas" style="margin:0;padding:0;background-color:#EEF2F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;">${safePreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="sc-canvas" style="background-color:#EEF2F7;">
    <tr>
      <td align="center" class="sc-outer" style="padding:32px 16px 40px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;width:100%;">
          <tr>
            <td style="padding:0 0 18px 4px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" valign="middle" width="34" height="34" style="width:34px;height:34px;border-radius:17px;background-color:#0084FF;background-image:linear-gradient(135deg,#38BDF8 0%,#0084FF 100%);font-size:18px;font-weight:800;line-height:34px;color:#FFFFFF;text-align:center;">S</td>
                  <td valign="middle" style="padding-left:10px;font-size:20px;font-weight:800;letter-spacing:-0.03em;line-height:1;">
                    <span class="sc-wordmark" style="color:#0F172A;">Silver</span><span class="sc-wordmark-accent" style="color:#0084FF;">Chat</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="sc-card" style="background-color:#FFFFFF;border:1px solid #D5DEE9;border-radius:18px;overflow:hidden;box-shadow:0 12px 32px -12px rgba(15,23,42,0.12);">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="height:3px;line-height:3px;font-size:1px;background-color:#0084FF;background-image:linear-gradient(90deg,#0084FF 0%,#38BDF8 50%,#0084FF 100%);">&nbsp;</td>
                </tr>
                <tr>
                  <td class="sc-card-pad" style="padding:28px 28px 24px 28px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;">
                      <tr>
                        <td class="sc-badge sc-badge-${options.tone}" style="padding:5px 11px;border-radius:999px;background-color:${badgePalette.lightBg};border:1px solid ${badgePalette.lightBorder};font-size:11px;font-weight:700;letter-spacing:0.08em;line-height:1.2;text-transform:uppercase;color:${badgePalette.lightText};">
                          <span aria-hidden="true">${badgePalette.icon}&nbsp;</span>${safeBadge}
                        </td>
                      </tr>
                    </table>
                    <h1 class="sc-heading" style="margin:0 0 14px 0;font-size:22px;font-weight:700;line-height:1.28;letter-spacing:-0.02em;color:#0F172A;">${safeHeading}</h1>
                    ${paragraphsHtml}
                    ${metaHtml}
                    ${otpHtml}
                    ${ctaHtml}
                    ${expiryHtml}
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:18px 0 0 0;border-collapse:separate;">
                      <tr>
                        <td class="sc-safety ${options.tone === "warning" ? "sc-safety-warning" : ""}" style="padding:12px 14px;border-radius:12px;background-color:${safetyBg};border:1px solid ${safetyBorder};font-size:13px;line-height:1.5;color:${safetyColor};overflow-wrap:break-word;">
                          ${safeSafety}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="sc-footer" align="center" style="padding:18px 12px 0 12px;font-size:12px;line-height:1.5;color:#475569;">
              ${safeFooter}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

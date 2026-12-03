import type { AuthEmailTemplateId, EmailTone, Locale } from "./types.ts";

export interface TemplateCopy {
  subject: string;
  preheader: string;
  badge: string;
  tone: EmailTone;
  heading: string;
  intro: string;
  detail?: string;
  ctaLabel?: string;
  fallbackText?: string;
  fallbackLinkText?: string;
  otpLabel?: string;
  expiryNote?: string;
  safetyNote: string;
}

export interface EmailLocaleDictionary extends Record<AuthEmailTemplateId, TemplateCopy> {
  labels: {
    currentEmail: string;
    newEmail: string;
    event: string;
    footer: string;
  };
}

export const EMAIL_COPY: Record<Locale, EmailLocaleDictionary> = {
  en: {
    labels: {
      currentEmail: "Current email",
      newEmail: "New email",
      event: "Security event",
      footer: "SilverChat · Privacy-first messaging",
    },
    magic_link: {
      subject: "Your SilverChat sign-in link",
      preheader: "Use this magic link to sign in. It expires in 10 minutes.",
      badge: "Sign in",
      tone: "default",
      heading: "Sign in to SilverChat",
      intro: "Tap the button below to access your conversations without a password.",
      ctaLabel: "Sign in to SilverChat",
      fallbackText: "You can also open {link} in your browser.",
      fallbackLinkText: "this sign-in link",
      expiryNote: "This link expires in 10 minutes and can only be used once.",
      safetyNote: "If you didn't request this link, you can safely ignore this email.",
    },
    signup_link: {
      subject: "Confirm your SilverChat account",
      preheader: "One click to verify your email and finish creating your account.",
      badge: "New account",
      tone: "default",
      heading: "Welcome to SilverChat",
      intro: "Confirm your email address to activate your account and pick your username.",
      ctaLabel: "Confirm email & continue",
      fallbackText: "You can also open {link} in your browser.",
      fallbackLinkText: "this confirmation link",
      expiryNote: "This link expires in 10 minutes.",
      safetyNote: "If you didn't start creating an account, you can ignore this message.",
    },
    email_change_current: {
      subject: "Confirm email change on SilverChat",
      preheader: "Approve updating your SilverChat email address.",
      badge: "Email verification",
      tone: "warning",
      heading: "Confirm your email change",
      intro:
        "We received a request to change the email address on your SilverChat account. Because double confirmation is enabled, both your current and new addresses must confirm.",
      ctaLabel: "Approve email change",
      fallbackText: "You can also open {link} in your browser.",
      fallbackLinkText: "this approval link",
      expiryNote: "This confirmation link expires in 10 minutes.",
      safetyNote:
        "If you did not request this change, do not click the link—review your account security settings immediately.",
    },
    email_change_new: {
      subject: "Verify your new SilverChat email",
      preheader: "Confirm this new email address for your SilverChat account.",
      badge: "New email",
      tone: "default",
      heading: "Verify your new email address",
      intro:
        "Confirm that you want to use this address for your SilverChat account. If you haven't confirmed from your previous address yet, remember to approve that email too.",
      ctaLabel: "Verify new email",
      fallbackText: "You can also open {link} in your browser.",
      fallbackLinkText: "this verification link",
      expiryNote: "This verification link expires in 10 minutes.",
      safetyNote: "If you weren't expecting this request, you can safely ignore this email.",
    },
    reauthentication: {
      subject: "Your SilverChat verification code",
      preheader: "Enter this 6-digit security code to continue.",
      badge: "Verification code",
      tone: "default",
      heading: "Confirm it's you",
      intro: "Use the one-time security code below to verify your identity on SilverChat.",
      otpLabel: "One-time code",
      expiryNote: "This code expires in 10 minutes. Never share it with anyone.",
      safetyNote: "If you didn't request this code, review your active sessions in Settings.",
    },
    security_email_changed: {
      subject: "Security alert: your SilverChat email changed",
      preheader: "The primary email address on your SilverChat account was updated.",
      badge: "Security alert",
      tone: "warning",
      heading: "Your account email was changed",
      intro:
        "This is a confirmation that the email address linked to your SilverChat account was updated.",
      ctaLabel: "Review account settings",
      fallbackText: "You can also open {link} to review your account settings.",
      fallbackLinkText: "this link",
      safetyNote:
        "If you didn't make this change, sign in right away and check your active devices and 2FA settings.",
    },
    security_mfa_enrolled: {
      subject: "Two-factor authentication enabled on SilverChat",
      preheader: "An authenticator app was added to protect your SilverChat account.",
      badge: "Security update",
      tone: "success",
      heading: "2FA is now active",
      intro:
        "An authenticator app was added to your SilverChat account. Future sign-ins will require your verification code.",
      ctaLabel: "View security settings",
      fallbackText: "You can also open {link} to review your security settings.",
      fallbackLinkText: "this link",
      safetyNote:
        "If you did not enable two-factor authentication, review your active devices immediately.",
    },
    security_mfa_unenrolled: {
      subject: "Security alert: two-factor authentication removed",
      preheader: "An authenticator app was removed from your SilverChat account.",
      badge: "Security alert",
      tone: "warning",
      heading: "2FA was removed from your account",
      intro:
        "Two-factor authentication was disabled or reset on your SilverChat account. Make sure you re-enroll an authenticator app if you used a recovery code.",
      ctaLabel: "Open security settings",
      fallbackText: "You can also open {link} to review your security settings.",
      fallbackLinkText: "this link",
      safetyNote:
        "If you did not authorize this change, sign out of other devices and re-enable 2FA immediately.",
    },
    security_notice: {
      subject: "SilverChat account security notice",
      preheader: "An account security update occurred on SilverChat.",
      badge: "Security notice",
      tone: "default",
      heading: "Account security update",
      intro: "We detected a security-related update on your SilverChat account.",
      ctaLabel: "Review security settings",
      fallbackText: "You can also open {link} to review your security settings.",
      fallbackLinkText: "this link",
      safetyNote:
        "If you don't recognize this activity, review your active devices and security settings.",
    },
  },
  es: {
    labels: {
      currentEmail: "Correo actual",
      newEmail: "Nuevo correo",
      event: "Evento de seguridad",
      footer: "SilverChat · Mensajería con privacidad primero",
    },
    magic_link: {
      subject: "Tu enlace para entrar a SilverChat",
      preheader: "Usa este enlace mágico para iniciar sesión. Expira en 10 minutos.",
      badge: "Iniciar sesión",
      tone: "default",
      heading: "Inicia sesión en SilverChat",
      intro: "Pulsa el botón para entrar a tus conversaciones sin necesidad de contraseña.",
      ctaLabel: "Entrar a SilverChat",
      fallbackText: "También puedes abrir {link} en tu navegador.",
      fallbackLinkText: "este enlace de acceso",
      expiryNote: "Este enlace expira en 10 minutos y solo puede usarse una vez.",
      safetyNote: "Si no solicitaste este enlace, puedes ignorar este correo con tranquilidad.",
    },
    signup_link: {
      subject: "Confirma tu cuenta en SilverChat",
      preheader: "Un clic para verificar tu correo y terminar de crear tu cuenta.",
      badge: "Cuenta nueva",
      tone: "default",
      heading: "Bienvenido a SilverChat",
      intro:
        "Confirma tu dirección de correo para activar tu cuenta y elegir tu nombre de usuario.",
      ctaLabel: "Confirmar correo y continuar",
      fallbackText: "También puedes abrir {link} en tu navegador.",
      fallbackLinkText: "este enlace de confirmación",
      expiryNote: "Este enlace expira en 10 minutos.",
      safetyNote: "Si no empezaste a crear una cuenta, puedes ignorar este mensaje.",
    },
    email_change_current: {
      subject: "Confirma el cambio de correo en SilverChat",
      preheader: "Aprueba la actualización de tu correo en SilverChat.",
      badge: "Verificación de correo",
      tone: "warning",
      heading: "Confirma tu cambio de correo",
      intro:
        "Recibimos una solicitud para cambiar el correo de tu cuenta en SilverChat. Como la doble confirmación está activa, debes aprobarlo desde tu correo actual y desde el nuevo.",
      ctaLabel: "Aprobar cambio de correo",
      fallbackText: "También puedes abrir {link} en tu navegador.",
      fallbackLinkText: "este enlace de aprobación",
      expiryNote: "Este enlace de confirmación expira en 10 minutos.",
      safetyNote:
        "Si no solicitaste este cambio, no hagas clic en el enlace y revisa de inmediato la seguridad de tu cuenta.",
    },
    email_change_new: {
      subject: "Verifica tu nuevo correo en SilverChat",
      preheader: "Confirma esta nueva dirección para tu cuenta de SilverChat.",
      badge: "Nuevo correo",
      tone: "default",
      heading: "Verifica tu nuevo correo",
      intro:
        "Confirma que deseas usar esta dirección en tu cuenta de SilverChat. Si aún no confirmas desde tu correo anterior, recuerda aprobar ese mensaje también.",
      ctaLabel: "Verificar nuevo correo",
      fallbackText: "También puedes abrir {link} en tu navegador.",
      fallbackLinkText: "este enlace de verificación",
      expiryNote: "Este enlace de verificación expira en 10 minutos.",
      safetyNote: "Si no esperabas esta solicitud, puedes ignorar este correo con tranquilidad.",
    },
    reauthentication: {
      subject: "Tu código de verificación de SilverChat",
      preheader: "Introduce este código de 6 dígitos para continuar.",
      badge: "Código de verificación",
      tone: "default",
      heading: "Confirma que eres tú",
      intro: "Usa el siguiente código de un solo uso para verificar tu identidad en SilverChat.",
      otpLabel: "Código de un solo uso",
      expiryNote: "Este código expira en 10 minutos. Nunca lo compartas con nadie.",
      safetyNote: "Si no solicitaste este código, revisa tus sesiones activas en Ajustes.",
    },
    security_email_changed: {
      subject: "Alerta de seguridad: cambió tu correo en SilverChat",
      preheader: "Se actualizó la dirección principal de tu cuenta en SilverChat.",
      badge: "Alerta de seguridad",
      tone: "warning",
      heading: "Se cambió el correo de tu cuenta",
      intro:
        "Te confirmamos que la dirección de correo vinculada a tu cuenta de SilverChat fue actualizada.",
      ctaLabel: "Revisar ajustes de cuenta",
      fallbackText: "También puedes abrir {link} para revisar los ajustes de tu cuenta.",
      fallbackLinkText: "este enlace",
      safetyNote:
        "Si no realizaste este cambio, inicia sesión de inmediato y revisa tus dispositivos activos y tu 2FA.",
    },
    security_mfa_enrolled: {
      subject: "Autenticación de dos factores activada en SilverChat",
      preheader: "Se vinculó una app autenticadora para proteger tu cuenta.",
      badge: "Actualización de seguridad",
      tone: "success",
      heading: "El 2FA ya está activo",
      intro:
        "Se añadió una app autenticadora a tu cuenta de SilverChat. Los próximos inicios de sesión pedirán tu código de verificación.",
      ctaLabel: "Ver ajustes de seguridad",
      fallbackText: "También puedes abrir {link} para revisar los ajustes de seguridad.",
      fallbackLinkText: "este enlace",
      safetyNote:
        "Si no activaste la autenticación de dos factores, revisa tus dispositivos activos de inmediato.",
    },
    security_mfa_unenrolled: {
      subject: "Alerta de seguridad: se quitó el 2FA de SilverChat",
      preheader: "Se eliminó una app autenticadora de tu cuenta en SilverChat.",
      badge: "Alerta de seguridad",
      tone: "warning",
      heading: "Se quitó el 2FA de tu cuenta",
      intro:
        "La autenticación de dos factores fue desactivada o restablecida en tu cuenta. Si usaste un código de respaldo, recuerda volver a configurar tu app autenticadora.",
      ctaLabel: "Abrir ajustes de seguridad",
      fallbackText: "También puedes abrir {link} para revisar los ajustes de seguridad.",
      fallbackLinkText: "este enlace",
      safetyNote:
        "Si no autorizaste este cambio, cierra sesión en otros dispositivos y reactiva el 2FA de inmediato.",
    },
    security_notice: {
      subject: "Aviso de seguridad de tu cuenta en SilverChat",
      preheader: "Ocurrió una actualización de seguridad en tu cuenta de SilverChat.",
      badge: "Aviso de seguridad",
      tone: "default",
      heading: "Actualización de seguridad",
      intro: "Detectamos un cambio relacionado con la seguridad de tu cuenta en SilverChat.",
      ctaLabel: "Revisar ajustes de seguridad",
      fallbackText: "También puedes abrir {link} para revisar los ajustes de seguridad.",
      fallbackLinkText: "este enlace",
      safetyNote:
        "Si no reconoces esta actividad, revisa tus dispositivos activos y ajustes de seguridad.",
    },
  },
};

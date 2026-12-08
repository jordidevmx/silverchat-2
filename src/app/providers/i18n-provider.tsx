import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { localize, type TranslationParams } from "@/i18n";
import { registerBeforeSignOut } from "@/lib/auth";
import {
  detectDeviceLanguage,
  type Language,
  readStoredLanguage,
  storeLanguage,
} from "@/lib/language";
import { applyManifestLanguage } from "@/lib/manifest";

const spanish: Record<string, string> = {
  Settings: "Ajustes",
  "Your space, your way.": "Tu espacio, a tu manera.",
  Profile: "Perfil",
  "Edit profile": "Editar perfil",
  Account: "Cuenta",
  Devices: "Dispositivos",
  Storage: "Almacenamiento",
  Privacy: "Privacidad",
  Appearance: "Apariencia",
  Notifications: "Notificaciones",
  About: "Acerca de",
  Security: "Seguridad",
  "Security summary": "Resumen de seguridad",
  "Backup codes": "Códigos de respaldo",
  "Active devices": "Dispositivos activos",
  "Not enabled": "No activada",
  "Not set up": "Sin configurar",
  Enabled: "Activada",
  Verified: "Verificado",
  Unavailable: "No disponible",
  "Manage devices": "Gestionar dispositivos",
  "Keep your account in your hands.": "Mantén tu cuenta bajo tu control.",
  "Authenticator app": "Aplicación de autenticación",
  "Regenerate backup codes": "Regenerar códigos de respaldo",
  "Disable 2FA": "Desactivar 2FA",
  "Enable 2FA": "Activar 2FA",
  "Add a code from your authenticator app when signing in.":
    "Añade un código de tu aplicación de autenticación al iniciar sesión.",
  "Starting setup…": "Iniciando configuración…",
  "Set up your authenticator": "Configura tu autenticador",
  "Disable two-factor authentication?": "¿Desactivar la autenticación de dos factores?",
  "Regenerate backup codes?": "¿Regenerar los códigos de respaldo?",
  "Scan this code with your authenticator app, then enter the six-digit code.":
    "Escanea este código con tu aplicación de autenticación y luego introduce el código de seis dígitos.",
  "Authenticator enrollment QR code": "Código QR de configuración del autenticador",
  "Or enter this setup key:": "O introduce esta clave de configuración:",
  "This will remove 2FA from your account. Anyone with access to your email will be able to sign in.":
    "Esto eliminará 2FA de tu cuenta. Cualquier persona con acceso a tu correo podrá iniciar sesión.",
  "This will invalidate all existing backup codes.":
    "Esto invalidará todos los códigos de respaldo existentes.",
  "Verifying…": "Verificando…",
  "Verify and continue": "Verificar y continuar",
  "Save your backup codes": "Guarda tus códigos de respaldo",
  "Navigation stays locked until you confirm these codes are saved and select Done.":
    "La navegación permanecerá bloqueada hasta que confirmes que guardaste los códigos y pulses Listo.",
  "Save these codes somewhere safe. You won’t see them again. Each code can be used once.":
    "Guarda estos códigos en un lugar seguro. No volverás a verlos. Cada código se puede usar una vez.",
  "I’ve saved these codes": "Ya guardé estos códigos",
  Done: "Listo",
  "Your account is protected with 2FA.": "Tu cuenta está protegida con 2FA.",
  "Two-factor authentication disabled": "Autenticación de dos factores desactivada",
  "We couldn’t start setup. Please try again.":
    "No pudimos iniciar la configuración. Inténtalo de nuevo.",
  "2FA is enabled, but backup codes couldn’t be saved. Use Regenerate backup codes to try again.":
    "2FA está activada, pero no se pudieron guardar los códigos de respaldo. Usa Regenerar códigos de respaldo para intentarlo de nuevo.",
  "Two-factor authentication is disabled.": "La autenticación de dos factores se ha desactivado.",
  "We couldn’t complete that change. Check your code and try again.":
    "No pudimos completar el cambio. Revisa el código e inténtalo de nuevo.",
  "Codes copied.": "Códigos copiados.",
  "Copy unavailable. Download the codes instead.": "No se puede copiar. Descarga los códigos.",
  "Danger Zone": "Zona Peligrosa",
  "Delete Account": "Eliminar Cuenta",
  Manage: "Gestionar",
  "Authenticator code": "Código de autenticación",
  "Digit 1": "Dígito 1",
  "Digit 2": "Dígito 2",
  "Digit 3": "Dígito 3",
  "Digit 4": "Dígito 4",
  "Digit 5": "Dígito 5",
  "Digit 6": "Dígito 6",
  "Download .txt": "Descargar .txt",
  "Copy all": "Copiar todo",
  "2FA setup completed successfully": "Configuración de 2FA completada correctamente",
  "Confirmation closes automatically": "La confirmación se cierra automáticamente",
  Back: "Volver",
  "Back to chats": "Volver a chats",
  Install: "Instalar",
  "Log out": "Cerrar sesión",
  Cancel: "Cancelar",
  Save: "Guardar",
  "Saving…": "Guardando…",
  Saved: "Guardado",
  "Loading…": "Cargando…",
  "Try again": "Reintentar",
  "Something went wrong. Please try again.": "Algo salió mal. Inténtalo de nuevo.",
  "Display name": "Nombre visible",
  "First name": "Nombre",
  "Last name": "Apellido",
  Username: "Nombre de usuario",
  Bio: "Biografía",
  "Social links": "Enlaces sociales",
  "Save profile": "Guardar perfil",
  "Profile updated": "Perfil actualizado",
  "Change photo": "Cambiar foto",
  "View photo": "Ver foto",
  "Take photo": "Tomar foto",
  "Upload photo": "Subir foto",
  "Remove photo": "Eliminar foto",
  Zoom: "Ampliación",
  "Profile photo updated": "Foto de perfil actualizada",
  Theme: "Tema",
  Light: "Claro",
  Dark: "Oscuro",
  System: "Sistema",
  "Accent color": "Color de acento",
  Language: "Idioma",
  blue: "azul",
  purple: "morado",
  red: "rojo",
  orange: "naranja",
  yellow: "amarillo",
  green: "verde",
  "Make yourself at home.": "Siéntete como en casa.",
  "These preferences follow you across devices.":
    "Estas preferencias te acompañan en todos tus dispositivos.",
  "Chat background": "Fondo de chat",
  "Choose a background for your conversations.": "Elige un fondo para tus conversaciones.",
  Default: "Predeterminado",
  Mercury: "Mercurio",
  Obsidian: "Obsidiana",
  Prism: "Prisma",
  Horizon: "Horizonte",
  "Custom image": "Imagen personalizada",
  "Upload image": "Subir imagen",
  "Applying…": "Aplicando…",
  "Remove custom image": "Quitar imagen personalizada",
  "Background dimming": "Atenuación del fondo",
  "This background is stored on this device.": "Este fondo se guarda en este dispositivo.",
  "Unsupported image format. Use PNG, JPG, WebP, GIF, BMP, or AVIF.":
    "Formato de imagen no admitido. Usa PNG, JPG, WebP, GIF, BMP o AVIF.",
  "Choose an image smaller than 10 MB.": "Elige una imagen de menos de 10 MB.",
  "That file is empty. Try another image.": "Ese archivo está vacío. Prueba con otra imagen.",
  "This image could not be read. Try another one.": "No se pudo leer esta imagen. Prueba con otra.",
  "This image could not be saved on this device.":
    "No se pudo guardar esta imagen en este dispositivo.",
  "This image could not be synced to your account. Please try again.":
    "No se pudo sincronizar esta imagen con tu cuenta. Inténtalo de nuevo.",
  "Custom image applied.": "Imagen personalizada aplicada.",
  "Custom background removed.": "Fondo personalizado eliminado.",
  Sound: "Sonido",
  "Message previews": "Vista previa de mensajes",
  "Notification preferences": "Preferencias de notificaciones",
  "Push notifications require installing the app. In-browser notifications are shown while the app is open in a tab.":
    "Las notificaciones push requieren instalar la app. Las notificaciones del navegador se muestran mientras la app está abierta en una pestaña.",
  "Push notifications are enabled on this device.":
    "Las notificaciones push están activadas en este dispositivo.",
  "Notifications are turned off for this account.":
    "Las notificaciones están desactivadas para esta cuenta.",
  "Enable push notifications": "Activar notificaciones push",
  Enable: "Activar",
  "Not now": "Ahora no",
  Reload: "Recargar",
  "New version available.": "Nueva versión disponible.",
  "You’re offline": "Estás sin conexión",
  "You’re offline. Messages will be sent when you reconnect.":
    "Estás sin conexión. Los mensajes se enviarán al reconectar.",
  "Enable notifications to receive messages and calls when SilverChat is in the background.":
    "Activa las notificaciones para recibir mensajes y llamadas cuando SilverChat esté en segundo plano.",
  "Notifications are blocked in your browser settings. Allow them for this site to receive push notifications.":
    "Las notificaciones están bloqueadas en los ajustes de tu navegador. Permítelas para este sitio para recibir notificaciones push.",
  "Install SilverChat to your Home Screen to enable push notifications on iOS (16.4+).":
    "Instala SilverChat en tu pantalla de inicio para activar notificaciones push en iOS (16.4+).",
  "Push notifications are not supported by this browser.":
    "Este navegador no admite notificaciones push.",
  "Push notifications are not configured for this environment yet.":
    "Las notificaciones push aún no están configuradas en este entorno.",
  "To install SilverChat on iOS: tap Share → Add to Home Screen.":
    "Para instalar SilverChat en iOS: toca Compartir → Añadir a la pantalla de inicio.",
  "Preview notification": "Probar notificación",
  "New message": "Nuevo mensaje",
  "New reaction": "Nueva reacción",
  "This is how your message previews look.": "Así se ven las vistas previas de tus mensajes.",
  Email: "Correo electrónico",
  "Change email": "Cambiar correo",
  "New email": "Nuevo correo",
  Confirm: "Confirmar",
  "Delete account": "Eliminar cuenta",
  "Cancel deletion": "Cancelar eliminación",
  "Add another account": "Añadir otra cuenta",
  "Two-factor authentication": "Autenticación de dos factores",
  "Delete your account?": "¿Eliminar tu cuenta?",
  "Type DELETE to confirm": "Escribe DELETE para confirmar",
  "Schedule deletion": "Programar eliminación",
  "Log out of SilverChat?": "¿Cerrar sesión en SilverChat?",
  "You’ll need to sign in again with a magic link.":
    "Tendrás que iniciar sesión de nuevo con un enlace mágico.",
  "Also sign out of all other devices": "Cerrar sesión también en los demás dispositivos",
  "Sign out all other devices": "Cerrar sesión en los demás dispositivos",
  "Your current session will stay signed in.": "Tu sesión actual permanecerá abierta.",
  "Other devices signed out": "Sesión cerrada en los demás dispositivos",
  "This device": "Este dispositivo",
  "No devices recorded yet.": "Todavía no hay dispositivos registrados.",
  "Blocked contacts": "Contactos bloqueados",
  "You haven’t blocked anyone.": "No has bloqueado a nadie.",
  Unblock: "Desbloquear",
  Unblocked: "Desbloqueado",
  Block: "Bloquear",
  Report: "Reportar",
  "Search contacts": "Buscar contactos",
  "No contacts found.": "No se encontraron contactos.",
  "Profile photo": "Foto de perfil",
  "File metadata": "Metadatos de archivos",
  "Removed automatically": "Se eliminan automáticamente",
  "Last seen & online": "Última conexión y en línea",
  Stories: "Historias",
  "Show when I’m online and last seen": "Mostrar cuándo estoy en línea y mi última conexión",
  "Send read receipts": "Enviar confirmaciones de lectura",
  "When on, others can see when you’ve read their messages. When off, you won’t see their read receipts either.":
    "Si están activadas, otros ven cuándo has leído sus mensajes. Si están desactivadas, tampoco verás sus confirmaciones.",
  "Turn off read receipts?": "¿Desactivar confirmaciones de lectura?",
  "When read receipts are off, you won’t see when others have read your messages, and they won’t see when you’ve read theirs. This applies to everyone until you turn it back on.":
    "Si desactivas las confirmaciones, no verás cuándo otros leen tus mensajes y ellos tampoco verán cuándo lees los suyos. Se aplica a todos hasta que las vuelvas a activar.",
  "Keep enabled": "Mantener activadas",
  "Turn off": "Desactivar",
  Everyone: "Todos",
  "My contacts": "Mis contactos",
  "My contacts except…": "Mis contactos excepto…",
  Nobody: "Nadie",
  "Manage exclusions": "Gestionar exclusiones",
  "Hide from…": "Ocultar a…",
  "Custom links": "Enlaces personalizados",
  "Add custom link": "Añadir enlace personalizado",
  "Save links": "Guardar enlaces",
  Label: "Etiqueta",
  "URL or text": "URL o texto",
  "Remove link": "Eliminar enlace",
  Avatars: "Avatares",
  "Chat backgrounds": "Fondos de chat",
  "Chat media": "Archivos de chats",
  "Channel media": "Archivos de canales",
  "Storage usage": "Uso de almacenamiento",
  used: "usados",
  "Soft indicator only; this is not an account quota.":
    "Solo un indicador orientativo; no es una cuota de cuenta.",
  "Files are automatically compressed on upload. Larger limits may apply.":
    "Los archivos se comprimen al subirlos. Pueden aplicarse límites mayores.",
  "Terms of Service": "Términos del servicio",
  "Privacy Policy": "Política de privacidad",
  "Coming soon": "Próximamente",
  "Open-source licenses": "Licencias de código abierto",
  Version: "Versión",
  "Send message": "Enviar mensaje",
  "Profile unavailable": "Perfil no disponible",
  "This profile is unavailable or hidden by privacy settings.":
    "Este perfil no está disponible o está oculto por los ajustes de privacidad.",
  "Your account will be permanently deleted after a 30-day grace period. During this time, you can cancel this from any device.":
    "Tu cuenta se eliminará permanentemente tras un plazo de 30 días. Durante este tiempo puedes cancelarlo desde cualquier dispositivo.",
  "Your messages will remain visible to other users in your conversations but attributed to “Deleted User”. Your profile, avatar, and personal data will be removed.":
    "Tus mensajes seguirán visibles para otros usuarios como «Usuario eliminado». Se eliminarán tu perfil, avatar y datos personales.",
  "Log in": "Iniciar sesión",
  "Get started": "Empezar",
  "Good conversations": "Las buenas conversaciones",
  "need their own space.": "merecen su propio espacio.",
  "SilverChat — Privacy-first messaging.": "SilverChat — Mensajería con privacidad primero.",
  "A place to catch up, share a moment, and feel closer to your people.":
    "Un lugar para ponerte al día, compartir un momento y sentirte más cerca de tu gente.",
  "Your email is all you need to begin.": "Solo necesitas tu correo para empezar.",
  "An illustration of a private conversation": "Ilustración de una conversación privada",
  "Got a minute?": "¿Tienes un minuto?",
  "For you? Always.": "¿Para ti? Siempre.",
  "Let’s catch up.": "Pongámonos al día.",
  "A little closer, wherever you are.": "Un poco más cerca, estés donde estés.",
  "Made for the conversations that matter.": "Hecho para las conversaciones que importan.",
  "Return home": "Volver al inicio",
  "Review devices": "Revisar dispositivos",
  "Open security settings": "Abrir seguridad",
  Dismiss: "Cerrar",
  "Backup code used. Please re-enable 2FA in settings.":
    "Usaste un código de respaldo. Reactiva 2FA en ajustes.",
  "Sign out": "Cerrar sesión",
  "Web Browser": "Navegador web",
  "iOS Device": "Dispositivo iOS",
  "Android Device": "Dispositivo Android",
  "Windows PC": "PC con Windows",
  Mentions: "Menciones",
  "Connection issues — some content may be unavailable. Retrying…":
    "Problemas de conexión: parte del contenido puede no estar disponible. Reintentando…",
  "Could not load preferences.": "No se pudieron cargar las preferencias.",
  "Your preferences could not be saved. Retry to sync them.":
    "No se pudieron guardar tus preferencias. Reintenta sincronizarlas.",
  // Group creation and permissions
  "Group photo (optional)": "Foto del grupo (opcional)",
  "Selected group photo": "Foto del grupo seleccionada",
  "Group permissions": "Permisos del grupo",
  "Permission preset": "Preajuste de permisos",
  Open: "Abierto",
  Restricted: "Restringido",
  Custom: "Personalizado",
  "Only admins can add members": "Solo los administradores pueden añadir miembros",
  "Restrict direct member additions to owners and admins.":
    "Restringe las altas directas de miembros a propietarios y administradores.",
  "Only admins can share invite link":
    "Solo los administradores pueden compartir el enlace de invitación",
  "Only owners and admins can view and share the group link or QR code.":
    "Solo los propietarios y administradores pueden ver y compartir el enlace del grupo o el código QR.",
  "Only admins can send messages": "Solo los administradores pueden enviar mensajes",
  "Mute ordinary members in this group.": "Silencia a los miembros normales en este grupo.",
  "Only admins can edit group info":
    "Solo los administradores pueden editar la información del grupo",
  "Restrict name, description, and group photo edits to admins.":
    "Restringe la edición del nombre, la descripción y la foto del grupo a los administradores.",
  "Require admin approval": "Requerir aprobación de administradores",
  "Members joining via link or member add wait for an admin's approval.":
    "Los miembros que se unen por enlace o por alta directa esperan la aprobación de un administrador.",
  "Choose an image smaller than 20 MB.": "Elige una imagen de menos de 20 MB.",
  "Could not process photo": "No se pudo procesar la foto",
  "Discard crop": "Descartar recorte",
  "Apply photo": "Aplicar foto",
  // Group invites
  "Group invite link": "Enlace de invitación al grupo",
  "Loading invite link…": "Cargando enlace de invitación…",
  "Group invite QR code": "Código QR de invitación al grupo",
  Copied: "Copiado",
  "Copy link": "Copiar enlace",
  "Reset link": "Restablecer enlace",
  "Revoke link": "Revocar enlace",
  "No active invite link.": "No hay un enlace de invitación activo.",
  "Generate invite link": "Generar enlace de invitación",
  "Invite link rotated. Previous links are now inactive.":
    "Enlace de invitación restablecido. Los enlaces anteriores ya no están activos.",
  "Invite link revoked.": "Enlace de invitación revocado.",
  "Invite link copied": "Enlace de invitación copiado",
  "Pending join requests": "Solicitudes de unión pendientes",
  "Join request approved": "Solicitud de unión aprobada",
  "Join request declined": "Solicitud de unión rechazada",
  "Could not process request": "No se pudo procesar la solicitud",
  Approve: "Aprobar",
  Decline: "Rechazar",
  User: "Usuario",
  "Group invitation": "Invitación al grupo",
  "Join this SilverChat group using the invite link.":
    "Únete a este grupo de SilverChat con el enlace de invitación.",
  "Join request sent. An admin will review your request.":
    "Solicitud de unión enviada. Un administrador revisará tu solicitud.",
  "Group invite processed.": "Invitación al grupo procesada.",
  "This invite link is invalid or has been revoked.":
    "Este enlace de invitación no es válido o ha sido revocado.",
  "Invite token is missing.": "Falta el token de invitación.",
  "Joining…": "Uniéndose…",
  "Join group": "Unirse al grupo",
};
const I18nContext = createContext<{
  language: Language;
  /** An explicit choice by the user: applied and remembered on this device. */
  setLanguage: (value: Language) => void;
  /** A resolved value from the account: applied now, never remembered as a choice. */
  applyLanguage: (value: Language) => void;
  t: (value: string, params?: TranslationParams) => string;
} | null>(null);

/** Stored preference first, then the device language, then the default. */
function resolveLanguage(): Language {
  return readStoredLanguage() ?? detectDeviceLanguage();
}
export function I18nProvider({ children }: PropsWithChildren) {
  const [language, setLanguageState] = useState<Language>(resolveLanguage);
  const setLanguage = useCallback((value: Language) => {
    setLanguageState(value);
    storeLanguage(value);
  }, []);
  // An account value is authoritative while signed in. It does not overwrite the
  // stored key: that key records the device choice and is reset to the device
  // language on sign-out, which prevents stale values bleeding into another account.
  const applyLanguage = useCallback((value: Language) => setLanguageState(value), []);
  useEffect(() => {
    document.documentElement.lang = language;
    applyManifestLanguage(language);
  }, [language]);
  // Reset to the device language on sign-out so a second account never inherits
  // the previous account's stored preference. No extra marker is needed.
  useEffect(
    () =>
      registerBeforeSignOut(async () => {
        const next = detectDeviceLanguage();
        storeLanguage(next);
        setLanguageState(next);
      }),
    [],
  );
  return (
    <I18nContext.Provider
      value={{
        language,
        setLanguage,
        applyLanguage,
        t: (value, params) => localize(language, value, spanish[value] ?? value, params),
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}
export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("I18nProvider missing");
  return value;
}

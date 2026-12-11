import { useI18n } from "@/app/providers/i18n-provider";
import { localize, type TranslationParams } from "@/i18n";

const es: Record<string, string> = {
  // Calls page
  Calls: "Llamadas",
  "Recent voice and video activity": "Actividad reciente de voz y vídeo",
  All: "Todos",
  Missed: "Perdidas",
  "Search calls…": "Buscar llamadas…",
  "Clear search": "Borrar búsqueda",
  "No calls yet": "Aún no hay llamadas",
  "Voice and video calls with your contacts will appear here.":
    "Aquí aparecerán tus llamadas de voz y vídeo con tus contactos.",
  "No missed calls": "No hay llamadas perdidas",
  "Calls you miss will appear here.": "Las llamadas que pierdas aparecerán aquí.",
  "Could not load calls.": "No se pudieron cargar las llamadas.",
  Busy: "Ocupado",
  "Missed while busy": "Perdida mientras estabas en otra llamada",
  "{name} is busy": "{name} está ocupado",
  "Try again later.": "Inténtalo más tarde.",
  Close: "Cerrar",
  // Log rows
  "Voice call": "Llamada de voz",
  "Video call": "Videollamada",
  Outgoing: "Saliente",
  Incoming: "Entrante",
  "No answer": "Sin respuesta",
  Declined: "Rechazada",
  Canceled: "Cancelada",
  "Tap to call back": "Toca para devolver la llamada",
  // Inline call events
  "Missed voice call": "Llamada de voz perdida",
  "Missed video call": "Videollamada perdida",
  "Declined call": "Llamada rechazada",
  "Canceled call": "Llamada cancelada",
  "Call failed": "La llamada falló",
  "Could not update call details": "No se pudieron actualizar los detalles de la llamada",
  "Unavailable contact": "Contacto no disponible",
  Duration: "Duración",
  "Started by {name}": "Iniciada por {name}",
  Participants: "Participantes",
  "Start voice call": "Iniciar llamada de voz",
  // New call modal
  "New call": "Nueva llamada",
  "Search chats…": "Buscar chats…",
  "No contacts with active chats. Start a chat first.":
    "No hay contactos con chats activos. Inicia un chat primero.",
  "Could not load chats.": "No se pudieron cargar los chats.",
  // Ringing modals
  "Incoming voice call": "Llamada de voz entrante",
  "Incoming video call": "Videollamada entrante",
  "Calling…": "Llamando…",
  Accept: "Aceptar",
  Decline: "Rechazar",
  Cancel: "Cancelar",
  Hangup: "Colgar",
  // Active call
  "Camera off": "Cámara apagada",
  "Toggle video size": "Cambiar tamaño del vídeo",
  "Minimize call": "Minimizar llamada",
  "Active call": "Llamada activa",
  "Return to call": "Volver a la llamada",
  "Return to full screen": "Volver a pantalla completa",
  "Close floating video": "Cerrar ventana flotante",
  "Video call window. Drag or use arrow keys to move. Double-click to expand.":
    "Ventana de videollamada. Arrastra o usa las flechas para moverla. Doble toque para ampliar.",
  "Moved left": "Movido a la izquierda",
  "Moved right": "Movido a la derecha",
  "Moved up": "Movido hacia arriba",
  "Moved down": "Movido hacia abajo",
  You: "Tú",
  Muted: "Silenciado",
  "Ending…": "Finalizando…",
  // Controls (aria)
  "Mute microphone": "Silenciar micrófono",
  "Unmute microphone": "Activar micrófono",
  "Speaker on": "Altavoz activado",
  "Speaker off": "Altavoz silenciado",
  "Turn camera on": "Encender cámara",
  "Turn camera off": "Apagar cámara",
  // Toasts and errors
  "Call declined": "Llamada rechazada",
  "Call canceled": "Llamada cancelada",
  "Call ended": "Llamada finalizada",
  "Call failed. Try again.": "La llamada falló. Inténtalo de nuevo.",
  "Failed to start call. Try again.": "No se pudo iniciar la llamada. Inténtalo de nuevo.",
  "You are already in a call": "Ya estás en una llamada",
  "A call is already in progress in this chat": "Ya hay una llamada en curso en este chat",
  // Group calls
  "Group call": "Llamada grupal",
  "Incoming group call": "Llamada grupal entrante",
  "Calling the group…": "Llamando al grupo…",
  "Start group call": "Iniciar llamada grupal",
  "Choose who to call": "Elige a quién llamar",
  "Up to 7": "Hasta 7",
  "Search members…": "Buscar miembros…",
  "Start call": "Iniciar llamada",
  "No members match your search.": "Ningún miembro coincide con la búsqueda.",
  "Join call": "Unirse a la llamada",
  "View participant": "Ver participante",
  "Back to grid": "Volver a la rejilla",
  "Choose who to call from the chat header.": "Elige a quién llamar desde la cabecera del chat.",
  "Call is full": "La llamada está llena",
  "No one in this group is available to call.": "Nadie en este grupo está disponible para llamar.",
  // Media feedback and recovery
  microphone: "micrófono",
  camera: "cámara",
  "Microphone access": "Acceso al micrófono",
  "No one can hear you": "No te escuchan",
  "They can't see you": "No te ven",
  "Fix it": "Arréglalo",
  "Microphone blocked": "Micrófono bloqueado",
  "Camera blocked": "Cámara bloqueada",
  "Connecting microphone…": "Conectando micrófono…",
  "Connecting camera…": "Conectando cámara…",
  "Your microphone is blocked": "Tu micrófono está bloqueado",
  "Your camera is blocked": "Tu cámara está bloqueada",
  "No microphone found": "No se encontró ningún micrófono",
  "No camera found": "No se encontró ninguna cámara",
  "Your microphone is busy": "Tu micrófono está en uso",
  "Your camera is busy": "Tu cámara está en uso",
  "This browser cannot use the microphone": "Este navegador no puede usar el micrófono",
  "This browser cannot use the camera": "Este navegador no puede usar la cámara",
  "You are all set": "Todo listo",
  "Done, they can hear you.": "Listo, ya te escuchan.",
  "Done, they can see you.": "Listo, ya te ven.",
  "Status: {state}": "Estado: {state}",
  "permission blocked": "permiso bloqueado",
  "device not found": "dispositivo no encontrado",
  "device in use": "dispositivo en uso",
  "not supported": "no compatible",
  "Can't find it?": "¿No lo encuentras?",
  "If the setting is already allowed in the browser, check your system privacy settings and allow access to the device, then try again.":
    "Si ya está permitido en el navegador, revisa los ajustes de privacidad del sistema y concede el acceso al dispositivo; después, vuelve a intentarlo.",
  "Try again": "Reintentar",
  "Try again and call": "Reintentar y llamar",
  "Checking…": "Comprobando…",
  Continue: "Continuar",
  "Back to the call": "Volver a la llamada",
  // Recovery steps — Android Chrome (site)
  "Tap the lock or site-settings icon in the address bar.":
    "Toca el candado o el icono de ajustes del sitio en la barra de direcciones.",
  'Open "Permissions".': "Abre «Permisos».",
  'Set "{device}" to "Allow".': "Establece «{device}» en «Permitir».",
  "Come back and tap Retry.": "Vuelve aquí y toca «Reintentar».",
  // Android installed app
  'Open your phone\'s "Settings".': "Abre los «Ajustes» de tu teléfono.",
  'Open "Apps", then "SilverChat".': "Abre «Aplicaciones» y luego «SilverChat».",
  'Open "Permissions", then "{device}".': "Abre «Permisos» y luego «{device}».",
  'Choose "Allow", then come back and tap Retry.':
    "Elige «Permitir», vuelve aquí y toca «Reintentar».",
  // iOS Safari
  'Tap the "aA" icon in the address bar.': "Toca el icono «aA» en la barra de direcciones.",
  'Open "Website Settings".': "Abre «Ajustes del sitio web».",
  // iOS installed app
  'Open the "Settings" app.': "Abre la app «Ajustes».",
  'Find "SilverChat" or "Safari".': "Busca «SilverChat» o «Safari».",
  'Allow "{device}" access.': "Permite el acceso a «{device}».",
  // Desktop
  "Select the lock icon next to the address.": "Selecciona el candado junto a la dirección.",
  'Open "Site settings".': "Abre «Ajustes del sitio».",
  "Reload if the change does not apply, then tap Retry.":
    "Recarga la página si el cambio no se aplica y toca «Reintentar».",
  // Generic browser
  "Open your browser's site settings for SilverChat.":
    "Abre los ajustes del sitio de SilverChat en tu navegador.",
  'Allow "{device}" for this site.': "Permite «{device}» para este sitio.",
  // Device-specific causes
  "Make sure the device is available and connected.":
    "Asegúrate de que el dispositivo esté disponible y conectado.",
  "If it has a switch, turn it on.": "Si tiene un interruptor, enciéndelo.",
  "Then tap Retry.": "Luego toca «Reintentar».",
  "Close other apps that may be using it, such as another call or recording app.":
    "Cierra otras apps que puedan estar usándolo, como otra llamada o una app de grabación.",
  "This browser cannot use it for calls.": "Este navegador no puede usarlo para llamadas.",
  "Try Chrome, Edge or Safari on this device.": "Prueba Chrome, Edge o Safari en este dispositivo.",
  // Day grouping
  Today: "Hoy",
  Yesterday: "Ayer",
};
export function useCallText() {
  const { language } = useI18n();
  return (text: string, spanish?: string, params?: TranslationParams) =>
    localize(language, text, spanish ?? es[text] ?? text, params);
}

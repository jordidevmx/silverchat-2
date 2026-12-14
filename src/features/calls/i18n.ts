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
  "Camera access": "Acceso a la cámara",
  "No one can hear you": "No te escuchan",
  "They can't see you": "No te ven",
  "Fix it": "Arréglalo",
  "Microphone blocked": "Micrófono bloqueado",
  "Microphone silent": "Micrófono en silencio",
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
  // Diagnosis and one-tap repair
  "Checking permissions": "Comprobando permisos",
  "Looking for devices": "Buscando dispositivos",
  "Waiting for a device": "Esperando un dispositivo",
  "Activating the device": "Activando el dispositivo",
  "Connecting the call": "Conectando la llamada",
  "Testing the sound": "Probando el sonido",
  Done: "Listo",
  "Repair progress": "Progreso de la reparación",
  "Working…": "Trabajando…",
  "Microphone sound level": "Nivel de sonido del micrófono",
  "Say something to test the microphone.": "Di algo para probar el micrófono.",
  "The microphone is open, but no sound is arriving.":
    "El micrófono está abierto, pero no llega sonido.",
  "If it has a mute button, tap it. Then try again.":
    "Si tiene un botón de silencio, tócalo. Luego reintenta.",
  "See details": "Ver detalles",
  Permission: "Permiso",
  Unknown: "Desconocido",
  "Inputs found": "Entradas encontradas",
  Error: "Error",
  None: "Ninguno",
  Browser: "Navegador",
  System: "Sistema",
  "Checking the device…": "Comprobando el dispositivo…",
  "Check the device": "Comprueba el dispositivo",
  "Checking what is available on this device.":
    "Comprobando qué hay disponible en este dispositivo.",
  "No sound is arriving from your microphone": "No llega sonido de tu micrófono",
  "The microphone is open, but no sound is arriving. Tap its mute button or raise the input volume, then try again.":
    "El micrófono está abierto, pero no llega sonido. Toca su botón de silencio o sube el volumen de entrada y vuelve a intentarlo.",
  "The device is connected. We could not test the sound on this browser.":
    "El dispositivo está conectado. No pudimos probar el sonido en este navegador.",
  "Continue anyway": "Continuar igualmente",
  "This page cannot use the microphone": "Esta página no puede usar el micrófono",
  "This page cannot use the camera": "Esta página no puede usar la cámara",
  "Your system is blocking the microphone": "Tu sistema está bloqueando el micrófono",
  "Your system is blocking the camera": "Tu sistema está bloqueando la cámara",
  "No microphone available": "No hay ningún micrófono disponible",
  "No camera available": "No hay ninguna cámara disponible",
  "The default microphone is not available": "El micrófono predeterminado no está disponible",
  "The default camera is not available": "La cámara predeterminada no está disponible",
  "The microphone settings are not supported": "Los ajustes del micrófono no son compatibles",
  "The camera settings are not supported": "Los ajustes de la cámara no son compatibles",
  "I changed it, check again": "Ya lo cambié, comprobar",
  "Find microphone": "Buscar micrófono",
  "Find camera": "Buscar cámara",
  "Open this page with https:// so the browser can ask for the microphone.":
    "Abre esta página con https:// para que el navegador pueda pedir el micrófono.",
  "This browser does not let the page use the microphone.":
    "Este navegador no deja que la página use el micrófono.",
  "This browser does not let the page use the camera.":
    "Este navegador no deja que la página use la cámara.",
  "The browser or the system is blocking it.": "Lo está bloqueando el navegador o el sistema.",
  "The site permission is set to Block.": "El permiso del sitio está en «Bloquear».",
  "The browser permission is fine; the system is blocking it.":
    "El permiso del navegador está bien; lo bloquea el sistema.",
  "The browser permission is fine, but the system is not giving the browser any microphone.":
    "El permiso del navegador está bien, pero el sistema no le da ningún micrófono al navegador.",
  "The browser permission is fine, but the system is not giving the browser any camera.":
    "El permiso del navegador está bien, pero el sistema no le da ninguna cámara al navegador.",
  "The browser sees no microphone. We asked it directly and no device answered.":
    "El navegador no ve ningún micrófono. Se lo pedimos directamente y ningún dispositivo respondió.",
  "The browser sees no camera. We asked it directly and no device answered.":
    "El navegador no ve ninguna cámara. Se lo pedimos directamente y ningún dispositivo respondió.",
  // Consent card (pre-permission) and ask state
  "Do you want people to hear you in the call?": "¿Quieres que te escuchen en la llamada?",
  "Do you want people to see you in the call?": "¿Quieres que te vean en la llamada?",
  "You can turn off your microphone anytime during the call.":
    "Puedes apagar el micrófono cuando quieras durante la llamada.",
  "You can turn off your camera anytime during the call.":
    "Puedes apagar la cámara cuando quieras durante la llamada.",
  "Use microphone": "Usar micrófono",
  "Use camera": "Usar cámara",
  "Use microphone and camera": "Usar micrófono y cámara",
  "Click Allow in the browser's permission box":
    "Haz clic en Permitir en el cuadro de permisos del navegador",
  "The browser is asking for permission. The box appears near the address bar.":
    "El navegador está pidiendo permiso. El cuadro aparece junto a la barra de direcciones.",
  "Asking the browser for permission": "Pidiendo permiso al navegador",
  // Diagnostics details
  "Error message": "Mensaje de error",
  "Copy diagnostics": "Copiar diagnóstico",
  Copied: "Copiado",
  "Could not copy": "No se pudo copiar",
  "The default device is not available; we will try the others.":
    "El dispositivo predeterminado no está disponible; probaremos los demás.",
  "Another app or driver is holding the device.":
    "Otra app o un controlador está usando el dispositivo.",
  "The requested settings are not supported by this device.":
    "Este dispositivo no admite los ajustes solicitados.",
  "The device opened, but the sound check heard nothing.":
    "El dispositivo se abrió, pero la prueba de sonido no oyó nada.",
  "The device is ready.": "El dispositivo está listo.",
  "We have not identified the cause yet.": "Todavía no hemos identificado la causa.",
  "Open the Start menu.": "Abre el menú Inicio.",
  'Open "Settings".': "Abre «Configuración».",
  'Open "Privacy → Microphone".': "Abre «Privacidad → Micrófono».",
  'Open "Privacy → Camera".': "Abre «Privacidad → Cámara».",
  'Turn on "Allow apps to access your microphone" and "Allow desktop apps to access your microphone".':
    "Activa «Permitir que las aplicaciones accedan al micrófono» y «Permitir que las aplicaciones de escritorio accedan al micrófono».",
  'Turn on "Allow apps to access your camera" and "Allow desktop apps to access your camera".':
    "Activa «Permitir que las aplicaciones accedan a la cámara» y «Permitir que las aplicaciones de escritorio accedan a la cámara».",
  "Restart your browser.": "Reinicia el navegador.",
  "Open the Apple menu.": "Abre el menú Apple.",
  'Open "System Settings".': "Abre «Ajustes del Sistema».",
  'Open "Privacy & Security → Microphone".': "Abre «Privacidad y seguridad → Micrófono».",
  'Open "Privacy & Security → Camera".': "Abre «Privacidad y seguridad → Cámara».",
  "Turn on your browser.": "Activa tu navegador.",
  "Open your system settings.": "Abre los ajustes del sistema.",
  'Open "Privacy" or "Sound".': "Abre «Privacidad» o «Sonido».",
  "Allow your browser to use the microphone.": "Permite que tu navegador use el micrófono.",
  "Allow your browser to use the camera.": "Permite que tu navegador use la cámara.",
  'Open "Apps", then your browser.': "Abre «Aplicaciones» y luego tu navegador.",
  'Open "Permissions", then "Microphone".': "Abre «Permisos» y luego «Micrófono».",
  'Open "Permissions", then "Camera".': "Abre «Permisos» y luego «Cámara».",
  'Find your browser or "SilverChat".': "Busca tu navegador o «SilverChat».",
  "Allow microphone access.": "Permite el acceso al micrófono.",
  "Allow camera access.": "Permite el acceso a la cámara.",
  "Open your system privacy settings.": "Abre los ajustes de privacidad del sistema.",
  "If your microphone has a mute button, tap it to turn it on.":
    "Si tu micrófono tiene un botón de silencio, tócalo para activarlo.",
  "Unplug the microphone and plug it back in. If it uses a hub, connect it directly to the PC.":
    "Desenchufa el micrófono y vuelve a enchufarlo. Si usa un hub, conéctalo directamente al PC.",
  "Open the Start menu → Settings → System → Sound → Input and choose your microphone.":
    "Abre Inicio → Configuración → Sistema → Sonido → Entrada y elige tu micrófono.",
  "If it still does not appear, restart the computer.":
    "Si sigue sin aparecer, reinicia el equipo.",
  "Unplug the microphone and plug it back in.": "Desenchufa el micrófono y vuelve a enchufarlo.",
  "Open System Settings → Sound → Input and choose your microphone.":
    "Abre Ajustes del Sistema → Sonido → Entrada y elige tu micrófono.",
  "Unplug and reconnect it if it is external.": "Desenchúfalo y vuelve a conectarlo si es externo.",
  "Open your phone's settings and check the microphone permission.":
    "Abre los ajustes de tu teléfono y revisa el permiso del micrófono.",
  "Open your system sound settings and choose your microphone.":
    "Abre los ajustes de sonido del sistema y elige tu micrófono.",
  "Check that the camera is connected and is not covered or used by another app.":
    "Comprueba que la cámara esté conectada y que no esté tapada ni la use otra app.",
  "Open the Start menu → Settings → Privacy → Camera and allow your browser.":
    "Abre Inicio → Configuración → Privacidad → Cámara y permite tu navegador.",
  "Open System Settings → Privacy & Security → Camera and allow your browser.":
    "Abre Ajustes del Sistema → Privacidad y seguridad → Cámara y permite tu navegador.",
  "Open your phone's settings and check the camera permission.":
    "Abre los ajustes de tu teléfono y revisa el permiso de la cámara.",
  "Open your system privacy settings and allow your browser to use the camera.":
    "Abre los ajustes de privacidad del sistema y permite que tu navegador use la cámara.",
  "Open this page with https:// so the browser can ask for the camera.":
    "Abre esta página con https:// para que el navegador pueda pedir la cámara.",
  'The default "{device}" is not available.': "El «{device}» predeterminado no está disponible.",
  "Make sure it is connected, then tap Retry.":
    "Asegúrate de que esté conectado y toca «Reintentar».",
  'If it still fails, choose another "{device}" in your system settings.':
    "Si sigue fallando, elige otro «{device}» en los ajustes del sistema.",
  "The browser asked for a setting this device does not support.":
    "El navegador pidió un ajuste que este dispositivo no admite.",
  "Tap Retry to use the default settings.":
    "Toca «Reintentar» para usar los ajustes predeterminados.",
  "Open this page with https:// instead of http://.":
    "Abre esta página con https:// en vez de http://.",
  "If you are testing on your own computer, http://localhost is allowed.":
    "Si estás probando en tu propio equipo, se permite http://localhost.",
  "Raise the input volume in your system sound settings.":
    "Sube el volumen de entrada en los ajustes de sonido del sistema.",
  "Speak again and tap Retry.": "Habla otra vez y toca «Reintentar».",
  // Day grouping
  Today: "Hoy",
  Yesterday: "Ayer",
};
export function useCallText() {
  const { language } = useI18n();
  return (text: string, spanish?: string, params?: TranslationParams) =>
    localize(language, text, spanish ?? es[text] ?? text, params);
}

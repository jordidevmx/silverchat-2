// Captures real SilverChat UI against a mocked backend (no remote data).
// Usage: node silverchat-video/scripts/capture.mjs [--base-url http://127.0.0.1:5173] [--only chats,conversation]
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "../../tests/lib/browser.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");
const baseUrl = process.env.UI_BASE_URL ?? "http://127.0.0.1:5173";
const args = process.argv.slice(2);
const onlyArg = args.find((a) => a.startsWith("--only=")) ?? args[args.indexOf("--only") + 1];
const only = args.includes("--only") && onlyArg ? new Set(onlyArg.split(",")) : null;

const uid = (n) => `${String(n).padStart(8, "0")}-5555-4555-8555-555555555555`;
const me = uid(1);
const mama = uid(2);
const papa = uid(3);
const sofia = uid(4);
const abuela = uid(5);
const mateo = uid(6);
const diego = uid(7);
const valeria = uid(8);
const carmen = uid(9);
const andres = uid(10);

const now = () => new Date().toISOString();
const minsAgo = (n) => new Date(Date.now() - n * 60000).toISOString();
const hoursAgo = (n) => new Date(Date.now() - n * 3600000).toISOString();
const todayAt = (hours, minutes = 0) => {
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
};
const yesterdayAt = (hours) => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(hours, 0, 0, 0);
  return d.toISOString();
};

const user = {
  id: me,
  email: "lucia@example.test",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: {},
  app_metadata: {},
  factors: [],
};
const jwt = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(
  JSON.stringify({ sub: me, aal: "aal2", exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url")}.signature`;

const profile = (id, username, displayName, lastSeenAt = null) => ({
  id,
  username,
  display_name: displayName,
  avatar_url: null,
  last_seen_at: lastSeenAt,
  scheduled_deletion_at: null,
});
const profiles = [
  profile(me, "lucia", "Lucía", now()),
  profile(mama, "mama", "Mamá", minsAgo(12)),
  profile(papa, "papa", "Papá", minsAgo(40)),
  profile(sofia, "sofia", "Sofía", minsAgo(3)),
  profile(abuela, "abuela", "Abuela", minsAgo(70)),
  profile(mateo, "mateo", "Mateo", minsAgo(180)),
  profile(diego, "diego", "Diego", hoursAgo(5)),
  profile(valeria, "valeria", "Valeria", hoursAgo(8)),
  profile(carmen, "carmen", "Carmen", hoursAgo(26)),
  profile(andres, "andres", "Andrés", hoursAgo(30)),
];

// ---- Chats, messages, uploads, reactions, receipts ----
const famId = uid(100);
const sofiaChatId = uid(101);
const abuelaChatId = uid(102);
const mateoChatId = uid(103);
const diegoChatId = uid(104);
const generalChatId = uid(105);
const avisosChatId = uid(106);
const planesChatId = uid(107);
const cid = uid(200);

const audioUploadId = uid(400);
const audioMsgId = uid(1304);

const familyMessages = [
  {
    id: uid(1301),
    chat_id: famId,
    sender_id: mama,
    type: "text",
    content: "¿Comemos todos el domingo en casa? 🥘",
    created_at: minsAgo(40),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
  {
    id: uid(1302),
    chat_id: famId,
    sender_id: me,
    type: "text",
    content: "¡Me apunto! Llevo el postre 🍰",
    created_at: minsAgo(34),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
  {
    id: uid(1303),
    chat_id: famId,
    sender_id: sofia,
    type: "text",
    content: "Yo llevo las fotos de las vacaciones 📸",
    created_at: minsAgo(26),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
  {
    id: audioMsgId,
    chat_id: famId,
    sender_id: papa,
    type: "audio",
    content: null,
    created_at: minsAgo(18),
    deleted_for_everyone: false,
    file_upload_id: audioUploadId,
    media_thumbnail_upload_id: null,
    media_peaks: [
      18, 34, 52, 71, 58, 40, 26, 44, 68, 86, 74, 55, 38, 29, 48, 70, 92, 78, 60, 42, 30, 46, 64,
      80, 68, 50, 33, 25, 42, 62, 76, 64, 47, 31, 24, 38, 55, 68, 52, 30,
    ],
    reply_to_message_id: null,
    mentions: null,
  },
  {
    id: uid(1305),
    chat_id: famId,
    sender_id: abuela,
    type: "text",
    content: "Cuenta conmigo ❤️",
    created_at: minsAgo(9),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
];

const sofiaMessages = [
  {
    id: uid(1401),
    chat_id: sofiaChatId,
    sender_id: sofia,
    type: "text",
    content: "¿Viste las fotos de la playa? 🌊",
    created_at: minsAgo(65),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
  {
    id: uid(1402),
    chat_id: sofiaChatId,
    sender_id: me,
    type: "text",
    content: "¡Son preciosas!",
    created_at: minsAgo(50),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
];
const abuelaMessages = [
  {
    id: uid(1501),
    chat_id: abuelaChatId,
    sender_id: abuela,
    type: "text",
    content: "Te dejé la receta en la cocina 👩‍🍳",
    created_at: hoursAgo(2),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
];
const mateoMessages = [
  {
    id: uid(1601),
    chat_id: mateoChatId,
    sender_id: me,
    type: "text",
    content: "Mañana jugamos al pádel 🎾",
    created_at: hoursAgo(4),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
];
const diegoMessages = [
  {
    id: uid(1701),
    chat_id: diegoChatId,
    sender_id: diego,
    type: "text",
    content: "¡Nos vemos el viernes!",
    created_at: hoursAgo(6),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
];
const generalMessages = [
  {
    id: uid(1801),
    chat_id: generalChatId,
    sender_id: carmen,
    type: "text",
    content: "¿Alguien sabe si abren el polideportivo esta tarde?",
    created_at: minsAgo(30),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
  {
    id: uid(1802),
    chat_id: generalChatId,
    sender_id: andres,
    type: "text",
    content: "Sí, hasta las 21:00. ¡Nos vemos allí!",
    created_at: minsAgo(22),
    deleted_for_everyone: false,
    file_upload_id: null,
    media_thumbnail_upload_id: null,
    media_peaks: null,
    reply_to_message_id: null,
    mentions: null,
  },
];
const avisosMessages = [];
const planesMessages = [];

const messagesByChat = new Map([
  [famId, familyMessages],
  [sofiaChatId, sofiaMessages],
  [abuelaChatId, abuelaMessages],
  [mateoChatId, mateoMessages],
  [diegoChatId, diegoMessages],
  [generalChatId, generalMessages],
  [avisosChatId, avisosMessages],
  [planesChatId, planesMessages],
]);

const uploads = [
  {
    id: audioUploadId,
    user_id: papa,
    bucket: "chat-media",
    path: `fam/nota-de-voz.ogg`,
    mime_type: "audio/ogg",
    original_filename: "nota-de-voz.ogg",
    size_bytes: 42100,
    created_at: minsAgo(18),
    status: "uploaded",
    duration_seconds: 18,
  },
];

const reactionRows = [
  { message_id: uid(1303), user_id: me, emoji: "❤️", created_at: minsAgo(20) },
  { message_id: uid(1303), user_id: mama, emoji: "❤️", created_at: minsAgo(19) },
];

const receiptRows = [
  { message_id: uid(1302), user_id: mama, delivered_at: minsAgo(33), read_at: minsAgo(32) },
  { message_id: uid(1302), user_id: papa, delivered_at: minsAgo(33), read_at: minsAgo(30) },
  { message_id: uid(1305), user_id: me, delivered_at: minsAgo(8), read_at: minsAgo(7) },
];

const unreadByChat = new Map([
  [famId, 3],
  [sofiaChatId, 2],
  [mateoChatId, 1],
]);

const makeChat = (id, type, name, extra = {}) => ({
  id,
  type,
  status: "active",
  name,
  description: null,
  avatar_url: null,
  direct_pair_key: null,
  community_id: null,
  created_by: me,
  created_at: "2026-01-10T10:00:00.000Z",
  updated_at: now(),
  only_admins_can_send: false,
  only_admins_can_add_members: false,
  only_admins_can_share_link: false,
  only_admins_can_edit_info: false,
  require_admin_approval: false,
  write_policy: "all",
  last_message_at: null,
  last_message_id: null,
  last_message_preview: null,
  last_message: null,
  ...extra,
});

const withLast = (chat, list) => {
  const last = list.at(-1);
  return {
    ...chat,
    last_message_at: last?.created_at ?? null,
    last_message_id: last?.id ?? null,
    last_message_preview: last?.content ?? (last?.type === "audio" ? "🎙️ Audio" : null),
    last_message: last
      ? {
          id: last.id,
          sender_id: last.sender_id,
          type: last.type,
          deleted_for_everyone: false,
        }
      : null,
  };
};

const chats = [
  withLast(
    makeChat(famId, "group", "Familia", {
      description: "Los domingos, todos a la mesa 🥘",
      created_at: "2025-11-02T10:00:00.000Z",
    }),
    familyMessages,
  ),
  withLast(
    makeChat(sofiaChatId, "direct", null, { direct_pair_key: `${me}::${sofia}` }),
    sofiaMessages,
  ),
  withLast(
    makeChat(abuelaChatId, "direct", null, { direct_pair_key: `${me}::${abuela}` }),
    abuelaMessages,
  ),
  withLast(
    makeChat(mateoChatId, "direct", null, { direct_pair_key: `${me}::${mateo}` }),
    mateoMessages,
  ),
  withLast(
    makeChat(diegoChatId, "direct", null, { direct_pair_key: `${me}::${diego}` }),
    diegoMessages,
  ),
  withLast(
    makeChat(generalChatId, "community_chat", "General", {
      community_id: cid,
      description: "Charlas generales del barrio",
    }),
    generalMessages,
  ),
  withLast(
    makeChat(avisosChatId, "community_chat", "Avisos", {
      community_id: cid,
      description: "Avisos importantes",
    }),
    avisosMessages,
  ),
  withLast(
    makeChat(planesChatId, "community_chat", "Planes del finde", {
      community_id: cid,
      description: "Quedadas y planes",
    }),
    planesMessages,
  ),
];
const chatById = new Map(chats.map((c) => [c.id, c]));

const membership = (chatId, userId, role = "member", extra = {}) => ({
  chat_id: chatId,
  user_id: userId,
  role,
  joined_at: "2025-11-02T10:00:00.000Z",
  last_read_at: now(),
  muted_until: null,
  pinned_at: null,
  favorited_at: null,
  archived_at: null,
  manually_unread: false,
  ...extra,
});
const membersByChat = new Map([
  [
    famId,
    [
      membership(famId, me, "admin", { pinned_at: hoursAgo(1) }),
      membership(famId, mama, "admin"),
      membership(famId, papa),
      membership(famId, sofia),
      membership(famId, abuela),
    ],
  ],
  [sofiaChatId, [membership(sofiaChatId, me, "member", { favorited_at: hoursAgo(2) }), membership(sofiaChatId, sofia)]],
  [abuelaChatId, [membership(abuelaChatId, me), membership(abuelaChatId, abuela)]],
  [mateoChatId, [membership(mateoChatId, me), membership(mateoChatId, mateo)]],
  [diegoChatId, [membership(diegoChatId, me), membership(diegoChatId, diego)]],
  [generalChatId, [membership(generalChatId, me), membership(generalChatId, carmen), membership(generalChatId, andres)]],
  [avisosChatId, [membership(avisosChatId, me), membership(avisosChatId, carmen)]],
  [planesChatId, [membership(planesChatId, me), membership(planesChatId, andres)]],
]);
const membershipByKey = new Map();
for (const rows of membersByChat.values())
  for (const row of rows) membershipByKey.set(`${row.chat_id}:${row.user_id}`, row);

const community = {
  id: cid,
  name: "Vecinos del barrio",
  description: "Avisos, planes y ayuda entre vecinos.",
  avatar_url: null,
  owner_id: me,
  member_count: 128,
  created_at: "2025-09-01T10:00:00.000Z",
  updated_at: now(),
};
const communityMembers = [
  { community_id: cid, user_id: me, role: "admin", joined_at: "2025-09-01" },
  { community_id: cid, user_id: carmen, role: "member", joined_at: "2025-09-02" },
  { community_id: cid, user_id: andres, role: "member", joined_at: "2025-09-03" },
];

// ---- Channels, posts, stories ----
const noticiasId = uid(300);
const cocinaId = uid(301);
const agendaId = uid(302);
const channel = (id, ownerId, name, slug, description, followers, verified, preview, at) => ({
  id,
  owner_id: ownerId,
  name,
  slug,
  description,
  follower_count: followers,
  is_verified: verified,
  avatar_url: null,
  created_at: "2026-01-05T10:00:00.000Z",
  updated_at: now(),
  last_message_at: at,
  last_message_preview: preview,
});
const channels = [
  channel(
    noticiasId,
    carmen,
    "Noticias del barrio",
    "noticias-del-barrio",
    "Toda la actualidad de tu barrio, contada por sus vecinos.",
    1284,
    true,
    "🌳 Este sábado plantamos árboles en la plaza.",
    minsAgo(20),
  ),
  channel(
    cocinaId,
    mama,
    "Cocina de la abuela",
    "cocina-de-la-abuela",
    "Recetas de siempre, paso a paso.",
    642,
    false,
    "🥘 Lentejas de la abuela, listas en 40 minutos.",
    hoursAgo(2),
  ),
  channel(
    agendaId,
    andres,
    "Agenda cultural",
    "agenda-cultural",
    "Planes, conciertos y talleres cerca de ti.",
    318,
    false,
    "🎶 Concierto acústico este viernes en el parque.",
    hoursAgo(7),
  ),
];
const channelById = new Map(channels.map((c) => [c.id, c]));
const follows = [
  { channel_id: noticiasId, user_id: me, followed_at: "2026-02-01T10:00:00.000Z", last_read_at: hoursAgo(1), muted_until: null },
  { channel_id: cocinaId, user_id: me, followed_at: "2026-02-01T10:00:00.000Z", last_read_at: hoursAgo(1), muted_until: null },
  { channel_id: agendaId, user_id: me, followed_at: "2026-02-01T10:00:00.000Z", last_read_at: hoursAgo(8), muted_until: null },
];

const post = (n, channelId, senderId, content, at) => ({
  id: uid(2000 + n),
  channel_id: channelId,
  chat_id: null,
  sender_id: senderId,
  type: "text",
  content,
  created_at: at,
  deleted_at: null,
  deleted_for_everyone: false,
  edited_at: null,
  is_pinned_in_chat: false,
  reply_to_message_id: null,
  reply_to_story_id: null,
  file_upload_id: null,
  media_thumbnail_upload_id: null,
  mentions: null,
  media_peaks: null,
});
const channelPosts = [
  post(1, noticiasId, carmen, "🌳 Este sábado plantamos árboles en la plaza. ¡Únete a partir de las 10:00!", minsAgo(20)),
  post(2, noticiasId, carmen, "🚧 La calle Mayor estará cortada hasta el viernes por obras.", hoursAgo(3)),
  post(3, noticiasId, carmen, "📚 Nueva biblioteca de intercambio en el centro cívico.", hoursAgo(9)),
  post(4, noticiasId, carmen, "🎉 Fiesta del barrio el próximo 12 de junio. ¡Reserva tu plaza!", hoursAgo(26)),
  post(5, cocinaId, mama, "🥘 Lentejas de la abuela, listas en 40 minutos.", hoursAgo(2)),
  post(6, agendaId, andres, "🎶 Concierto acústico este viernes en el parque.", hoursAgo(7)),
];

const story = (n, ownerId, text, bg, at) => ({
  id: uid(3000 + n),
  user_id: ownerId,
  media_type: "text",
  text_content: text,
  background_color: bg,
  caption: null,
  file_upload_id: null,
  media_thumbnail_upload_id: null,
  created_at: at,
  expires_at: new Date(Date.now() + 86400000).toISOString(),
});
const stories = [
  story(1, me, "¡Buen finde! ☀️", "#1E90FF", minsAgo(90)),
  story(2, sofia, "Domingo en familia 🥘", "#7C3AED", minsAgo(55)),
  story(3, mama, "La mesa está lista 🍰", "#DB2777", minsAgo(48)),
  story(4, mateo, "Partido de pádel 🎾", "#059669", minsAgo(120)),
  story(5, abuela, "Buenos días, hijos ❤️", "#EA580C", minsAgo(180)),
  story(6, diego, "Atardecer en el parque 🌇", "#0891B2", hoursAgo(5)),
];

// ---- Calls ----
const callsLog = [
  {
    id: uid(601),
    chat_id: sofiaChatId,
    type: "voice",
    status: "ended",
    started_at: todayAt(9, 15),
    answered_at: todayAt(9, 15),
    ended_at: todayAt(9, 17),
    duration_seconds: 120,
    decline_reason: null,
    ended_reason: "hangup",
    initiator_id: me,
    chat: { id: sofiaChatId, type: "direct", status: "active", direct_pair_key: `${me}::${sofia}`, name: null, avatar_url: null },
  },
  {
    id: uid(602),
    chat_id: famId,
    type: "voice",
    status: "ended",
    started_at: todayAt(11, 5),
    answered_at: todayAt(11, 5),
    ended_at: todayAt(11, 23),
    duration_seconds: 1080,
    decline_reason: null,
    ended_reason: "hangup",
    initiator_id: me,
    chat: { id: famId, type: "group", status: "active", direct_pair_key: null, name: "Familia", avatar_url: null },
  },
  {
    id: uid(603),
    chat_id: mateoChatId,
    type: "video",
    status: "ended",
    started_at: todayAt(13, 40),
    answered_at: todayAt(13, 40),
    ended_at: todayAt(13, 41),
    duration_seconds: 42,
    decline_reason: null,
    ended_reason: "hangup",
    initiator_id: mateo,
    chat: { id: mateoChatId, type: "direct", status: "active", direct_pair_key: `${me}::${mateo}`, name: null, avatar_url: null },
  },
  {
    id: uid(604),
    chat_id: diegoChatId,
    type: "voice",
    status: "missed",
    started_at: todayAt(15, 10),
    answered_at: null,
    ended_at: todayAt(15, 11),
    duration_seconds: null,
    decline_reason: null,
    ended_reason: "timeout",
    initiator_id: diego,
    chat: { id: diegoChatId, type: "direct", status: "active", direct_pair_key: `${me}::${diego}`, name: null, avatar_url: null },
  },
  {
    id: uid(605),
    chat_id: abuelaChatId,
    type: "video",
    status: "ended",
    started_at: yesterdayAt(17),
    answered_at: yesterdayAt(17),
    ended_at: yesterdayAt(17),
    duration_seconds: 300,
    decline_reason: null,
    ended_reason: "hangup",
    initiator_id: me,
    chat: { id: abuelaChatId, type: "direct", status: "active", direct_pair_key: `${me}::${abuela}`, name: null, avatar_url: null },
  },
];
const callParticipants = [
  { call_id: uid(602), user_id: me, state: "joined", joined_at: todayAt(11, 5) },
  { call_id: uid(602), user_id: mama, state: "joined", joined_at: todayAt(11, 5) },
  { call_id: uid(602), user_id: sofia, state: "left", joined_at: todayAt(11, 6) },
  { call_id: uid(602), user_id: abuela, state: "joined", joined_at: todayAt(11, 7) },
];

// ---- HTTP mock ----
const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const svg = (fill, label = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" fill="${fill}"/><text x="120" y="130" font-family="sans-serif" font-size="24" fill="#ffffff" text-anchor="middle">${label}</text></svg>`;

function makeWav(seconds = 18) {
  // 18 s of quiet tone so the player reports 00:18 like the fixture duration.
  const sampleRate = 8000;
  const samples = Math.floor(sampleRate * seconds);
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const v = Math.round(Math.sin((i / sampleRate) * 2 * Math.PI * 220) * 1200);
    buffer.writeInt16LE(v, 44 + i * 2);
  }
  return buffer;
}
const wavBytes = makeWav();

function pickIds(url) {
  const id = url.searchParams.get("id");
  if (!id) return null;
  if (id.startsWith("eq.")) return new Set([id.slice(3)]);
  if (id.startsWith("in.(")) return new Set(id.slice(4, -1).split(",").map((v) => v.replace(/^"|"$/g, "")));
  return null;
}

async function setupContext(context) {
  await context.addInitScript(({ cid }) => {
    try {
      localStorage.setItem("silverchat_theme", "dark");
      localStorage.setItem("silverchat_accent", "blue");
      localStorage.setItem("silverchat_language", "es");
      localStorage.setItem(`silverchat_community_expanded_${cid}`, "true");
    } catch {
      /* Ignore about:blank */
    }
    try {
      const fakeStream = { getTracks: () => [{ stop() {} }] };
      const permissions = navigator.permissions;
      if (permissions?.query) {
        const query = permissions.query.bind(permissions);
        permissions.query = (descriptor) =>
          descriptor?.name === "microphone" || descriptor?.name === "camera"
            ? Promise.resolve({ state: "granted" })
            : query(descriptor);
      }
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getUserMedia: async () => fakeStream },
      });
    } catch {
      /* Ignore */
    }
  }, { cid });

  await context.route("**/api/auth/**", (route) =>
    json(route, {
      accessToken: jwt,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user,
      aal: "aal2",
      mfaRequired: false,
      factorId: null,
    }),
  );
  await context.route("**/functions/v1/sign-channel-media", (route) =>
    json(route, { signedUrl: `${baseUrl}/favicon.ico`, expiresIn: 900 }),
  );

  await context.route("https://supabase.test/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const s = url.searchParams;
    const method = req.method();
    const wantsObject = req.headers().accept?.includes("object");
    const result = (data) => {
      const list = Array.isArray(data) ? data : data == null ? [] : [data];
      if (wantsObject) return json(route, list[0] ?? null);
      return json(route, list);
    };
    let body = {};
    try {
      body = ["POST", "PATCH", "DELETE"].includes(method) ? (req.postDataJSON() ?? {}) : {};
    } catch {
      body = {};
    }

    if (p.endsWith("/user")) return json(route, user);
    if (p.endsWith("/profiles")) {
      const ids = pickIds(url);
      const rows = ids ? profiles.filter((x) => ids.has(x.id)) : profiles;
      return result(rows);
    }
    if (p.endsWith("/user_settings")) {
      return json(route, {
        user_id: me,
        theme: "dark",
        accent: "blue",
        language: "es",
        read_receipts_enabled: true,
        notifications_enabled: true,
        notification_sound_enabled: false,
        notification_previews_enabled: true,
      });
    }
    if (p.endsWith("/profiles_visible")) {
      const ids = pickIds(url);
      return result(ids ? profiles.filter((x) => ids.has(x.id)) : profiles);
    }
    if (p.endsWith("/user_blocks") || p.endsWith("/profiles_blocked")) return result([]);
    if (p.endsWith("/app_config")) return result([]);

    if (p.includes("/storage/v1/object/sign/")) {
      const key = decodeURIComponent(p.split("/object/sign/")[1]);
      if (method === "POST") return json(route, { signedURL: `/object/sign/${key}?token=fake` });
      if (key.includes("nota-de-voz")) {
        return route.fulfill({ status: 200, contentType: "audio/wav", body: wavBytes });
      }
      return route.fulfill({ status: 200, contentType: "image/svg+xml", body: svg("#1E90FF") });
    }
    if (p.includes("/storage/v1/object/") && method === "POST")
      return json(route, { Key: decodeURIComponent(p.split("/object/")[1]) });

    if (p.endsWith("/communities")) {
      const ids = pickIds(url);
      return result(ids ? [community].filter((x) => ids.has(x.id)) : [community]);
    }
    if (p.endsWith("/community_members")) {
      const rows = communityMembers
        .filter((m) => !s.get("user_id") || s.get("user_id").includes(m.user_id))
        .filter((m) => !s.get("community_id") || s.get("community_id").includes(m.community_id))
        .map((m) => (s.get("select")?.includes("community:") ? { ...m, community } : m));
      return result(rows);
    }

    if (p.endsWith("/chats")) {
      const ids = pickIds(url);
      let rows = ids ? chats.filter((x) => ids.has(x.id)) : chats;
      if (s.get("type") === "eq.direct") rows = rows.filter((c) => c.type === "direct");
      if (s.get("status") === "eq.active") rows = rows.filter((c) => c.status === "active");
      if (s.get("community_id")) {
        const wanted = s.get("community_id").replace("eq.", "");
        rows = rows.filter((c) => c.community_id === wanted);
      }
      return result(rows);
    }
    if (p.endsWith("/chat_members")) {
      if (method === "PATCH") {
        const chatId = s.get("chat_id")?.replace("eq.", "");
        const userId = s.get("user_id")?.replace("eq.", "") ?? me;
        const row = membershipByKey.get(`${chatId}:${userId}`);
        if (row) Object.assign(row, body);
        return result(row ? [row] : []);
      }
      if (method === "DELETE") return result([]);
      const select = s.get("select") ?? "";
      if (select.includes("chat:chats")) {
        const communityFilter = s.get("chat.community_id");
        const typeFilter = s.get("chat.type");
        const listChats = communityFilter
          ? chats
          : chats.filter((c) => c.id !== avisosChatId && c.id !== planesChatId);
        let rows = listChats.map((c) => {
          const m = membershipByKey.get(`${c.id}:${me}`) ?? membership(c.id, me);
          return { ...m, chat: c };
        });
        if (communityFilter) {
          const wanted = communityFilter.replace("eq.", "");
          rows = rows.filter((r) => r.chat.community_id === wanted);
        }
        if (typeFilter) rows = rows.filter((r) => r.chat.type === typeFilter.replace("eq.", ""));
        return result(rows);
      }
      const chatParam = s.get("chat_id");
      if (chatParam?.startsWith("eq.")) {
        const id = chatParam.slice(3);
        return result(membersByChat.get(id) ?? []);
      }
      if (chatParam?.startsWith("in.(")) {
        const ids = chatParam.slice(4, -1).split(",");
        return result(ids.flatMap((id) => membersByChat.get(id) ?? []));
      }
      if (select === "chat_id") {
        return result(
          [...membersByChat.values()]
            .flat()
            .filter((m) => m.user_id === me)
            .map((m) => ({ chat_id: m.chat_id })),
        );
      }
      return result([...membersByChat.values()].flat().filter((m) => m.user_id === me));
    }
    if (p.endsWith("/chat_requests")) {
      const chatParam = s.get("chat_id");
      return result(chatParam ? [] : []);
    }
    if (p.endsWith("/message_receipts")) {
      if (select0(s)?.includes("message:messages")) return result([]);
      if (s.has("read_at")) {
        const rows = [...unreadByChat].flatMap(([chatId, count]) =>
          Array.from({ length: count }, (_, i) => ({
            message_id: `${chatId}-${i}`,
            messages: { chat_id: chatId },
          })),
        );
        const offset = Number(s.get("offset") ?? 0);
        const limit = Number(s.get("limit") ?? 500);
        return result(rows.slice(offset, offset + limit));
      }
      const messageParam = s.get("message_id");
      let rows = receiptRows;
      if (messageParam?.startsWith("in.(")) {
        const ids = messageParam.slice(4, -1).split(",");
        rows = rows.filter((r) => ids.includes(r.message_id));
      } else if (messageParam?.startsWith("eq.")) {
        rows = rows.filter((r) => r.message_id === messageParam.slice(3));
      }
      return result(rows);
    }
    if (p.endsWith("/message_reactions")) {
      const messageParam = s.get("message_id");
      let rows = reactionRows;
      if (messageParam?.startsWith("in.(")) {
        const ids = messageParam.slice(4, -1).split(",");
        rows = rows.filter((r) => ids.includes(r.message_id));
      } else if (messageParam?.startsWith("eq.")) {
        rows = rows.filter((r) => r.message_id === messageParam.slice(3));
      }
      return result(rows);
    }
    if (p.endsWith("/message_deletions")) return result([]);
    if (p.endsWith("/pinned_messages")) return result([]);
    if (p.endsWith("/file_uploads")) {
      const ids = pickIds(url);
      const rows = ids ? uploads.filter((u) => ids.has(u.id)) : uploads;
      return result(rows);
    }
    if (p.endsWith("/messages")) {
      if (method === "HEAD") return route.fulfill({ status: 200, headers: { "content-range": "0-0/1" }, body: "" });
      if (method === "POST") {
        const row = {
          id: uid(9000 + Math.floor(Math.random() * 500)),
          deleted_at: null,
          deleted_for_everyone: false,
          edited_at: null,
          is_pinned_in_chat: false,
          reply_to_message_id: null,
          file_upload_id: null,
          media_thumbnail_upload_id: null,
          media_peaks: null,
          created_at: now(),
          ...body,
        };
        return result([row]);
      }
      if (s.has("is_pinned_in_chat")) return result([]);
      const chatParam = s.get("chat_id");
      if (chatParam?.startsWith("eq.")) return result(messagesByChat.get(chatParam.slice(3)) ?? []);
      const channelParam = s.get("channel_id");
      if (channelParam?.startsWith("eq.")) {
        return result(channelPosts.filter((m) => m.channel_id === channelParam.slice(3)));
      }
      return result([]);
    }

    if (p.endsWith("/calls")) {
      const ids = pickIds(url);
      return result(ids ? callsLog.filter((c) => ids.has(c.id)) : callsLog);
    }
    if (p.endsWith("/call_participants")) {
      const callParam = s.get("call_id");
      let rows = callParticipants;
      if (callParam?.startsWith("in.(")) {
        const ids = callParam.slice(4, -1).split(",");
        rows = rows.filter((r) => ids.includes(r.call_id));
      }
      return result(rows);
    }

    if (p.endsWith("/channel_followers")) {
      if (method === "PATCH") {
        for (const f of follows) {
          if ((!s.get("channel_id") || s.get("channel_id") === `eq.${f.channel_id}`) && f.user_id === me)
            Object.assign(f, body);
        }
        return result(follows);
      }
      let rows = follows;
      const channelParam = s.get("channel_id");
      if (channelParam?.startsWith("eq.")) rows = rows.filter((f) => f.channel_id === channelParam.slice(3));
      if (s.get("user_id")?.startsWith("eq.")) rows = rows.filter((f) => f.user_id === s.get("user_id").slice(3));
      if (s.get("select")?.includes("channel:")) {
        return result(rows.map((f) => ({ ...f, channel: channelById.get(f.channel_id) })));
      }
      return result(rows);
    }
    if (p.endsWith("/channel_follows") || p.endsWith("/channel_feed_events") || p.endsWith("/channel_invitations_received")) {
      return result([]);
    }
    if (p.endsWith("/channels") || p.endsWith("/channels_public")) {
      const ids = pickIds(url);
      let rows = ids ? channels.filter((c) => ids.has(c.id)) : channels;
      if (s.get("slug")) rows = rows.filter((c) => c.slug === s.get("slug").replace("eq.", ""));
      if (p.endsWith("/channels_public")) rows = rows.map(({ owner_id, ...rest }) => rest);
      return result(rows);
    }
    if (p.endsWith("/stories")) return result(stories);
    if (p.endsWith("/story_views")) return result([]);

    if (p.endsWith("/rpc/read_profiles_visible")) {
      const ids = body.p_ids ?? [];
      return result(profiles.filter((x) => ids.includes(x.id)));
    }
    if (p.endsWith("/rpc/read_channels_public")) {
      const ids = body.p_ids ?? [];
      const rows = (ids.length ? channels.filter((c) => ids.includes(c.id)) : channels).map(
        ({ owner_id, ...rest }) => rest,
      );
      return result(rows);
    }
    if (p.endsWith("/rpc/read_message_media_public")) return result([]);
    if (p.endsWith("/rpc/get_chat_messages")) {
      const source = messagesByChat.get(body.p_chat_id) ?? [];
      const data = [...source]
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
        .filter(
          (m) =>
            !body.p_before_at ||
            m.created_at < body.p_before_at ||
            (m.created_at === body.p_before_at && m.id < body.p_before_id),
        )
        .slice(0, 50);
      return json(route, data);
    }
    if (p.endsWith("/rpc/get_channel_messages")) {
      const data = channelPosts
        .filter((m) => m.channel_id === body.p_channel_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
        .slice(0, 50);
      return json(route, data);
    }
    if (p.endsWith("/rpc/get_channel_viewer_context")) {
      return json(route, { viewer_role: "follower", following: true });
    }
    if (p.endsWith("/rpc/answerable_incoming_calls")) return json(route, []);
    if (p.endsWith("/rpc/get_story_viewers")) return json(route, []);
    if (p.endsWith("/rpc/own_upload_is_referenced")) return json(route, false);
    if (p.endsWith("/rpc/mark_story_viewed")) return json(route, null);
    if (p.endsWith("/rpc/follow_channel") || p.endsWith("/rpc/unfollow_channel")) return json(route, null);
    if (p.endsWith("/rpc/set_message_reaction")) return json(route, null);
    if (p.endsWith("/rpc/update_group_info")) return json(route, null);
    if (p.endsWith("/rpc/")) return json(route, null);

    return result([]);
  });

  await context.routeWebSocket("**/realtime/v1/websocket**", (socket) =>
    socket.onMessage((raw) => {
      const decoded = JSON.parse(String(raw));
      const msg = Array.isArray(decoded)
        ? { join_ref: decoded[0], ref: decoded[1], topic: decoded[2], event: decoded[3], payload: decoded[4] }
        : decoded;
      if (msg.event === "phx_join") {
        const config = (msg.payload?.config?.postgres_changes ?? []).map((c, i) => ({ ...c, id: i + 1 }));
        socket.send(
          JSON.stringify({
            join_ref: msg.join_ref,
            ref: msg.ref,
            topic: msg.topic,
            event: "phx_reply",
            payload: { status: "ok", response: { postgres_changes: config } },
          }),
        );
      } else if (msg.event === "heartbeat") {
        socket.send(
          JSON.stringify({
            join_ref: msg.join_ref,
            ref: msg.ref,
            topic: msg.topic,
            event: "phx_reply",
            payload: { status: "ok", response: {} },
          }),
        );
      }
    }),
  );
}
function select0(s) {
  return s.get("select");
}

const browser = await launchBrowser({ args: ["--no-sandbox"] });
const errors = [];
const orientations = [
  { key: "vertical", dir: "vertical", viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { key: "horizontal", dir: "horizontal", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, isMobile: false, hasTouch: false },
];

const screens = [
  {
    name: "01-conversacion-familia",
    run: async (page) => {
      await page.goto(`${baseUrl}/chats/${famId}`, { waitUntil: "domcontentloaded" });
      await page.locator(".message-list").waitFor({ state: "visible", timeout: 25000 });
      await page.locator(`[data-message-id="${audioMsgId}"] .voice-player`).waitFor({ state: "visible", timeout: 20000 });
      await page.waitForTimeout(1200);
    },
    finalize: async (page) => {
      await page.evaluate(() => {
        const list = document.querySelector(".message-list");
        if (list) {
          list.style.scrollBehavior = "auto";
          list.scrollTop = 0;
        }
      });
      await page.waitForTimeout(200);
    },
  },
  {
    name: "02-lista-chats",
    run: async (page) => {
      await page.goto(`${baseUrl}/chats`, { waitUntil: "domcontentloaded" });
      await page.locator(`[data-chat-id="${famId}"]`).waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(1000);
    },
  },
  {
    name: "03-llamada",
    run: async (page) => {
      await page.goto(`${baseUrl}/calls`, { waitUntil: "domcontentloaded" });
      await page.locator(".calls-page").waitFor({ state: "visible", timeout: 25000 });
      await page.locator(".calls-day-group").first().waitFor({ state: "visible", timeout: 20000 });
      await page.waitForTimeout(900);
    },
  },
  {
    name: "04-historias",
    run: async (page, { orientation }) => {
      await page.goto(`${baseUrl}/novedades`, { waitUntil: "domcontentloaded" });
      await page.locator(".stories-row").waitFor({ state: "visible", timeout: 25000 });
      await page.locator(".stories-row").getByRole("button", { name: /Sofía/ }).first().waitFor({ state: "visible", timeout: 20000 });
      await page.waitForTimeout(900);
      const card = page.locator(".stories-row").getByRole("button", { name: /Sofía/ }).first();
      await card.click();
      await page.locator(".story-viewer-shell").waitFor({ state: "visible", timeout: 15000 });
      await page.waitForTimeout(1200);
    },
  },
  {
    name: "05-canal",
    run: async (page) => {
      await page.goto(`${baseUrl}/channels/${noticiasId}`, { waitUntil: "domcontentloaded" });
      await page.locator(".channel-view").waitFor({ state: "visible", timeout: 25000 });
      await page.locator(".message-list").waitFor({ state: "visible", timeout: 20000 });
      await page.waitForTimeout(1100);
    },
  },
  {
    name: "06-comunidad",
    run: async (page) => {
      await page.goto(`${baseUrl}/communities`, { waitUntil: "domcontentloaded" });
      await page.locator(".communities-page").waitFor({ state: "visible", timeout: 25000 });
      await page.locator(".community-card-name").first().waitFor({ state: "visible", timeout: 20000 });
      await page.waitForTimeout(1000);
    },
  },
  {
    name: "07-tarjeta-familia",
    run: async (page) => {
      await page.goto(`${baseUrl}/chats/${famId}/info`, { waitUntil: "domcontentloaded" });
      await page.locator(".chat-info-card").waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(1000);
    },
  },
];

try {
  for (const orientation of orientations) {
    const outDir = path.join(projectRoot, "assets", orientation.dir);
    await mkdir(outDir, { recursive: true });
    const context = await browser.newContext({
      viewport: orientation.viewport,
      deviceScaleFactor: orientation.deviceScaleFactor,
      isMobile: orientation.isMobile,
      hasTouch: orientation.hasTouch,
      colorScheme: "dark",
      reducedMotion: "reduce",
      locale: "es-ES",
    });
    await setupContext(context);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror", (e) => errors.push(`[${orientation.key}] ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`[${orientation.key}] console: ${msg.text()}`);
    });
    let currentScreen = "boot";
    for (const screen of screens) {
      if (only && !only.has(screen.name)) continue;
      currentScreen = screen.name;
      try {
        await screen.run(page, { orientation });
        await page.evaluate(() => document.fonts.ready);
        await page.addStyleTag({
          content: `*, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; caret-color: transparent !important; } ::-webkit-scrollbar { width: 0 !important; height: 0 !important; } * { scrollbar-width: none !important; }`,
        });
        if (screen.finalize) await screen.finalize(page);
        await page.waitForTimeout(250);
        const file = path.join(outDir, `${screen.name}.png`);
        await page.screenshot({ path: file, animations: "disabled" });
        console.log(`captured ${orientation.key}/${screen.name}.png`);
      } catch (error) {
        console.error(`FAILED ${orientation.key}/${screen.name}: ${error.message}`);
        errors.push(`[${orientation.key}/${screen.name}] ${error.message}`);
        try {
          await page.screenshot({ path: path.join(outDir, `_failed-${screen.name}.png`) });
        } catch {
          /* ignore */
        }
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
if (errors.length) {
  console.log("Page errors:");
  for (const e of [...new Set(errors)].slice(0, 40)) console.log(`  ${e}`);
}

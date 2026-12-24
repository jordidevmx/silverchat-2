// Seed data for the SilverChat UI captures. Everything is fictional demo
// content (emojis included); avatars and the family group photo are the
// supplied images or the hand-built pixel art.
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(here, "../..");
export const ASSETS_DIR = path.join(PROJECT_ROOT, "assets");

const uid = (n) => `${String(n).padStart(8, "0")}-5555-4555-8555-555555555555`;
export const FIXED_DEVICE_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_DEVICE_A = "22222222-2222-4222-8222-222222222222";
const OTHER_DEVICE_B = "33333333-3333-4333-8333-333333333333";
const OTHER_DEVICE_C = "44444444-4444-4444-8444-444444444444";

export const IDS = {
  // People
  me: uid(1),
  angii: uid(2),
  ada: uid(3),
  eduardo: uid(4),
  gibran: uid(5),
  yolanda: uid(6),
  corina: uid(7),
  exjefe: uid(8),
  maria: uid(9),
  luis: uid(10),
  rosa: uid(11),
  pablo: uid(12),
  nuria: uid(13),
  tomas: uid(14),
  eva: uid(15),
  alvaro: uid(16),
  hugo: uid(17),
  vera: uid(18),
  // Chats
  fam: uid(100),
  angiiChat: uid(101),
  adaChat: uid(102),
  corinaChat: uid(103),
  yolandaChat: uid(104),
  gibranChat: uid(105),
  exjefeChat: uid(106),
  eduardoChat: uid(107),
  penaChat: uid(108),
  cid: uid(110),
  avisosChat: uid(111),
  generalChat: uid(112),
  planesChat: uid(113),
  // Channels
  noticias: uid(300),
  cocina: uid(301),
  agenda: uid(302),
  lectura: uid(303),
  huerto: uid(304),
  mascotas: uid(305),
  tecno: uid(306),
  misterios: uid(307),
  // Uploads
  upFamiliaImg: uid(400),
  upVoice: uid(401),
  upVideo: uid(402),
  upVideoPoster: uid(403),
  upTxt: uid(404),
  upPdf: uid(405),
  upDocx: uid(406),
  upXlsx: uid(407),
  upStoryAngii: uid(410),
  upStoryAda: uid(411),
  upStoryCorina: uid(412),
  upStoryGibran: uid(413),
  // Calls
  callYolanda: uid(601),
  callAngii: uid(602),
  callGibran: uid(603),
  callPena: uid(604),
  callFamilia: uid(605),
  callEduardo: uid(606),
  callCorina: uid(607),
  callAda: uid(608),
  callFamiliaMissed: uid(609),
};

// Avatar filename -> asset file (relative to assets/).
export const AVATAR_FILES = {
  "jordi.jpg": "source/jordi.jpg",
  "angii.jpg": "source/angii.jpg",
  "ada.jpg": "source/ada.jpg",
  "eduardo.jpg": "source/eduardo.jpg",
  "gibran.jpg": "source/gibran.jpg",
  "yolanda.jpg": "source/yolanda.jpg",
  "familia.jpg": "source/familia.jpg",
  "avatar-corina.png": "art/avatar-corina.png",
  "avatar-ex-jefe.png": "art/avatar-ex-jefe.png",
  "nte-community-1.jpg": "source/nte-community-1.jpg",
  "nte-community-2.jpg": "source/nte-community-2.jpg",
  "nte-community-3.jpg": "source/nte-community-3.jpg",
  "nte-redhair.jpg": "source/nte-redhair.jpg",
  "nte-jordi.jpg": "source/nte-jordi.jpg",
  "zzz.jpg": "source/zzz.jpg",
  "aemath.png": "source/aemath.png",
  "dimelo.jpg": "source/dimelo.jpg",
  "sung-jinwoo.webp": "source/sung-jinwoo.webp",
  "ultra-instinct-goku.jpg": "source/ultra-instinct-goku.jpg",
  // Illustrated group / community / channel avatars (hand-built pixel art).
  "grupo-pena.svg": "art/whale.svg",
  "comunidad-plaza.svg": "art/whale-crowd.svg",
  "chat-avisos.svg": "art/whale.svg",
  "chat-general.svg": "art/prop-keyboard.svg",
  "chat-planes.svg": "art/prop-gamepad.svg",
  "canal-noticias.svg": "art/prop-celebration.svg",
  "canal-cocina.svg": "art/prop-book.svg",
  "canal-agenda.svg": "art/prop-phone.svg",
  "canal-lectura.svg": "art/star.svg",
  "canal-huerto.svg": "art/heart.svg",
  "canal-mascotas.svg": "art/cloud.svg",
  "canal-tecno.svg": "art/prop-keyboard.svg",
  "canal-misterios.svg": "art/prop-loupe.svg",
};

// Storage object path (chat-media / story-media / ...) -> asset file or "@wav".
export const MEDIA_FILES = {
  "familia/foto-familia.jpg": "source/familia.jpg",
  "familia/nota-voz.wav": "@wav",
  "familia/brindis-poster.svg": "art/whale-crowd.svg",
  "historias/angii.jpg": "source/angii.jpg",
  "historias/ada.jpg": "source/ada.jpg",
  "historias/corina.png": "art/avatar-corina.png",
  "historias/gibran.jpg": "source/gibran.jpg",
};

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".gif": "image/gif",
};

export function mimeForFile(file) {
  const ext = path.extname(file).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

export function makeWav(seconds = 14) {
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
    const v = Math.round(Math.sin((i / sampleRate) * 2 * Math.PI * 220) * 900);
    buffer.writeInt16LE(v, 44 + i * 2);
  }
  return buffer;
}

export const WAV_BYTES = makeWav(14);

const callEvent = (payload) => `call:v1:${JSON.stringify(payload)}`;

export function createDb() {
  const nowMs = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const minsAgo = (n) => iso(nowMs - n * 60000);
  const hoursAgo = (n) => iso(nowMs - n * 3600000);
  const daysAgo = (n) => iso(nowMs - n * 86400000);
  const todayAt = (hours, minutes = 0) => {
    const d = new Date(nowMs);
    d.setHours(hours, minutes, 0, 0);
    return d.toISOString();
  };
  const yesterdayAt = (hours, minutes = 0) => {
    const d = new Date(nowMs);
    d.setDate(d.getDate() - 1);
    d.setHours(hours, minutes, 0, 0);
    return d.toISOString();
  };

  // ---- Profiles ----
  const profile = (id, username, displayName, avatar, extra = {}) => ({
    id,
    username,
    display_name: displayName,
    first_name: extra.first_name ?? null,
    last_name: extra.last_name ?? null,
    avatar_url: avatar,
    bio: extra.bio ?? null,
    social_links: extra.social_links ?? {},
    last_seen_at: extra.last_seen_at ?? null,
    scheduled_deletion_at: null,
    username_changed_at: null,
    created_at: extra.created_at ?? "2025-08-01T10:00:00.000Z",
    updated_at: iso(nowMs),
  });

  const profiles = [
    profile(IDS.me, "jordi", "Jordi", "jordi.jpg", {
      bio: "Modo cooperativo activado 🎮",
      last_seen_at: iso(nowMs),
    }),
    profile(IDS.angii, "angii", "Angii", "angii.jpg", { last_seen_at: minsAgo(2) }),
    profile(IDS.ada, "ada", "Ada", "ada.jpg", { last_seen_at: minsAgo(9) }),
    profile(IDS.eduardo, "eduardo", "Eduardo", "eduardo.jpg", { last_seen_at: hoursAgo(1) }),
    profile(IDS.gibran, "gibran", "Gibran", "gibran.jpg", { last_seen_at: hoursAgo(3) }),
    profile(IDS.yolanda, "yolanda", "Yolanda", "yolanda.jpg", { last_seen_at: minsAgo(15) }),
    profile(IDS.corina, "corina", "Corina", "avatar-corina.png", { last_seen_at: minsAgo(30) }),
    profile(IDS.exjefe, "exjefe", "ex-jefe", "avatar-ex-jefe.png", {
      bio: "Sinergias y cafés de especialidad",
    }),
    profile(IDS.maria, "maria", "María", "nte-community-1.jpg", { last_seen_at: minsAgo(25) }),
    profile(IDS.luis, "luis", "Luis", "nte-community-2.jpg", { last_seen_at: minsAgo(40) }),
    profile(IDS.rosa, "rosa", "Rosa", "nte-community-3.jpg", { last_seen_at: hoursAgo(2) }),
    profile(IDS.pablo, "pablo", "Pablo", "nte-redhair.jpg", { last_seen_at: hoursAgo(1) }),
    profile(IDS.nuria, "nuria", "Nuria", "nte-jordi.jpg", { last_seen_at: minsAgo(50) }),
    profile(IDS.tomas, "tomas", "Tomás", "zzz.jpg", { last_seen_at: hoursAgo(4) }),
    profile(IDS.eva, "eva", "Eva", "aemath.png", { last_seen_at: hoursAgo(6) }),
    profile(IDS.alvaro, "alvaro", "Álvaro", "dimelo.jpg", { last_seen_at: hoursAgo(9) }),
    profile(IDS.hugo, "hugo", "Hugo", "sung-jinwoo.webp", { last_seen_at: daysAgo(1) }),
    profile(IDS.vera, "vera", "Vera", "ultra-instinct-goku.jpg", { last_seen_at: hoursAgo(12) }),
  ];
  const profileById = new Map(profiles.map((p) => [p.id, p]));

  // ---- User settings / config / devices ----
  const user_settings = [
    {
      user_id: IDS.me,
      theme: "light",
      accent: "blue",
      language: "es",
      language_explicit: true,
      read_receipts_enabled: true,
      notifications_enabled: true,
      notification_sound_enabled: true,
      notification_previews_enabled: true,
      presence_visible: true,
      profile_photo_visibility: "contacts",
      profile_photo_exclusions: [],
      story_visibility: "contacts",
      story_exclusions: [],
      chat_background: "default",
      chat_background_dim: 30,
      chat_background_path: null,
      updated_at: iso(nowMs),
    },
  ];

  const app_config = [
    {
      key: "upload.max_bytes",
      description: "Per-bucket soft indicator limits",
      value: {
        avatars: 5 * 1024 * 1024,
        "chat-backgrounds": 25 * 1024 * 1024,
        "chat-media": 200 * 1024 * 1024,
        "story-media": 40 * 1024 * 1024,
        "channel-media": 25 * 1024 * 1024,
      },
      updated_at: iso(nowMs),
    },
  ];

  const devices = [
    {
      id: uid(800),
      user_id: IDS.me,
      device_name: "Windows PC",
      device_type: "web",
      device_fingerprint: FIXED_DEVICE_ID,
      session_id: "session-current",
      last_active_at: iso(nowMs),
      created_at: daysAgo(20),
      revoked_at: null,
      user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      push_subscription: null,
    },
    {
      id: uid(801),
      user_id: IDS.me,
      device_name: "Móvil de Jordi",
      device_type: "mobile",
      device_fingerprint: OTHER_DEVICE_A,
      session_id: "session-mobile",
      last_active_at: minsAgo(18),
      created_at: daysAgo(12),
      revoked_at: null,
      user_agent: "Mozilla/5.0 (Android 15; Mobile)",
      push_subscription: null,
    },
    {
      id: uid(802),
      user_id: IDS.me,
      device_name: "Tablet del salón",
      device_type: "tablet",
      device_fingerprint: OTHER_DEVICE_B,
      session_id: "session-tablet",
      last_active_at: hoursAgo(26),
      created_at: daysAgo(40),
      revoked_at: null,
      user_agent: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)",
      push_subscription: null,
    },
    {
      id: uid(803),
      user_id: IDS.me,
      device_name: "Portátil antiguo",
      device_type: "desktop",
      device_fingerprint: OTHER_DEVICE_C,
      session_id: "session-old",
      last_active_at: daysAgo(10),
      created_at: daysAgo(200),
      revoked_at: daysAgo(10),
      user_agent: "Mozilla/5.0 (X11; Linux x86_64)",
      push_subscription: null,
    },
  ];

  const two_factor_backup_codes = Array.from({ length: 10 }, (_, i) => ({
    id: uid(900 + i),
    user_id: IDS.me,
    code_hash: (i + 1).toString(16).padStart(64, "a"),
    created_at: daysAgo(7),
    used_at: i >= 8 ? daysAgo(2) : null,
  }));

  // ---- File uploads ----
  const upload = ({
    id,
    uploader,
    bucket,
    objectPath,
    filename,
    mime,
    size,
    width = null,
    height = null,
    duration = null,
    createdAt,
  }) => ({
    id,
    uploader_id: uploader,
    bucket,
    path: objectPath,
    original_filename: filename,
    mime_type: mime,
    size_bytes: size,
    width,
    height,
    duration_seconds: duration,
    status: "completed",
    created_at: createdAt,
    completed_at: createdAt,
    hash_sha256: null,
  });

  const file_uploads = [
    upload({
      id: IDS.upFamiliaImg,
      uploader: IDS.ada,
      bucket: "chat-media",
      objectPath: "familia/foto-familia.jpg",
      filename: "foto-familia.jpg",
      mime: "image/jpeg",
      size: 2480000,
      width: 1600,
      height: 1200,
      createdAt: minsAgo(150),
    }),
    upload({
      id: IDS.upVoice,
      uploader: IDS.angii,
      bucket: "chat-media",
      objectPath: "familia/nota-voz.wav",
      filename: "nota-de-voz.wav",
      mime: "audio/wav",
      size: WAV_BYTES.length,
      duration: 14,
      createdAt: minsAgo(140),
    }),
    upload({
      id: IDS.upVideo,
      uploader: IDS.me,
      bucket: "chat-media",
      objectPath: "familia/brindis-cumple.mp4",
      filename: "brindis-cumple.mp4",
      mime: "video/mp4",
      size: 8420000,
      width: 1280,
      height: 720,
      createdAt: minsAgo(92),
    }),
    upload({
      id: IDS.upVideoPoster,
      uploader: IDS.me,
      bucket: "chat-media",
      objectPath: "familia/brindis-poster.svg",
      filename: "brindis-poster.svg",
      mime: "image/svg+xml",
      size: 4820,
      width: 640,
      height: 360,
      createdAt: minsAgo(92),
    }),
    upload({
      id: IDS.upTxt,
      uploader: IDS.eduardo,
      bucket: "chat-media",
      objectPath: "familia/notas-viaje.txt",
      filename: "notas-viaje.txt",
      mime: "text/plain",
      size: 2140,
      createdAt: minsAgo(70),
    }),
    upload({
      id: IDS.upPdf,
      uploader: IDS.eduardo,
      bucket: "chat-media",
      objectPath: "familia/reserva-casa-rural.pdf",
      filename: "reserva-casa-rural.pdf",
      mime: "application/pdf",
      size: 482000,
      createdAt: minsAgo(68),
    }),
    upload({
      id: IDS.upDocx,
      uploader: IDS.ada,
      bucket: "chat-media",
      objectPath: "familia/carta-para-los-abuelos.docx",
      filename: "carta-para-los-abuelos.docx",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      size: 38500,
      createdAt: minsAgo(66),
    }),
    upload({
      id: IDS.upXlsx,
      uploader: IDS.gibran,
      bucket: "chat-media",
      objectPath: "familia/cuentas-del-viaje.xlsx",
      filename: "cuentas-del-viaje.xlsx",
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      size: 22800,
      createdAt: minsAgo(64),
    }),
    upload({
      id: IDS.upStoryAngii,
      uploader: IDS.angii,
      bucket: "story-media",
      objectPath: "historias/angii.jpg",
      filename: "tarde-de-risas.jpg",
      mime: "image/jpeg",
      size: 1860000,
      width: 1080,
      height: 1920,
      createdAt: minsAgo(65),
    }),
    upload({
      id: IDS.upStoryAda,
      uploader: IDS.ada,
      bucket: "story-media",
      objectPath: "historias/ada.jpg",
      filename: "mi-rincon-favorito.jpg",
      mime: "image/jpeg",
      size: 1720000,
      width: 1080,
      height: 1920,
      createdAt: minsAgo(58),
    }),
    upload({
      id: IDS.upStoryCorina,
      uploader: IDS.corina,
      bucket: "story-media",
      objectPath: "historias/corina.png",
      filename: "avatar-pixel.png",
      mime: "image/png",
      size: 940000,
      width: 1080,
      height: 1920,
      createdAt: minsAgo(50),
    }),
    upload({
      id: IDS.upStoryGibran,
      uploader: IDS.gibran,
      bucket: "story-media",
      objectPath: "historias/gibran.jpg",
      filename: "dia-de-partido.jpg",
      mime: "image/jpeg",
      size: 1510000,
      width: 1080,
      height: 1920,
      createdAt: minsAgo(35),
    }),
    // My own completed uploads — these feed the real storage-usage screen.
    upload({
      id: uid(420),
      uploader: IDS.me,
      bucket: "avatars",
      objectPath: "jordi.jpg",
      filename: "jordi.jpg",
      mime: "image/jpeg",
      size: 840000,
      width: 1024,
      height: 1024,
      createdAt: daysAgo(18),
    }),
    upload({
      id: uid(421),
      uploader: IDS.me,
      bucket: "chat-media",
      objectPath: "mis-fotos/video-playa.mp4",
      filename: "video-playa.mp4",
      mime: "video/mp4",
      size: 72400000,
      width: 1920,
      height: 1080,
      createdAt: daysAgo(9),
    }),
    upload({
      id: uid(422),
      uploader: IDS.me,
      bucket: "chat-backgrounds",
      objectPath: "backgrounds/fondo-atardecer.gif",
      filename: "fondo-atardecer.gif",
      mime: "image/gif",
      size: 18600000,
      width: 1080,
      height: 1920,
      createdAt: daysAgo(5),
    }),
    upload({
      id: uid(423),
      uploader: IDS.me,
      bucket: "chat-media",
      objectPath: "mis-fotos/audio-largo.m4a",
      filename: "audio-largo.m4a",
      mime: "audio/mp4",
      size: 8200000,
      duration: 420,
      createdAt: daysAgo(4),
    }),
    upload({
      id: uid(424),
      uploader: IDS.me,
      bucket: "story-media",
      objectPath: "historias/mi-historia.png",
      filename: "mi-historia.png",
      mime: "image/png",
      size: 12400000,
      width: 1080,
      height: 1920,
      createdAt: daysAgo(3),
    }),
    upload({
      id: uid(425),
      uploader: IDS.me,
      bucket: "channel-media",
      objectPath: "canales/portada.png",
      filename: "portada.png",
      mime: "image/png",
      size: 4300000,
      width: 1200,
      height: 630,
      createdAt: daysAgo(2),
    }),
  ];

  // ---- Chats, memberships, messages ----
  const chatBase = {
    description: null,
    avatar_url: null,
    direct_pair_key: null,
    community_id: null,
    created_by: IDS.me,
    owner_id: null,
    status: "active",
    system_role: null,
    write_policy: "all",
    last_message_at: null,
    last_message_id: null,
    last_message_preview: null,
    only_admins_can_send: false,
    only_admins_can_add_members: false,
    only_admins_can_share_link: false,
    only_admins_can_edit_info: false,
    require_admin_approval: false,
    rejected_at: null,
    created_at: "2025-11-02T10:00:00.000Z",
    updated_at: iso(nowMs),
  };
  const makeChat = (id, type, name, extra = {}) => ({
    ...chatBase,
    id,
    type,
    name,
    ...extra,
  });

  const chats = [
    makeChat(IDS.fam, "group", "Familia", {
      description: "Los domingos, todos a la mesa 🥘",
      avatar_url: "familia.jpg",
      owner_id: IDS.me,
      created_at: "2025-11-02T10:00:00.000Z",
    }),
    makeChat(IDS.angiiChat, "direct", null, { direct_pair_key: `${IDS.me}::${IDS.angii}` }),
    makeChat(IDS.adaChat, "direct", null, { direct_pair_key: `${IDS.me}::${IDS.ada}` }),
    makeChat(IDS.corinaChat, "direct", null, { direct_pair_key: `${IDS.me}::${IDS.corina}` }),
    makeChat(IDS.yolandaChat, "direct", null, { direct_pair_key: `${IDS.me}::${IDS.yolanda}` }),
    makeChat(IDS.gibranChat, "direct", null, { direct_pair_key: `${IDS.me}::${IDS.gibran}` }),
    makeChat(IDS.exjefeChat, "direct", null, { direct_pair_key: `${IDS.me}::${IDS.exjefe}` }),
    makeChat(IDS.eduardoChat, "direct", null, { direct_pair_key: `${IDS.me}::${IDS.eduardo}` }),
    makeChat(IDS.penaChat, "group", "Peña del barrio", {
      description: "Quedadas, tapas y buena compañía 🍻",
      avatar_url: "grupo-pena.svg",
      owner_id: IDS.me,
    }),
    // Community chats
    makeChat(IDS.avisosChat, "community_chat", "Avisos", {
      description: "Solo avisos importantes del barrio",
      avatar_url: "chat-avisos.svg",
      community_id: IDS.cid,
      system_role: "announcements",
      write_policy: "admins",
      created_by: IDS.maria,
    }),
    makeChat(IDS.generalChat, "community_chat", "General", {
      description: "Cotilleo y charla del barrio",
      avatar_url: "chat-general.svg",
      community_id: IDS.cid,
      write_policy: "all",
      created_by: IDS.maria,
    }),
    makeChat(IDS.planesChat, "community_chat", "Planes del finde", {
      description: "Quedadas y planes",
      avatar_url: "chat-planes.svg",
      community_id: IDS.cid,
      write_policy: "all",
      created_by: IDS.rosa,
    }),
  ];

  const membership = (chatId, userId, role = "member", extra = {}) => ({
    chat_id: chatId,
    user_id: userId,
    role,
    joined_at: "2025-11-02T10:00:00.000Z",
    last_read_at: iso(nowMs),
    pinned_at: null,
    favorited_at: null,
    archived_at: null,
    muted_until: null,
    manually_unread: false,
    ...extra,
  });

  const familyMembers = [
    membership(IDS.fam, IDS.me, "admin", { pinned_at: hoursAgo(1), last_read_at: minsAgo(170) }),
    membership(IDS.fam, IDS.angii),
    membership(IDS.fam, IDS.ada),
    membership(IDS.fam, IDS.eduardo),
    membership(IDS.fam, IDS.gibran),
    membership(IDS.fam, IDS.yolanda, "admin"),
    membership(IDS.fam, IDS.corina),
  ];

  const chat_members = [
    ...familyMembers,
    membership(IDS.angiiChat, IDS.me, "member", {
      favorited_at: hoursAgo(3),
      last_read_at: minsAgo(60),
    }),
    membership(IDS.angiiChat, IDS.angii),
    membership(IDS.adaChat, IDS.me, "member", {
      muted_until: iso(nowMs + 86400000 * 3),
      last_read_at: minsAgo(100),
    }),
    membership(IDS.adaChat, IDS.ada),
    membership(IDS.corinaChat, IDS.me, "member", { manually_unread: true }),
    membership(IDS.corinaChat, IDS.corina),
    membership(IDS.yolandaChat, IDS.me),
    membership(IDS.yolandaChat, IDS.yolanda),
    membership(IDS.gibranChat, IDS.me),
    membership(IDS.gibranChat, IDS.gibran),
    membership(IDS.exjefeChat, IDS.me),
    membership(IDS.exjefeChat, IDS.exjefe),
    membership(IDS.eduardoChat, IDS.me, "member", { archived_at: hoursAgo(20) }),
    membership(IDS.eduardoChat, IDS.eduardo),
    membership(IDS.penaChat, IDS.me, "admin", { archived_at: hoursAgo(30) }),
    membership(IDS.penaChat, IDS.maria),
    membership(IDS.penaChat, IDS.luis),
    membership(IDS.penaChat, IDS.rosa),
    // Community chat memberships
    membership(IDS.avisosChat, IDS.me, "member", {
      pinned_at: hoursAgo(5),
      last_read_at: hoursAgo(1),
    }),
    membership(IDS.avisosChat, IDS.maria),
    membership(IDS.avisosChat, IDS.luis),
    membership(IDS.generalChat, IDS.me, "member", { last_read_at: hoursAgo(2) }),
    membership(IDS.generalChat, IDS.maria),
    membership(IDS.generalChat, IDS.luis),
    membership(IDS.generalChat, IDS.rosa),
    membership(IDS.generalChat, IDS.pablo),
    membership(IDS.generalChat, IDS.nuria),
    membership(IDS.planesChat, IDS.me),
    membership(IDS.planesChat, IDS.rosa),
    membership(IDS.planesChat, IDS.tomas),
  ];

  const messages = [];
  const messageMeta = [];
  const MESSAGE_IDS = {};
  let messageSeq = 1000;

  const addMessage = (key, chatId, senderId, type, content, atMs, extra = {}) => {
    const id = uid(messageSeq++);
    const row = {
      id,
      chat_id: chatId,
      channel_id: null,
      sender_id: senderId,
      type,
      content,
      created_at: iso(atMs),
      edited_at: null,
      deleted_at: null,
      deleted_for_everyone: false,
      is_pinned_in_chat: false,
      reply_to_message_id: null,
      reply_to_story_id: null,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      media_peaks: null,
      mentions: null,
      forwarded_from_message_id: null,
      contact_data: null,
      location_data: null,
      ...extra,
    };
    messages.push(row);
    messageMeta.push({ key, chatId, senderId, atMs });
    MESSAGE_IDS[key] = id;
    return row;
  };

  const ago = (minutes) => nowMs - minutes * 60000;

  // Familia (rich conversation: text, emoji, image, voice note, video,
  // call events, and four distinct file attachments).
  addMessage(
    "fam1",
    IDS.fam,
    IDS.angii,
    "text",
    "¡Buenas, familia! ¿Cómo va la semana? 😊",
    ago(180),
  );
  addMessage(
    "fam2",
    IDS.fam,
    IDS.me,
    "text",
    "Genial, preparando la sorpresa del domingo 🎁",
    ago(175),
  );
  addMessage("fam3", IDS.fam, IDS.yolanda, "text", "Yo ya tengo apuntado el menú 🥘", ago(168));
  addMessage("fam4", IDS.fam, IDS.corina, "text", "¡Qué ganas de veros a todos! 💙", ago(160));
  addMessage(
    "fam5",
    IDS.fam,
    IDS.ada,
    "image",
    "La última vez que estuvimos todos juntos 🥰",
    ago(150),
    { file_upload_id: IDS.upFamiliaImg },
  );
  addMessage("fam6", IDS.fam, IDS.angii, "audio", null, ago(140), {
    file_upload_id: IDS.upVoice,
    media_peaks: [
      18, 34, 52, 71, 58, 40, 26, 44, 68, 86, 74, 55, 38, 29, 48, 70, 92, 78, 60, 42, 30, 46, 64,
      80, 68, 50, 33, 25, 42, 62, 76, 64, 47, 31, 24, 38, 55, 68, 52, 30,
    ],
  });
  addMessage(
    "famCall",
    IDS.fam,
    IDS.yolanda,
    "system",
    callEvent({
      callId: IDS.callFamilia,
      type: "video",
      status: "ended",
      declineReason: null,
      endedReason: "hangup",
      startedAt: iso(ago(130)),
      endedAt: iso(ago(108)),
      durationSeconds: 1320,
      initiatorId: IDS.yolanda,
      initiatorName: "Yolanda",
      chatType: "group",
      joinedCount: 7,
    }),
    ago(108),
  );
  addMessage(
    "fam7",
    IDS.fam,
    IDS.yolanda,
    "text",
    "¡Qué bien se os veía en la videollamada! 😍",
    ago(104),
  );
  addMessage("famVideo", IDS.fam, IDS.me, "video", "El brindis del cumple de Yolanda 🥂", ago(92), {
    file_upload_id: IDS.upVideo,
    media_thumbnail_upload_id: IDS.upVideoPoster,
  });
  addMessage("fam8", IDS.fam, IDS.yolanda, "text", "¡Qué momentazo! 🥳", ago(86));
  addMessage(
    "famMissedCall",
    IDS.fam,
    IDS.eduardo,
    "system",
    callEvent({
      callId: IDS.callFamiliaMissed,
      type: "voice",
      status: "missed",
      declineReason: null,
      endedReason: "timeout",
      startedAt: iso(ago(81)),
      endedAt: iso(ago(80)),
      durationSeconds: null,
      initiatorId: IDS.eduardo,
      initiatorName: "Eduardo",
      chatType: "group",
      joinedCount: null,
    }),
    ago(80),
  );
  addMessage(
    "fam9",
    IDS.fam,
    IDS.eduardo,
    "text",
    "He subido los papeles del viaje al grupo 📂",
    ago(72),
  );
  addMessage("famTxt", IDS.fam, IDS.eduardo, "file", null, ago(70), { file_upload_id: IDS.upTxt });
  addMessage("famPdf", IDS.fam, IDS.eduardo, "file", null, ago(68), { file_upload_id: IDS.upPdf });
  addMessage("famDocx", IDS.fam, IDS.ada, "file", null, ago(66), { file_upload_id: IDS.upDocx });
  addMessage("famXlsx", IDS.fam, IDS.gibran, "file", null, ago(64), { file_upload_id: IDS.upXlsx });
  addMessage(
    "fam10",
    IDS.fam,
    IDS.gibran,
    "text",
    "Las cuentas claras, que luego nos liamos 😅",
    ago(60),
  );
  addMessage("famLast", IDS.fam, IDS.angii, "text", "Os quiero mucho, familia 💙", ago(20));

  // Direct chats
  addMessage(
    "ang1",
    IDS.angiiChat,
    IDS.me,
    "text",
    "¿Nos vemos mañana para tomar algo? ☕",
    ago(60),
  );
  addMessage(
    "ang2",
    IDS.angiiChat,
    IDS.angii,
    "text",
    "¡Claro! A las seis en la plaza 😊",
    ago(55),
  );
  addMessage(
    "ang3",
    IDS.angiiChat,
    IDS.me,
    "text",
    "Perfecto, llevo yo las fotos del finde 📸",
    ago(50),
  );
  addMessage(
    "angLast",
    IDS.angiiChat,
    IDS.angii,
    "text",
    "¡Qué bien nos lo pasamos ayer! 🥳",
    ago(6),
  );

  addMessage(
    "ada1",
    IDS.adaChat,
    IDS.ada,
    "text",
    "¿Te acuerdas de la receta de la abuela? 👩‍🍳",
    ago(90),
  );
  addMessage("ada2", IDS.adaChat, IDS.me, "text", "¡Claro! Te la mando ahora mismo 📝", ago(85));
  addMessage("ada3", IDS.adaChat, IDS.ada, "text", "¡Gracias, eres un sol! ☀️", ago(30));
  addMessage("ada4", IDS.adaChat, IDS.ada, "text", "Mañana llevo yo el postre 🍰", ago(25));

  addMessage(
    "cor1",
    IDS.corinaChat,
    IDS.corina,
    "text",
    "¿Te gusta mi nuevo avatar pixel? 🐳",
    ago(180),
  );
  addMessage("cor2", IDS.corinaChat, IDS.me, "text", "¡Es una pasada! 💙", ago(168));
  addMessage(
    "cor3",
    IDS.corinaChat,
    IDS.corina,
    "text",
    "¿Te enseño el avatar nuevo cuando vengas? 🐳",
    ago(120),
  );

  addMessage(
    "yol1",
    IDS.yolandaChat,
    IDS.yolanda,
    "text",
    "Hijo, ¿comemos el domingo? 🥘",
    ago(240),
  );
  addMessage(
    "yol2",
    IDS.yolandaChat,
    IDS.me,
    "text",
    "¡Por supuesto, mamá! Llevo yo el pan 🥖",
    ago(228),
  );
  addMessage(
    "yol3",
    IDS.yolandaChat,
    IDS.yolanda,
    "text",
    "Gracias por la llamada, hijo ❤️",
    ago(210),
  );

  addMessage("gib1", IDS.gibranChat, IDS.gibran, "text", "¿Viste el partido de ayer? ⚽", ago(360));
  addMessage("gib2", IDS.gibranChat, IDS.me, "text", "¡Qué golazo al final! 😱", ago(354));
  addMessage(
    "gib3",
    IDS.gibranChat,
    IDS.me,
    "text",
    "Luego te paso las cuentas del viaje 📊",
    ago(300),
  );

  addMessage(
    "jefe1",
    IDS.exjefeChat,
    IDS.exjefe,
    "text",
    "¿Tienes un minuto para hablar de sinergias? 💼",
    ago(1560),
  );
  addMessage(
    "jefe2",
    IDS.exjefeChat,
    IDS.exjefe,
    "text",
    "Es una oportunidad única, no lo dejes pasar 💼",
    ago(1554),
  );

  addMessage(
    "edu1",
    IDS.eduardoChat,
    IDS.eduardo,
    "text",
    "¿Viste el vídeo que te mandé? 🎥",
    ago(1680),
  );
  addMessage(
    "edu2",
    IDS.eduardoChat,
    IDS.eduardo,
    "text",
    "Vale, lo vemos con calma 👍",
    ago(1620),
  );

  // Peña del barrio (4-person community voice call)
  addMessage(
    "pena1",
    IDS.penaChat,
    IDS.maria,
    "text",
    "¿Quedada el viernes en el bar de siempre? 🍻",
    ago(2400),
  );
  addMessage(
    "pena2",
    IDS.penaChat,
    IDS.luis,
    "text",
    "¡Me apunto! Invito a la primera ronda 🍺",
    ago(2340),
  );
  addMessage("pena3", IDS.penaChat, IDS.rosa, "text", "Contad conmigo también 😄", ago(2280));
  addMessage("pena4", IDS.penaChat, IDS.me, "text", "¡Hecho! Allí estaremos 🎉", ago(2220));

  // Community: Avisos (announcements, admin-only posting)
  addMessage(
    "avisos1",
    IDS.avisosChat,
    IDS.maria,
    "text",
    "♻️ Recordatorio: el contenedor amarillo se recoge los martes.",
    ago(480),
  );
  addMessage(
    "avisos2",
    IDS.avisosChat,
    IDS.luis,
    "text",
    "🎪 Habrá juegos para los peques y chocolatada gratis.",
    ago(420),
  );
  addMessage(
    "avisos3",
    IDS.avisosChat,
    IDS.maria,
    "text",
    "🚧 La calle Mayor estará cortada hasta el viernes por obras.",
    ago(360),
  );
  addMessage(
    "avisosLast",
    IDS.avisosChat,
    IDS.maria,
    "text",
    "📢 ¡Fiesta del barrio el sábado a las 19:00 en la plaza!",
    ago(45),
  );

  // Community: General (neighbourly gossip)
  addMessage(
    "gen1",
    IDS.generalChat,
    IDS.me,
    "text",
    "¿Alguien más va a la chocolatada del sábado? 🍫",
    ago(300),
  );
  addMessage("gen2", IDS.generalChat, IDS.maria, "text", "¡Yo no me la pierdo! 😂", ago(288));
  addMessage(
    "gen3",
    IDS.generalChat,
    IDS.rosa,
    "text",
    "Llevo yo la tortilla de patatas, que conste 😌",
    ago(210),
  );
  addMessage("gen4", IDS.generalChat, IDS.me, "text", "¡Equipo imbatible! 💪", ago(180));
  addMessage(
    "gen5",
    IDS.generalChat,
    IDS.pablo,
    "text",
    "Dicen que este año el concurso de tortillas está que arde 👀",
    ago(32),
  );
  addMessage(
    "gen6",
    IDS.generalChat,
    IDS.nuria,
    "text",
    "Uy, eso hay que verlo… ¡y probarlo! 🍳",
    ago(18),
  );

  // Community: Planes del finde
  addMessage(
    "planes1",
    IDS.planesChat,
    IDS.rosa,
    "text",
    "¿Ruta de senderismo el domingo? 🥾",
    ago(720),
  );
  addMessage(
    "planes2",
    IDS.planesChat,
    IDS.tomas,
    "text",
    "Me apunto, conozco un sendero precioso 🌄",
    ago(660),
  );
  addMessage(
    "planes3",
    IDS.planesChat,
    IDS.rosa,
    "text",
    "¡Genial! Quedamos a las 9 en la plaza ⛰️",
    ago(600),
  );

  // Fill last_message_* on each chat from its newest message.
  const chatsById = new Map(chats.map((c) => [c.id, c]));
  for (const chat of chats) {
    const own = messages.filter((m) => m.chat_id === chat.id);
    if (!own.length) continue;
    own.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    const last = own[own.length - 1];
    let preview = last.content ?? "";
    if (last.type === "image") preview = last.content ? `📷 ${last.content}` : "📷 Photo";
    if (last.type === "video") preview = last.content ? `🎥 ${last.content}` : "🎥 Video";
    if (last.type === "audio") preview = "🎤 Audio";
    if (last.type === "file") preview = "📄 File";
    chat.last_message_at = last.created_at;
    chat.last_message_id = last.id;
    chat.last_message_preview = preview;
  }

  // Read receipts: my unread set drives unread badges / markers.
  const UNREAD_KEYS = new Set([
    "fam3",
    "famLast",
    "angLast",
    "ada3",
    "ada4",
    "avisosLast",
    "gen5",
    "gen6",
  ]);
  const membersByChat = new Map();
  for (const m of chat_members) {
    const list = membersByChat.get(m.chat_id) ?? [];
    list.push(m);
    membersByChat.set(m.chat_id, list);
  }
  const message_receipts = [];
  for (const meta of messageMeta) {
    const recipients = (membersByChat.get(meta.chatId) ?? []).filter(
      (m) => m.user_id !== meta.senderId,
    );
    for (const recipient of recipients) {
      const unread = recipient.user_id === IDS.me && UNREAD_KEYS.has(meta.key);
      message_receipts.push({
        message_id: MESSAGE_IDS[meta.key],
        user_id: recipient.user_id,
        delivered_at: iso(meta.atMs + 1000),
        read_at: unread ? null : iso(meta.atMs + 6000),
      });
    }
  }

  const message_reactions = [
    {
      message_id: MESSAGE_IDS.fam1,
      user_id: IDS.yolanda,
      emoji: "😊",
      created_at: iso(ago(178)),
      message: null,
    },
    {
      message_id: MESSAGE_IDS.fam5,
      user_id: IDS.yolanda,
      emoji: "😍",
      created_at: iso(ago(148)),
      message: null,
    },
    {
      message_id: MESSAGE_IDS.fam5,
      user_id: IDS.corina,
      emoji: "❤️",
      created_at: iso(ago(147)),
      message: null,
    },
    {
      message_id: MESSAGE_IDS.famLast,
      user_id: IDS.corina,
      emoji: "💙",
      created_at: iso(ago(18)),
      message: null,
    },
    // General chat: one reaction on María's message (not on mine, so no toast).
    {
      message_id: MESSAGE_IDS.gen2,
      user_id: IDS.rosa,
      emoji: "😂",
      created_at: iso(ago(286)),
      message: null,
    },
  ];

  // ---- Users block list + blocked view ----
  const user_blocks = [{ blocker_id: IDS.me, blocked_id: IDS.exjefe, created_at: hoursAgo(12) }];
  const profiles_blocked = [
    {
      id: IDS.exjefe,
      username: "exjefe",
      display_name: "ex-jefe",
      avatar_url: "avatar-ex-jefe.png",
      avatar_initials: "EJ",
    },
  ];

  // ---- Communities ----
  const communities = [
    {
      id: IDS.cid,
      name: "Vecinos del barrio",
      description: "Avisos, planes y ayuda entre vecinos.",
      avatar_url: "comunidad-plaza.svg",
      owner_id: IDS.maria,
      member_count: 128,
      created_at: "2025-09-01T10:00:00.000Z",
      updated_at: iso(nowMs),
    },
  ];
  const communityMembership = (userId, role) => ({
    community_id: IDS.cid,
    user_id: userId,
    role,
    joined_at: "2025-09-02T10:00:00.000Z",
    silenced_until: null,
    silenced_by: null,
    silence_reason: null,
  });
  const community_members = [
    communityMembership(IDS.maria, "admin"),
    communityMembership(IDS.luis, "admin"),
    communityMembership(IDS.rosa, "moderator"),
    communityMembership(IDS.me, "member"),
    communityMembership(IDS.pablo, "member"),
    communityMembership(IDS.nuria, "member"),
    communityMembership(IDS.tomas, "member"),
    communityMembership(IDS.angii, "member"),
    communityMembership(IDS.ada, "member"),
    communityMembership(IDS.eduardo, "member"),
  ];

  // ---- Stories ----
  const story = (n, userId, mediaType, extra = {}) => ({
    id: uid(3000 + n),
    user_id: userId,
    media_type: mediaType,
    text_content: extra.text ?? null,
    background_color: extra.bg ?? null,
    caption: extra.caption ?? null,
    file_upload_id: extra.upload ?? null,
    media_thumbnail_upload_id: null,
    created_at: extra.at,
    expires_at: iso(nowMs + 86400000),
  });
  const stories = [
    story(1, IDS.me, "text", {
      text: "¡Hoy jugamos en cooperativo! 🐳🎮",
      bg: "#1d4ed8",
      at: minsAgo(75),
    }),
    story(2, IDS.angii, "image", {
      caption: "Tarde de risas 😂",
      upload: IDS.upStoryAngii,
      at: minsAgo(65),
    }),
    story(3, IDS.ada, "image", {
      caption: "Mi rincón favorito 📚",
      upload: IDS.upStoryAda,
      at: minsAgo(58),
    }),
    story(4, IDS.corina, "image", {
      caption: "¡Nuevo avatar pixel! 🐳",
      upload: IDS.upStoryCorina,
      at: minsAgo(50),
    }),
    story(5, IDS.yolanda, "text", {
      text: "Comida familiar este domingo 🥘",
      bg: "#c2410c",
      at: minsAgo(42),
    }),
    story(6, IDS.gibran, "image", {
      caption: "Día de partido ⚽",
      upload: IDS.upStoryGibran,
      at: minsAgo(35),
    }),
  ];

  // ---- Channels and posts ----
  const channel = (
    id,
    ownerId,
    name,
    slug,
    description,
    followers,
    verified,
    avatar,
    preview,
    at,
    msgId,
  ) => ({
    id,
    owner_id: ownerId,
    name,
    slug,
    description,
    avatar_url: avatar,
    follower_count: followers,
    is_verified: verified,
    created_at: "2026-01-05T10:00:00.000Z",
    updated_at: iso(nowMs),
    last_message_at: at,
    last_message_id: msgId,
    last_message_preview: preview,
  });

  const channelPosts = [];
  let postSeq = 2000;
  const addPost = (channelId, senderId, content, at) => {
    const id = uid(postSeq++);
    channelPosts.push({
      id,
      channel_id: channelId,
      chat_id: null,
      sender_id: senderId,
      type: "text",
      content,
      created_at: at,
      edited_at: null,
      deleted_at: null,
      deleted_for_everyone: false,
      is_pinned_in_chat: false,
      reply_to_message_id: null,
      reply_to_story_id: null,
      file_upload_id: null,
      media_thumbnail_upload_id: null,
      media_peaks: null,
      mentions: null,
      forwarded_from_message_id: null,
      contact_data: null,
      location_data: null,
    });
    return { id, at, content };
  };

  const _noticiasPost1 = addPost(
    IDS.noticias,
    IDS.maria,
    "📚 Nueva biblioteca de intercambio en el centro cívico.",
    hoursAgo(26),
  );
  addPost(
    IDS.noticias,
    IDS.maria,
    "🚧 La calle Mayor estará cortada hasta el viernes por obras.",
    hoursAgo(9),
  );
  addPost(
    IDS.noticias,
    IDS.maria,
    "🌳 Este sábado plantamos árboles en la plaza. ¡Únete a partir de las 10:00!",
    hoursAgo(3),
  );
  const noticiasLast = addPost(
    IDS.noticias,
    IDS.maria,
    "🎉 Fiesta del barrio el sábado: música, chocolatada y juegos para todos.",
    minsAgo(25),
  );

  addPost(IDS.cocina, IDS.yolanda, "🥘 Lentejas de la abuela, listas en 40 minutos.", hoursAgo(5));
  const cocinaLast = addPost(
    IDS.cocina,
    IDS.yolanda,
    "🍰 Truco para que el bizcocho quede esponjoso: tamiza la harina dos veces.",
    hoursAgo(2),
  );

  addPost(
    IDS.agenda,
    IDS.pablo,
    "🎭 Taller de teatro para principiantes este jueves en el centro cívico.",
    hoursAgo(12),
  );
  const agendaLast = addPost(
    IDS.agenda,
    IDS.pablo,
    "🎶 Concierto acústico este viernes en el parque.",
    hoursAgo(7),
  );

  const lecturaLast = addPost(
    IDS.lectura,
    IDS.nuria,
    "✨ Recomendación infantil: historias para leer en familia.",
    hoursAgo(20),
  );
  addPost(
    IDS.lectura,
    IDS.nuria,
    "📖 Club de lectura: este mes toca novela de misterio.",
    hoursAgo(26),
  );

  const huertoLast = addPost(
    IDS.huerto,
    IDS.rosa,
    "💧 Riega temprano o al atardecer para no perder agua.",
    minsAgo(50),
  );
  addPost(
    IDS.huerto,
    IDS.rosa,
    "🌱 Siembra de tomates: consejos básicos para principiantes.",
    hoursAgo(30),
  );

  const mascotasLast = addPost(
    IDS.mascotas,
    IDS.luis,
    "📸 ¡Comparte la foto de tu mascota en los comentarios!",
    hoursAgo(4),
  );
  addPost(IDS.mascotas, IDS.luis, "🐶 Recordatorio: paseos con correa en la plaza.", hoursAgo(8));

  const tecnoLast = addPost(
    IDS.tecno,
    IDS.alvaro,
    "🔐 Activa la verificación en dos pasos: te contamos cómo.",
    hoursAgo(10),
  );
  addPost(
    IDS.tecno,
    IDS.alvaro,
    "📱 Cómo liberar espacio en tu móvil sin borrar recuerdos.",
    hoursAgo(15),
  );

  const misteriosLast = addPost(
    IDS.misterios,
    IDS.vera,
    "🔍 ¿Sabías que el reloj de la plaza tiene una inscripción oculta?",
    hoursAgo(19),
  );
  addPost(IDS.misterios, IDS.vera, "🕯️ La leyenda de la casa de la esquina.", hoursAgo(28));

  const channels = [
    channel(
      IDS.noticias,
      IDS.maria,
      "Noticias del barrio",
      "noticias-del-barrio",
      "Toda la actualidad de tu barrio, contada por sus vecinos.",
      1284,
      true,
      "canal-noticias.svg",
      noticiasLast.content,
      noticiasLast.at,
      noticiasLast.id,
    ),
    channel(
      IDS.cocina,
      IDS.yolanda,
      "Cocina de la abuela",
      "cocina-de-la-abuela",
      "Recetas de siempre, paso a paso.",
      642,
      false,
      "canal-cocina.svg",
      cocinaLast.content,
      cocinaLast.at,
      cocinaLast.id,
    ),
    channel(
      IDS.agenda,
      IDS.pablo,
      "Agenda cultural",
      "agenda-cultural",
      "Planes, conciertos y talleres cerca de ti.",
      318,
      false,
      "canal-agenda.svg",
      agendaLast.content,
      agendaLast.at,
      agendaLast.id,
    ),
    channel(
      IDS.lectura,
      IDS.nuria,
      "Rincón de lectura",
      "rincon-de-lectura",
      "Libros, recomendaciones y clubes de lectura.",
      957,
      false,
      "canal-lectura.svg",
      lecturaLast.content,
      lecturaLast.at,
      lecturaLast.id,
    ),
    channel(
      IDS.huerto,
      IDS.rosa,
      "Cuida tu huerto",
      "cuida-tu-huerto",
      "Trucos de jardinería para principiantes.",
      486,
      false,
      "canal-huerto.svg",
      huertoLast.content,
      huertoLast.at,
      huertoLast.id,
    ),
    channel(
      IDS.mascotas,
      IDS.luis,
      "Mascotas del barrio",
      "mascotas-del-barrio",
      "Fotos, avisos y consejos de nuestros peludos.",
      731,
      true,
      "canal-mascotas.svg",
      mascotasLast.content,
      mascotasLast.at,
      mascotasLast.id,
    ),
    channel(
      IDS.tecno,
      IDS.alvaro,
      "Tecnología sin líos",
      "tecnologia-sin-lios",
      "Guías sencillas para entender tu móvil y tu ordenador.",
      389,
      false,
      "canal-tecno.svg",
      tecnoLast.content,
      tecnoLast.at,
      tecnoLast.id,
    ),
    channel(
      IDS.misterios,
      IDS.vera,
      "Misterios del barrio",
      "misterios-del-barrio",
      "Leyendas, curiosidades y rincones por descubrir.",
      274,
      false,
      "canal-misterios.svg",
      misteriosLast.content,
      misteriosLast.at,
      misteriosLast.id,
    ),
  ];

  // channel_followers: followed = noticias, cocina, agenda.
  const channel_followers = [
    {
      channel_id: IDS.noticias,
      user_id: IDS.me,
      followed_at: daysAgo(20),
      last_read_at: hoursAgo(5),
      muted_until: null,
    },
    {
      channel_id: IDS.cocina,
      user_id: IDS.me,
      followed_at: daysAgo(18),
      last_read_at: hoursAgo(1),
      muted_until: null,
    },
    {
      channel_id: IDS.agenda,
      user_id: IDS.me,
      followed_at: daysAgo(10),
      last_read_at: hoursAgo(12),
      muted_until: null,
    },
  ];

  messages.push(...channelPosts);

  // ---- Calls log & participants ----
  const nowTime = iso(nowMs);
  const callRow = ({
    id,
    chatId,
    type,
    status,
    startedAt,
    answeredAt = null,
    endedAt = null,
    duration = null,
    declineReason = null,
    endedReason = null,
    initiator,
  }) => ({
    id,
    chat_id: chatId,
    type,
    status,
    started_at: startedAt,
    answered_at: answeredAt,
    ended_at: endedAt,
    duration_seconds: duration,
    decline_reason: declineReason,
    ended_reason: endedReason,
    initiator_id: initiator,
    livekit_room_name: `room-${id}`,
  });

  const calls = [
    callRow({
      id: IDS.callYolanda,
      chatId: IDS.yolandaChat,
      type: "video",
      status: "ended",
      startedAt: todayAt(9, 15),
      answeredAt: todayAt(9, 15),
      endedAt: todayAt(9, 27),
      duration: 745,
      endedReason: "hangup",
      initiator: IDS.me,
    }),
    callRow({
      id: IDS.callAngii,
      chatId: IDS.angiiChat,
      type: "voice",
      status: "ended",
      startedAt: todayAt(10, 40),
      answeredAt: todayAt(10, 40),
      endedAt: todayAt(10, 46),
      duration: 320,
      endedReason: "hangup",
      initiator: IDS.angii,
    }),
    callRow({
      id: IDS.callGibran,
      chatId: IDS.gibranChat,
      type: "video",
      status: "missed",
      startedAt: todayAt(11, 55),
      endedAt: todayAt(11, 56),
      endedReason: "timeout",
      initiator: IDS.gibran,
    }),
    callRow({
      id: IDS.callPena,
      chatId: IDS.penaChat,
      type: "voice",
      status: "ended",
      startedAt: todayAt(13, 10),
      answeredAt: todayAt(13, 10),
      endedAt: todayAt(13, 31),
      duration: 1260,
      endedReason: "hangup",
      initiator: IDS.me,
    }),
    callRow({
      id: IDS.callFamilia,
      chatId: IDS.fam,
      type: "video",
      status: "ended",
      startedAt: todayAt(16, 0),
      answeredAt: todayAt(16, 0),
      endedAt: todayAt(16, 22),
      duration: 1320,
      endedReason: "hangup",
      initiator: IDS.yolanda,
    }),
    callRow({
      id: IDS.callEduardo,
      chatId: IDS.eduardoChat,
      type: "voice",
      status: "missed",
      startedAt: todayAt(17, 30),
      endedAt: todayAt(17, 31),
      endedReason: "timeout",
      initiator: IDS.eduardo,
    }),
    callRow({
      id: IDS.callCorina,
      chatId: IDS.corinaChat,
      type: "video",
      status: "ended",
      startedAt: todayAt(18, 5),
      answeredAt: todayAt(18, 5),
      endedAt: todayAt(18, 15),
      duration: 610,
      endedReason: "hangup",
      initiator: IDS.me,
    }),
    callRow({
      id: IDS.callAda,
      chatId: IDS.adaChat,
      type: "voice",
      status: "ended",
      startedAt: yesterdayAt(11, 20),
      answeredAt: yesterdayAt(11, 20),
      endedAt: yesterdayAt(11, 22),
      duration: 95,
      endedReason: "hangup",
      initiator: IDS.me,
    }),
    callRow({
      id: IDS.callFamiliaMissed,
      chatId: IDS.fam,
      type: "voice",
      status: "missed",
      startedAt: todayAt(14, 25),
      endedAt: todayAt(14, 26),
      endedReason: "timeout",
      initiator: IDS.eduardo,
    }),
  ];

  const participant = (callId, userId, joinedAt, state = "joined") => ({
    call_id: callId,
    user_id: userId,
    state,
    invited_at: joinedAt,
    joined_at: joinedAt,
    left_at: state === "left" ? joinedAt : null,
    last_seen_at: joinedAt,
    decline_reason: null,
  });
  const call_participants = [
    // Peña del barrio — 4 people on the community voice call.
    participant(IDS.callPena, IDS.me, todayAt(13, 10)),
    participant(IDS.callPena, IDS.maria, todayAt(13, 10)),
    participant(IDS.callPena, IDS.luis, todayAt(13, 11)),
    participant(IDS.callPena, IDS.rosa, todayAt(13, 12)),
    // Familia — all 7 joined the video call.
    participant(IDS.callFamilia, IDS.yolanda, todayAt(16, 0)),
    participant(IDS.callFamilia, IDS.me, todayAt(16, 0)),
    participant(IDS.callFamilia, IDS.angii, todayAt(16, 1)),
    participant(IDS.callFamilia, IDS.ada, todayAt(16, 1)),
    participant(IDS.callFamilia, IDS.eduardo, todayAt(16, 2)),
    participant(IDS.callFamilia, IDS.gibran, todayAt(16, 2)),
    participant(IDS.callFamilia, IDS.corina, todayAt(16, 3)),
  ];

  const db = {
    app_config,
    avatars: [],
    call_participants,
    calls,
    channel_events: [],
    channel_feed_events: [],
    channel_followers,
    channel_invitations: [],
    channel_invitations_received: [],
    channel_invitations_sent: [],
    channel_staff: [],
    channels,
    chat_invite_links: [],
    chat_members,
    chat_requests: [],
    chats,
    communities,
    community_announcement_writers: [],
    community_audit_logs: [],
    community_bans: [],
    community_members,
    devices,
    file_uploads,
    group_join_requests: [],
    message_deletions: [],
    message_reactions,
    message_receipts,
    messages,
    profiles,
    profiles_blocked,
    reports: [],
    stories,
    story_views: [],
    two_factor_backup_codes,
    user_blocks,
    user_events: [],
    user_settings,
  };

  return {
    db,
    nowMs,
    nowIso: nowTime,
    profileById,
    chatsById,
    MESSAGE_IDS,
  };
}

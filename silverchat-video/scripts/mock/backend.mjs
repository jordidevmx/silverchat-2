// In-process mock of the SilverChat backend (Supabase REST/RPC/Storage/Auth,
// LiveKit token + client, realtime websocket) for Playwright captures.
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ASSETS_DIR,
  AVATAR_FILES,
  createDb,
  FIXED_DEVICE_ID,
  IDS,
  MEDIA_FILES,
  mimeForFile,
  WAV_BYTES,
} from "./seed.mjs";

const RESERVED = new Set([
  "select",
  "columns",
  "order",
  "limit",
  "offset",
  "on_conflict",
  "apikey",
]);
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS",
  "access-control-allow-headers": "*",
  "access-control-expose-headers": "content-range, content-profile",
};

const RELATIONS = {
  "chat_members->chats": { local: "chat_id", foreign: "id", one: true },
  "message_receipts->messages": { local: "message_id", foreign: "id", one: true },
  "message_reactions->messages": { local: "message_id", foreign: "id", one: true },
  "message_deletions->messages": { local: "message_id", foreign: "id", one: true },
  "community_members->communities": { local: "community_id", foreign: "id", one: true },
  "channel_followers->channels": { local: "channel_id", foreign: "id", one: true },
  "calls->chats": { local: "chat_id", foreign: "id", one: true },
  "chats->messages": { local: "last_message_id", foreign: "id", one: true },
  "messages->profiles": { local: "sender_id", foreign: "id", one: true },
  "messages->file_uploads": { local: "file_upload_id", foreign: "id", one: true },
  "chats->communities": { local: "community_id", foreign: "id", one: true },
};

const HAS_CREATED_AT = new Set([
  "messages",
  "file_uploads",
  "message_reactions",
  "two_factor_backup_codes",
  "stories",
  "user_events",
  "reports",
  "community_audit_logs",
  "channels",
  "chats",
  "communities",
  "calls",
  "chat_requests",
  "channel_followers",
  "community_members",
]);
const NO_ID_TABLES = new Set([
  "call_participants",
  "message_receipts",
  "message_reactions",
  "community_members",
  "community_announcement_writers",
  "channel_followers",
  "channel_staff",
  "story_views",
  "user_blocks",
  "chat_members",
  "app_config",
  "two_factor_backup_codes",
]);

function singular(t) {
  if (t.endsWith("ies")) return `${t.slice(0, -3)}y`;
  if (t.endsWith("s")) return t.slice(0, -1);
  return t;
}

function splitTopLevel(str, delim = ",") {
  const out = [];
  let depth = 0;
  let quote = false;
  let current = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quote) {
      current += ch;
      if (ch === "\\" && i + 1 < str.length) {
        current += str[++i];
      } else if (ch === '"') quote = false;
      continue;
    }
    if (ch === '"') {
      quote = true;
      current += ch;
      continue;
    }
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === delim && depth === 0) {
      out.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim() !== "" || out.length === 0) out.push(current);
  return out;
}

function parseSelect(selectStr) {
  const str = (selectStr ?? "*").trim() || "*";
  const items = [];
  for (const raw of splitTopLevel(str, ",")) {
    const token = raw.trim();
    if (!token) continue;
    const paren = token.indexOf("(");
    if (paren >= 0 && token.endsWith(")")) {
      const head = token.slice(0, paren);
      const inner = token.slice(paren + 1, -1);
      const parts = head.split("!");
      const aliasTable = parts[0];
      const colon = aliasTable.indexOf(":");
      let alias = aliasTable;
      let table = aliasTable;
      if (colon >= 0) {
        alias = aliasTable.slice(0, colon);
        table = aliasTable.slice(colon + 1);
      }
      const flags = parts.slice(1);
      const innerJoin = flags.includes("inner");
      const hint = flags.find((f) => f !== "inner" && f !== "left") ?? null;
      items.push({
        kind: "embed",
        alias,
        table,
        hint,
        inner: innerJoin,
        items: parseSelect(inner),
      });
    } else if (token === "*") {
      items.push({ kind: "star" });
    } else {
      const colon = token.indexOf(":");
      items.push({ kind: "column", column: colon >= 0 ? token.slice(colon + 1) : token });
    }
  }
  return items;
}

function parseArrayLiteral(value) {
  let inner = value.trim();
  if (inner.startsWith("(") && inner.endsWith(")")) inner = inner.slice(1, -1);
  if (inner === "") return [];
  return splitTopLevel(inner, ",").map((part) => {
    let v = part.trim();
    if (v.startsWith('"') && v.endsWith('"')) {
      v = v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
    return v;
  });
}

function parseFilterValue(raw) {
  if (raw == null) return null;
  let text = String(raw);
  let negate = false;
  if (text.startsWith("not.")) {
    negate = true;
    text = text.slice(4);
  }
  const dot = text.indexOf(".");
  if (dot < 0) return null;
  const op = text.slice(0, dot);
  const rest = text.slice(dot + 1);
  if (op === "in") return { op, values: parseArrayLiteral(rest), negate };
  if (op === "is") {
    let value = rest;
    if (rest === "null") value = null;
    else if (rest === "true") value = true;
    else if (rest === "false") value = false;
    return { op, value, negate };
  }
  return { op, value: rest, negate };
}

function comparable(actual, expected) {
  if (
    typeof actual === "number" &&
    expected !== null &&
    expected !== "" &&
    !Number.isNaN(Number(expected))
  ) {
    return [actual, Number(expected)];
  }
  if (typeof actual === "boolean") {
    return [actual, expected === true || expected === "true"];
  }
  if (actual instanceof Date) return [actual.toISOString(), String(expected)];
  if (typeof actual === "object" && actual !== null)
    return [JSON.stringify(actual), String(expected)];
  return [actual == null ? null : String(actual), expected == null ? null : String(expected)];
}

function equalValue(actual, expected) {
  if (actual === null || actual === undefined) return expected === null || expected === undefined;
  if (expected === null || expected === undefined) return false;
  const [a, b] = comparable(actual, expected);
  return a === b;
}

function likeMatch(actual, pattern, caseInsensitive) {
  if (actual === null || actual === undefined) return false;
  let regex = "";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "%" || ch === "*") regex += ".*";
    else if (ch === "_") regex += ".";
    else regex += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  try {
    return new RegExp(`^${regex}$`, caseInsensitive ? "i" : "").test(String(actual));
  } catch {
    return false;
  }
}

function matchesSingleFilter(actual, filter) {
  const { op, negate } = filter;
  let result;
  switch (op) {
    case "eq":
      result = equalValue(actual, filter.value);
      break;
    case "neq":
      result = actual !== null && actual !== undefined && !equalValue(actual, filter.value);
      break;
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      if (actual === null || actual === undefined) {
        result = false;
        break;
      }
      const [a, b] = comparable(actual, filter.value);
      if (a === null || b === null) result = false;
      else if (op === "gt") result = a > b;
      else if (op === "gte") result = a >= b;
      else if (op === "lt") result = a < b;
      else result = a <= b;
      break;
    }
    case "in":
      result = (filter.values ?? []).some((v) => equalValue(actual, v));
      break;
    case "is":
      if (filter.value === null) result = actual === null || actual === undefined;
      else if (typeof filter.value === "boolean") result = Boolean(actual) === filter.value;
      else result = actual === filter.value;
      break;
    case "ilike":
      result = likeMatch(actual, String(filter.value ?? ""), true);
      break;
    case "like":
      result = likeMatch(actual, String(filter.value ?? ""), false);
      break;
    case "cs": {
      if (Array.isArray(actual)) result = (filter.value ?? "").includes(String(actual[0] ?? ""));
      else if (typeof actual === "string") result = actual.includes(String(filter.value ?? ""));
      else result = false;
      break;
    }
    default:
      result = true;
  }
  return negate ? !result : result;
}

function getRelation(parentTable, embedTable) {
  return RELATIONS[`${parentTable}->${embedTable}`] ?? null;
}

function resolveEmbed(row, parentTable, embed, db) {
  const rel = getRelation(parentTable, embed.table);
  const tableRows = db[embed.table] ?? [];
  if (rel) {
    const value = row[rel.local];
    if (value === null || value === undefined) return { rows: [], many: !rel.one };
    if (rel.one) {
      const found = tableRows.find((r) => r[rel.foreign] === value);
      return { rows: found ? [found] : [], many: false };
    }
    return { rows: tableRows.filter((r) => r[rel.foreign] === value), many: true };
  }
  // Generic fallback: parent holds <singular>_id, otherwise child holds parent id.
  const localKey = `${singular(embed.table)}_id`;
  if (localKey in row) {
    const found = tableRows.find((r) => r.id === row[localKey]);
    return { rows: found ? [found] : [], many: false };
  }
  const foreignKey = `${singular(parentTable)}_id`;
  if (tableRows.some((r) => foreignKey in r)) {
    const found = tableRows.filter((r) => r[foreignKey] === row.id);
    return { rows: found, many: true };
  }
  return { rows: [], many: true };
}

function findEmbedItem(items, alias) {
  for (const item of items) {
    if (item.kind !== "embed") continue;
    if (item.alias === alias || item.table === alias) return item;
  }
  return null;
}

function matchColumnOrEmbed(row, table, colPath, filter, items, db) {
  const dot = colPath.indexOf(".");
  if (dot >= 0) {
    const alias = colPath.slice(0, dot);
    const rest = colPath.slice(dot + 1);
    const embed = findEmbedItem(items, alias);
    if (!embed) return false;
    const related = resolveEmbed(row, table, embed, db).rows;
    return related.some((r) => matchColumnOrEmbed(r, embed.table, rest, filter, embed.items, db));
  }
  return matchesSingleFilter(row[colPath] === undefined ? null : row[colPath], filter);
}

function parseOrderParams(orderParams) {
  const clauses = [];
  for (const raw of orderParams) {
    for (const part of splitTopLevel(raw, ",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const tokens = trimmed.split(".");
      const col = tokens[0];
      let asc = true;
      let nulls = null;
      for (let i = 1; i < tokens.length; i++) {
        const t = tokens[i];
        if (t === "asc") asc = true;
        else if (t === "desc") asc = false;
        else if (t === "nullsfirst") nulls = "first";
        else if (t === "nullslast") nulls = "last";
      }
      clauses.push({ col, asc, nulls });
    }
  }
  return clauses;
}

function orderValue(row, table, col, items, db) {
  const nested = /^([A-Za-z0-9_]+)\(([A-Za-z0-9_]+)\)$/.exec(col);
  if (nested) {
    const embed = findEmbedItem(items, nested[1]);
    if (embed) {
      const related = resolveEmbed(row, table, embed, db).rows;
      if (!related.length) return null;
      const v = related[0][nested[2]];
      return v === undefined ? null : v;
    }
    return null;
  }
  const v = row[col];
  return v === undefined ? null : v;
}

function compareForOrder(a, b, asc, nulls) {
  const aNull = a === null || a === undefined;
  const bNull = b === null || b === undefined;
  if (aNull && bNull) return 0;
  if (aNull) {
    const first = nulls ? nulls === "first" : !asc;
    return first ? -1 : 1;
  }
  if (bNull) {
    const first = nulls ? nulls === "first" : !asc;
    return first ? 1 : -1;
  }
  let cmp;
  if (typeof a === "number" && typeof b === "number") cmp = a - b;
  else {
    const sa = String(a);
    const sb = String(b);
    cmp = sa < sb ? -1 : sa > sb ? 1 : 0;
  }
  return asc ? cmp : -cmp;
}

function projectRow(row, table, items, db) {
  if (!items || items.length === 0) return { ...row };
  const hasStar = items.some((it) => it.kind === "star");
  const out = hasStar ? { ...row } : {};
  for (const item of items) {
    if (item.kind === "column") {
      out[item.column] = row[item.column] === undefined ? null : row[item.column];
    } else if (item.kind === "embed") {
      const { rows, many } = resolveEmbed(row, table, item, db);
      const projected = rows.map((r) => projectRow(r, item.table, item.items, db));
      out[item.alias] = many ? projected : projected.length ? projected[0] : null;
    }
  }
  return out;
}

function collectFilters(paramPairs, ignorePrefixes = []) {
  const filters = [];
  for (const [key, value] of paramPairs) {
    if (RESERVED.has(key)) continue;
    if (ignorePrefixes.some((prefix) => key.startsWith(prefix))) continue;
    const parsed = parseFilterValue(value);
    if (!parsed) continue;
    filters.push({ column: key, ...parsed });
  }
  return filters;
}

function runTableQuery({ table, rows, paramPairs, db, ignorePrefixes = [], applyInner = true }) {
  const params = new Map();
  const orderRaw = [];
  for (const [key, value] of paramPairs) {
    if (key === "order") orderRaw.push(value);
  }
  for (const [key, value] of paramPairs) params.set(key, value);
  const selectStr = params.get("select") ?? "*";
  const items = parseSelect(selectStr);
  const filters = collectFilters(paramPairs, ignorePrefixes);

  let filtered = rows;
  if (applyInner && table) {
    const innerItems = items.filter((it) => it.kind === "embed" && it.inner);
    if (innerItems.length) {
      filtered = filtered.filter((row) =>
        innerItems.every((embed) => resolveEmbed(row, table, embed, db).rows.length > 0),
      );
    }
  }
  if (filters.length) {
    filtered = filtered.filter((row) =>
      filters.every((f) => matchColumnOrEmbed(row, table, f.column, f, items, db)),
    );
  }
  const total = filtered.length;
  const orderClauses = parseOrderParams(orderRaw);
  let ordered = filtered;
  if (orderClauses.length) {
    ordered = [...filtered];
    ordered.sort((a, b) => {
      for (const clause of orderClauses) {
        const cmp = compareForOrder(
          orderValue(a, table, clause.col, items, db),
          orderValue(b, table, clause.col, items, db),
          clause.asc,
          clause.nulls,
        );
        if (cmp !== 0) return cmp;
      }
      return 0;
    });
  }
  const offsetRaw = params.get("offset");
  const limitRaw = params.get("limit");
  const offset = offsetRaw != null ? Math.max(0, Number(offsetRaw) || 0) : 0;
  const limit = limitRaw != null ? Math.max(0, Number(limitRaw) || 0) : null;
  const sliced = ordered.slice(offset, limit == null ? undefined : offset + limit);
  const projected = sliced.map((row) => projectRow(row, table, items, db));
  return { rows: projected, total, offset, rawRows: sliced };
}

function makeStorageLookup() {
  const cache = new Map();
  return function readAsset(relativePath) {
    if (cache.has(relativePath)) return cache.get(relativePath);
    const full = path.join(ASSETS_DIR, relativePath);
    const bytes = readFileSync(full);
    const entry = { bytes, contentType: mimeForFile(relativePath) };
    cache.set(relativePath, entry);
    return entry;
  };
}

function livekitModuleSource() {
  return `const TRACK_AUDIO = "audio";
const TRACK_VIDEO = "video";

export const LogLevel = { trace: 0, debug: 1, info: 2, warn: 3, error: 4, silent: 5 };
export function setLogLevel() {}
export const VideoPresets = { h720: { resolution: { width: 1280, height: 720 } } };
export const RoomEvent = {
  ParticipantConnected: "participantConnected",
  ParticipantDisconnected: "participantDisconnected",
  TrackSubscribed: "trackSubscribed",
  TrackUnsubscribed: "trackUnsubscribed",
  TrackMuted: "trackMuted",
  TrackUnmuted: "trackUnmuted",
  ActiveSpeakersChanged: "activeSpeakersChanged",
  Disconnected: "disconnected",
};

function makeTrack(kind, posterUrl) {
  return {
    kind,
    attach(element) {
      if (!element) return Promise.resolve();
      if (kind === TRACK_VIDEO && posterUrl) {
        element.poster = posterUrl;
        element.setAttribute("poster", posterUrl);
        try { element.load && element.load(); } catch {}
      }
      return Promise.resolve();
    },
    detach(element) {
      if (element && element.removeAttribute) element.removeAttribute("poster");
    },
    detachAll() {},
    stop() {},
    setVolume() {},
  };
}

class FakeParticipant {
  constructor(identity, options) {
    const opts = options || {};
    this.identity = identity;
    this._video = opts.videoPoster ? makeTrack(TRACK_VIDEO, "/fake-call-media/" + opts.videoPoster) : null;
    this._audio = opts.audio === false ? null : makeTrack(TRACK_AUDIO, null);
  }
  getTrackPublication(source) {
    if (source === "camera" && this._video) return { track: this._video, kind: "video", isMuted: false };
    if (source === "microphone" && this._audio) return { track: this._audio, kind: "audio", isMuted: false };
    return undefined;
  }
}

export class Room {
  constructor() {
    this.handlers = new Map();
    this.remoteParticipants = new Map();
    this._localPoster = null;
    this._localCamera = null;
    this._localMic = null;
    const self = this;
    this.localParticipant = {
      identity: "",
      async setMicrophoneEnabled(enabled) {
        self._localMic = enabled ? makeTrack(TRACK_AUDIO, null) : null;
        return { audioTrack: self._localMic };
      },
      async setCameraEnabled(enabled) {
        self._localCamera = enabled ? makeTrack(TRACK_VIDEO, self._localPoster) : null;
        return { videoTrack: self._localCamera };
      },
      getTrackPublication(source) {
        if (source === "microphone") return self._localMic ? { track: self._localMic, kind: "audio" } : undefined;
        if (source === "camera") return self._localCamera ? { track: self._localCamera, kind: "video" } : undefined;
        return undefined;
      },
    };
  }
  on(event, cb) {
    const list = this.handlers.get(event) || [];
    list.push(cb);
    this.handlers.set(event, list);
    return this;
  }
  off(event, cb) {
    const list = this.handlers.get(event) || [];
    const index = list.indexOf(cb);
    if (index >= 0) list.splice(index, 1);
    return this;
  }
  emit(event, ...args) {
    for (const cb of (this.handlers.get(event) || []).slice()) {
      try { cb(...args); } catch (error) { console.error(error); }
    }
  }
  async connect(url) {
    const parsed = new URL(url);
    const params = parsed.searchParams;
    const selfId = params.get("self") || "";
    const selfPoster = params.get("selfPoster") || "";
    this.localParticipant.identity = selfId;
    this._localPoster = selfPoster ? "/fake-call-media/" + selfPoster : null;
    const isVideo = params.get("video") === "1";
    const members = (params.get("members") || "").split(",").filter(Boolean);
    for (const entry of members) {
      const [identity, poster] = entry.split("~");
      if (!identity) continue;
      this.remoteParticipants.set(
        identity,
        new FakeParticipant(identity, { videoPoster: isVideo ? poster || null : null, audio: true }),
      );
    }
    const speakers = (params.get("speakers") || "")
      .split(",")
      .filter(Boolean)
      .map((entry) => {
        const [identity, level] = entry.split("~");
        return { identity, audioLevel: Number(level || 0.5) };
      });
    if (speakers.length) {
      setTimeout(() => this.emit("activeSpeakersChanged", speakers), 80);
    }
  }
  async disconnect() {
    this.emit("disconnected");
  }
  async switchActiveDevice() {}
}

export default { Room };
`;
}

export function installMockBackend(context, { baseUrl }) {
  const seeded = createDb();
  const { db } = seeded;
  const readAsset = makeStorageLookup();
  const diagnostics = { warnings: [], requests: 0 };
  const tmpCalls = { seq: 0 };

  const warn = (msg) => {
    if (diagnostics.warnings.length < 80) diagnostics.warnings.push(msg);
  };

  async function fulfillJson(route, body, status = 200, extraHeaders = {}) {
    await route.fulfill({
      status,
      headers: { ...CORS, "content-type": "application/json; charset=utf-8", ...extraHeaders },
      body: body === undefined ? "" : JSON.stringify(body),
    });
  }

  function wantsObject(req) {
    const accept = req.headers().accept ?? "";
    return accept.includes("application/vnd.pgrst.object+json");
  }

  function preferHeader(req) {
    return req.headers().prefer ?? "";
  }

  function pgrstError(route, status, code, message, details = null) {
    return fulfillJson(route, { code, message, details, hint: null }, status);
  }

  function parseBody(req) {
    const raw = req.postData();
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function readQueryPairs(url) {
    const pairs = [];
    for (const [key, value] of url.searchParams.entries()) pairs.push([key, value]);
    return pairs;
  }

  function respondRows(route, req, status, rows, total, offset) {
    const object = wantsObject(req);
    const extra = {};
    const prefer = preferHeader(req);
    if (req.method() === "HEAD" || prefer.includes("count=exact")) {
      const end = rows.length ? offset + rows.length - 1 : 0;
      extra["content-range"] = rows.length
        ? `${offset}-${end}/${total ?? rows.length}`
        : `*/${total ?? 0}`;
    }
    if (status === 204) {
      return route.fulfill({ status: 204, headers: { ...CORS, ...extra }, body: "" });
    }
    if (req.method() === "HEAD") {
      return route.fulfill({ status, headers: { ...CORS, ...extra }, body: "" });
    }
    if (object) {
      if (rows.length === 1) {
        return fulfillJson(route, rows[0], status, extra);
      }
      return pgrstError(
        route,
        406,
        "PGRST116",
        "JSON object requested, multiple (or no) rows returned",
        `Results contain ${rows.length} rows`,
      );
    }
    return fulfillJson(route, rows, status, extra);
  }

  function createCallTempId() {
    tmpCalls.seq += 1;
    return `${String(700 + tmpCalls.seq).padStart(8, "0")}-5555-4555-8555-555555555555`;
  }

  function clearTempCalls() {
    for (let i = db.calls.length - 1; i >= 0; i--) {
      if (db.calls[i]._capture) db.calls.splice(i, 1);
    }
    for (let i = db.call_participants.length - 1; i >= 0; i--) {
      if (db.call_participants[i]._capture) db.call_participants.splice(i, 1);
    }
  }

  function storageSignResponse(rest) {
    return { signedURL: `/object/sign/${rest}?token=demo` };
  }

  function handleStorageGet(bucket, objectPath) {
    let decodedPath = objectPath;
    try {
      decodedPath = decodeURIComponent(objectPath);
    } catch {
      /* keep raw */
    }
    let rel = null;
    let _kind = null;
    if (bucket === "avatars") {
      rel = AVATAR_FILES[decodedPath] ?? null;
      _kind = rel;
    } else {
      rel = MEDIA_FILES[decodedPath] ?? null;
      if (rel === "@wav") return { bytes: WAV_BYTES, contentType: "audio/wav" };
      _kind = rel;
    }
    if (!rel) {
      warn(`storage miss: ${bucket}/${decodedPath}`);
      return null;
    }
    try {
      return readAsset(rel);
    } catch (error) {
      warn(`asset read failed ${rel}: ${error.message}`);
      return null;
    }
  }

  function handleRpc(name, args, _req, _url) {
    const me = IDS.me;
    const argArray = (v) => {
      if (Array.isArray(v)) return v;
      if (typeof v === "string" && v.startsWith("{") && v.endsWith("}")) {
        return v.slice(1, -1).split(",").filter(Boolean);
      }
      return v == null ? [] : [v];
    };
    const _argNum = (v, fallback = 0) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : fallback;
    };
    switch (name) {
      case "read_profiles_visible": {
        let rows = db.profiles;
        if (args.p_ids !== undefined) {
          const ids = new Set(argArray(args.p_ids));
          rows = rows.filter((p) => ids.has(p.id));
        }
        if (args.p_username) {
          rows = rows.filter((p) => p.username === args.p_username);
        }
        if (args.p_query) {
          const q = String(args.p_query).toLowerCase();
          rows = rows.filter(
            (p) =>
              p.username.toLowerCase().includes(q) ||
              (p.display_name ?? "").toLowerCase().includes(q),
          );
        }
        if (args.p_exclude_self === true || args.p_exclude_self === "true") {
          rows = rows.filter((p) => p.id !== me);
        }
        return rows.map((p) => ({ ...p, avatar_initials: null }));
      }
      case "read_channels_public": {
        let rows = db.channels.map(({ owner_id, ...rest }) => rest);
        if (args.p_ids !== undefined) {
          const ids = new Set(argArray(args.p_ids));
          rows = rows.filter((c) => ids.has(c.id));
        }
        if (args.p_slug) rows = rows.filter((c) => c.slug === args.p_slug);
        return rows;
      }
      case "read_channel_invitations_sent":
        return [];
      case "get_channel_viewer_context":
        return { viewer_role: null, following: false };
      case "get_channel_staff":
        return [];
      case "get_chat_messages": {
        const chatId = args.p_chat_id;
        let rows = db.messages.filter((m) => m.chat_id === chatId);
        rows = [...rows].sort(
          (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
        );
        if (args.p_before_at) {
          rows = rows.filter(
            (m) =>
              m.created_at < args.p_before_at ||
              (m.created_at === args.p_before_at && m.id < args.p_before_id),
          );
        }
        return rows.slice(0, 50);
      }
      case "get_channel_messages": {
        const channelId = args.p_channel_id;
        let rows = db.messages.filter((m) => m.channel_id === channelId);
        rows = [...rows].sort(
          (a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
        );
        if (args.p_before_at) {
          rows = rows.filter(
            (m) =>
              m.created_at < args.p_before_at ||
              (m.created_at === args.p_before_at && m.id < args.p_before_id),
          );
        }
        return rows.slice(0, 50);
      }
      case "get_story_viewers":
        return [];
      case "mark_story_viewed":
        return null;
      case "answerable_incoming_calls":
        return [];
      case "active_call_in_chat": {
        const rows = db.calls
          .filter(
            (c) =>
              c.chat_id === args.p_chat_id && (c.status === "ringing" || c.status === "answered"),
          )
          .map((c) => ({
            id: c.id,
            type: c.type,
            status: c.status,
            joined_count: db.call_participants.filter(
              (p) => p.call_id === c.id && (p.state === "joined" || p.state === "left"),
            ).length,
          }));
        return rows;
      }
      case "start_call": {
        clearTempCalls();
        const id = createCallTempId();
        const now = Date.now();
        db.calls.push({
          id,
          chat_id: args.p_chat_id,
          type: args.p_type === "video" ? "video" : "voice",
          status: "answered",
          started_at: new Date(now - 15000).toISOString(),
          answered_at: new Date(now - 13000).toISOString(),
          ended_at: null,
          duration_seconds: null,
          decline_reason: null,
          ended_reason: null,
          initiator_id: me,
          livekit_room_name: `room-${id}`,
          _capture: true,
        });
        return id;
      }
      case "join_call":
      case "leave_call":
      case "decline_call":
      case "heartbeat_call":
      case "mark_call_video":
        return null;
      case "get_my_storage_usage": {
        return db.file_uploads
          .filter((u) => u.uploader_id === me && u.status === "completed")
          .reduce((sum, u) => sum + (u.size_bytes ?? 0), 0);
      }
      case "own_upload_is_referenced":
        return false;
      case "mark_chat_as_read":
      case "mark_chat_as_unread":
      case "set_message_reaction":
      case "set_message_pin":
        return null;
      case "read_message_media_public": {
        const ids = new Set(argArray(args.p_ids));
        return db.file_uploads
          .filter((u) => ids.has(u.id))
          .map((u) => ({
            id: u.id,
            bucket: u.bucket,
            path: u.path,
            mime_type: u.mime_type,
            original_filename: u.original_filename,
            size_bytes: u.size_bytes,
            width: u.width,
            height: u.height,
            duration_seconds: u.duration_seconds,
            status: u.status,
            created_at: u.created_at,
            completed_at: u.completed_at,
          }));
      }
      case "follow_channel": {
        const channelId = args.p_channel_id;
        if (
          channelId &&
          !db.channel_followers.some((f) => f.channel_id === channelId && f.user_id === me)
        ) {
          const now = new Date().toISOString();
          db.channel_followers.push({
            channel_id: channelId,
            user_id: me,
            followed_at: now,
            last_read_at: now,
            muted_until: null,
          });
          const ch = db.channels.find((c) => c.id === channelId);
          if (ch) ch.follower_count = (ch.follower_count ?? 0) + 1;
        }
        return null;
      }
      case "unfollow_channel": {
        const channelId = args.p_channel_id;
        const idx = db.channel_followers.findIndex(
          (f) => f.channel_id === channelId && f.user_id === me,
        );
        if (idx >= 0) {
          db.channel_followers.splice(idx, 1);
          const ch = db.channels.find((c) => c.id === channelId);
          if (ch) ch.follower_count = Math.max(0, (ch.follower_count ?? 1) - 1);
        }
        return null;
      }
      default:
        return null;
    }
  }

  function _handleTableRequest(table, method, url, req) {
    return { table, method, url, req };
  }

  async function handleSupabase(route) {
    const req = route.request();
    const method = req.method();
    diagnostics.requests += 1;
    if (method === "OPTIONS") {
      const requested = req.headers()["access-control-request-headers"];
      return route.fulfill({
        status: 204,
        headers: {
          ...CORS,
          "access-control-allow-headers": requested || "*",
        },
        body: "",
      });
    }
    const url = new URL(req.url());
    const p = url.pathname;

    // ---- Auth user ----
    if (p === "/auth/v1/user" || p.endsWith("/auth/v1/user")) {
      return fulfillJson(route, {
        id: IDS.me,
        aud: "authenticated",
        role: "authenticated",
        email: "jordi@example.test",
        email_confirmed_at: "2025-08-01T10:00:00.000Z",
        phone: "",
        confirmed_at: "2025-08-01T10:00:00.000Z",
        last_sign_in_at: new Date().toISOString(),
        app_metadata: { provider: "email", providers: ["email"] },
        user_metadata: {},
        identities: [],
        created_at: "2025-08-01T10:00:00.000Z",
        updated_at: new Date().toISOString(),
        is_anonymous: false,
        factors: [
          {
            id: "factor-totp-1",
            friendly_name: "Authenticator app",
            factor_type: "totp",
            status: "verified",
            created_at: "2026-01-02T10:00:00.000Z",
            updated_at: "2026-01-02T10:00:00.000Z",
          },
        ],
      });
    }

    // ---- Storage ----
    if (p.includes("/storage/v1/object/sign/")) {
      const rest = p.slice(
        p.indexOf("/storage/v1/object/sign/") + "/storage/v1/object/sign/".length,
      );
      if (method === "POST") {
        return fulfillJson(route, storageSignResponse(rest));
      }
      const decoded = decodeURIComponent(rest);
      const slash = decoded.indexOf("/");
      const bucket = slash >= 0 ? decoded.slice(0, slash) : decoded;
      const objectPath = slash >= 0 ? decoded.slice(slash + 1) : "";
      const asset = handleStorageGet(bucket, objectPath);
      if (!asset) return route.fulfill({ status: 404, headers: CORS, body: "not found" });
      return route.fulfill({
        status: 200,
        headers: {
          ...CORS,
          "content-type": asset.contentType,
          "cache-control": "public, max-age=3600",
        },
        body: asset.bytes,
      });
    }
    if (p.includes("/object/sign/")) {
      const rest = p.slice(p.indexOf("/object/sign/") + "/object/sign/".length);
      const decoded = decodeURIComponent(rest);
      const slash = decoded.indexOf("/");
      const bucket = slash >= 0 ? decoded.slice(0, slash) : decoded;
      const objectPath = slash >= 0 ? decoded.slice(slash + 1) : "";
      const asset = handleStorageGet(bucket, objectPath);
      if (!asset) return route.fulfill({ status: 404, headers: CORS, body: "not found" });
      return route.fulfill({
        status: 200,
        headers: { ...CORS, "content-type": asset.contentType },
        body: asset.bytes,
      });
    }
    if (p.includes("/storage/v1/object/")) {
      const key = p.slice(p.indexOf("/storage/v1/object/") + "/storage/v1/object/".length);
      if (method === "POST" || method === "PUT") {
        return fulfillJson(route, { Key: key });
      }
      if (method === "DELETE") return fulfillJson(route, []);
      return route.fulfill({ status: 200, headers: CORS, body: "" });
    }

    // ---- Edge functions ----
    if (p.includes("/functions/v1/livekit-token")) {
      const body = parseBody(req) ?? {};
      const call = db.calls.find((c) => c.id === body.call_id);
      if (!call) return pgrstError(route, 404, "P0002", "call not found");
      const chat = db.chats.find((c) => c.id === call.chat_id);
      const members = db.chat_members
        .filter((m) => m.chat_id === call.chat_id)
        .map((m) => m.user_id);
      const remotes = members.filter((id) => id !== IDS.me);
      const isVideo = call.type === "video" || chat?.name === "Familia";
      const params = new URLSearchParams();
      params.set("self", IDS.me);
      params.set("selfPoster", seeded.profileById.get(IDS.me)?.avatar_url ?? "");
      params.set("video", isVideo ? "1" : "0");
      if (isVideo) {
        params.set(
          "members",
          remotes.map((id) => `${id}~${seeded.profileById.get(id)?.avatar_url ?? ""}`).join(","),
        );
      } else {
        params.set("members", remotes.join(","));
        params.set(
          "speakers",
          remotes
            .slice(0, 2)
            .map((id, i) => `${id}~${i === 0 ? 0.75 : 0.42}`)
            .join(","),
        );
      }
      return fulfillJson(route, {
        token: "fake-livekit-token",
        url: `wss://fake.livekit/room?${params.toString()}`,
        room: call.livekit_room_name,
      });
    }
    if (p.includes("/functions/v1/sign-channel-media")) {
      const body = parseBody(req) ?? {};
      return fulfillJson(route, {
        signedUrl: `${baseUrl}/fake-channel-media/${encodeURIComponent(String(body.uploadId ?? body.channelId ?? "media"))}`,
      });
    }

    // ---- REST ----
    if (p.startsWith("/rest/v1/rpc/")) {
      const name = decodeURIComponent(p.slice("/rest/v1/rpc/".length));
      const pairs = readQueryPairs(url);
      let args = {};
      if (method === "GET") {
        for (const [key, value] of pairs) {
          if (!key.startsWith("p_")) continue;
          if (value.startsWith("{") && value.endsWith("}")) args[key] = argArrayForRpc(value);
          else args[key] = value;
        }
      } else {
        args = parseBody(req) ?? {};
      }
      let result;
      try {
        result = handleRpc(name, args, req, url);
      } catch (error) {
        warn(`rpc ${name} failed: ${error.stack || error.message}`);
        return pgrstError(route, 500, "XX000", error.message);
      }
      if (Array.isArray(result)) {
        try {
          const query = runTableQuery({
            table: "",
            rows: result,
            paramPairs: pairs,
            db,
            ignorePrefixes: ["p_"],
            applyInner: false,
          });
          return respondRows(route, req, 200, query.rows, query.total, query.offset);
        } catch (error) {
          warn(`rpc ${name} post-query failed: ${error.stack || error.message}`);
          return pgrstError(route, 500, "XX000", error.message);
        }
      }
      return fulfillJson(route, result === undefined ? null : result);
    }

    if (p.startsWith("/rest/v1/")) {
      const table = decodeURIComponent(p.slice("/rest/v1/".length));
      const pairs = readQueryPairs(url);
      const rows = db[table] ?? [];
      const body =
        method === "POST" || method === "PATCH" || method === "PUT" ? parseBody(req) : null;
      try {
        if (method === "GET" || method === "HEAD") {
          if (table === "user_settings" && rows.length) {
            const theme = req.headers()["x-shot-theme"];
            const accent = req.headers()["x-shot-accent"];
            const language = req.headers()["x-shot-lang"];
            const override = { ...rows[0] };
            if (theme) override.theme = theme;
            if (accent) override.accent = accent;
            if (language) override.language = language;
            const query = runTableQuery({
              table,
              rows: [override],
              paramPairs: pairs,
              db,
            });
            return respondRows(route, req, 200, query.rows, query.total, query.offset);
          }
          const query = runTableQuery({ table, rows, paramPairs: pairs, db });
          let outRows = query.rows;
          // Community chats are reached through Communities, not the main chat list.
          const selectParam = url.searchParams.get("select") ?? "";
          const hasCommunityFilter = url.searchParams.has("chat.community_id");
          if (
            table === "chat_members" &&
            selectParam.includes("chat:chats") &&
            !hasCommunityFilter
          ) {
            outRows = outRows.filter((row) => row.chat?.type !== "community_chat");
          }
          return respondRows(route, req, 200, outRows, outRows.length, query.offset);
        }
        if (method === "POST") {
          const inputRows = Array.isArray(body) ? body : body ? [body] : [{}];
          const prefer = preferHeader(req);
          const mergeDuplicates = prefer.includes("resolution=merge-duplicates");
          const conflictCols = (url.searchParams.get("on_conflict") ?? "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          const inserted = [];
          for (const input of inputRows) {
            const row = { ...input };
            if (!NO_ID_TABLES.has(table) && row.id === undefined) row.id = crypto.randomUUID();
            if (HAS_CREATED_AT.has(table) && row.created_at === undefined) {
              row.created_at = new Date().toISOString();
            }
            if (mergeDuplicates) {
              const keys = conflictCols.length ? conflictCols : ["id"];
              const existing = rows.find((r) => keys.every((k) => r[k] === row[k]));
              if (existing) {
                Object.assign(existing, row);
                inserted.push(existing);
                continue;
              }
            }
            rows.push(row);
            inserted.push(row);
          }
          const selectParam = url.searchParams.get("select");
          const representation =
            prefer.includes("return=representation") || selectParam !== null || wantsObject(req);
          const items = parseSelect(selectParam ?? "*");
          const projected = inserted.map((r) => projectRow(r, table, items, db));
          if (!representation) {
            return route.fulfill({ status: 201, headers: CORS, body: "" });
          }
          return respondRows(route, req, 201, projected, projected.length, 0);
        }
        if (method === "PATCH") {
          const query = runTableQuery({ table, rows, paramPairs: pairs, db });
          const patch = body && typeof body === "object" && !Array.isArray(body) ? body : {};
          const skipMutation =
            table === "channel_followers" &&
            Object.keys(patch).length === 1 &&
            Object.hasOwn(patch, "last_read_at");
          if (!skipMutation) {
            for (const row of query.rawRows) Object.assign(row, patch);
          }
          const prefer = preferHeader(req);
          const selectParam = url.searchParams.get("select");
          const representation =
            prefer.includes("return=representation") || selectParam !== null || wantsObject(req);
          if (!representation) {
            return route.fulfill({ status: 204, headers: CORS, body: "" });
          }
          const items = parseSelect(selectParam ?? "*");
          const projected = query.rawRows.map((r) => projectRow(r, table, items, db));
          return respondRows(route, req, 200, projected, projected.length, 0);
        }
        if (method === "DELETE") {
          const query = runTableQuery({ table, rows, paramPairs: pairs, db });
          const removedSet = new Set(query.rawRows);
          for (let i = rows.length - 1; i >= 0; i--) {
            if (removedSet.has(rows[i])) rows.splice(i, 1);
          }
          const prefer = preferHeader(req);
          const selectParam = url.searchParams.get("select");
          const representation =
            prefer.includes("return=representation") || selectParam !== null || wantsObject(req);
          if (!representation) {
            return route.fulfill({ status: 204, headers: CORS, body: "" });
          }
          const items = parseSelect(selectParam ?? "*");
          const projected = query.rawRows.map((r) => projectRow(r, table, items, db));
          return respondRows(route, req, 200, projected, projected.length, 0);
        }
        return fulfillJson(route, []);
      } catch (error) {
        warn(`table ${table} ${method} failed: ${error.stack || error.message}`);
        return pgrstError(route, 500, "XX000", error.message);
      }
    }

    return fulfillJson(route, []);
  }

  function argArrayForRpc(value) {
    if (Array.isArray(value)) return value;
    if (typeof value === "string" && value.startsWith("{") && value.endsWith("}")) {
      return value
        .slice(1, -1)
        .split(",")
        .filter(Boolean)
        .map((v) => (v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v));
    }
    return value;
  }

  // ---- Vite-origin routes ----
  const fakeCallMediaRoute = async (route) => {
    const url = new URL(route.request().url());
    const name = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    const rel = AVATAR_FILES[name] ?? null;
    if (!rel) {
      warn(`fake-call-media miss: ${name}`);
      return route.fulfill({ status: 404, body: "not found" });
    }
    const asset = readAsset(rel);
    return route.fulfill({
      status: 200,
      headers: { "content-type": asset.contentType, "cache-control": "public, max-age=3600" },
      body: asset.bytes,
    });
  };

  const fakeChannelMediaRoute = async (route) => {
    const url = new URL(route.request().url());
    const key = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    const upload = db.file_uploads.find((u) => u.id === key);
    if (upload) {
      const asset = handleStorageGet(upload.bucket, upload.path);
      if (asset) {
        return route.fulfill({
          status: 200,
          headers: { "content-type": asset.contentType },
          body: asset.bytes,
        });
      }
    }
    return route.fulfill({ status: 404, body: "not found" });
  };

  const soundsRoute = async (route) => {
    return route.fulfill({
      status: 200,
      headers: { "content-type": "audio/wav", ...CORS },
      body: WAV_BYTES.subarray(0, 44 + 1600),
    });
  };

  const livekitRoute = async (route) => {
    return route.fulfill({
      status: 200,
      headers: { "content-type": "application/javascript; charset=utf-8", ...CORS },
      body: livekitModuleSource(),
    });
  };

  const authRoute = async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "POST,OPTIONS",
          "access-control-allow-headers": "*",
        },
        body: "",
      });
    }
    const url = new URL(req.url());
    const operation = url.pathname.split("/").filter(Boolean).pop() ?? "refresh";
    const body = parseBody(req) ?? {};
    const respond = (payload) =>
      route.fulfill({
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8", ...CORS },
        body: JSON.stringify(payload),
      });
    if (operation === "refresh") {
      const payloadJwt = [
        Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
        Buffer.from(
          JSON.stringify({
            sub: IDS.me,
            aal: "aal2",
            exp: Math.floor(Date.now() / 1000) + 3600,
          }),
        ).toString("base64url"),
        "signature",
      ].join(".");
      const payload = {
        accessToken: payloadJwt,
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        user: { id: IDS.me, email: "jordi@example.test" },
        aal: "aal2",
        mfaRequired: false,
        mfaChallengeId: null,
        factorId: null,
      };
      if (body.action === "enroll") {
        payload.enrollment = {
          id: "factor-totp-enroll",
          totp: {
            qr_code:
              "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><rect width='160' height='160' fill='#fff'/><rect x='20' y='20' width='40' height='40' fill='#000'/></svg>",
            secret: "JBSWY3DPEHPK3PXP",
            uri: "otpauth://totp/SilverChat:jordi?secret=JBSWY3DPEHPK3PXP",
          },
        };
      }
      return respond(payload);
    }
    if (operation === "logout" || operation === "logout-all") {
      return respond({ ok: true });
    }
    if (operation === "revoke-device") {
      const deviceId = body.device_id;
      const device = db.devices.find((d) => d.id === deviceId);
      if (device) device.revoked_at = new Date().toISOString();
      return respond({ ok: true });
    }
    return respond({ ok: true, success: true });
  };

  const realtimeSetup = async (socket) => {
    socket.onMessage((raw) => {
      let decoded;
      try {
        decoded = JSON.parse(String(raw));
      } catch {
        return;
      }
      const messages =
        Array.isArray(decoded) &&
        decoded.length === 5 &&
        typeof decoded[2] === "string" &&
        typeof decoded[3] === "string"
          ? [
              {
                join_ref: decoded[0],
                ref: decoded[1],
                topic: decoded[2],
                event: decoded[3],
                payload: decoded[4],
              },
            ]
          : Array.isArray(decoded)
            ? decoded
            : [decoded];
      for (const msg of messages) {
        if (!msg || typeof msg !== "object") continue;
        if (msg.event === "phx_reply") continue;
        const joinConfig = (msg.payload?.config?.postgres_changes ?? []).map((c, i) => ({
          ...c,
          id: i + 1,
        }));
        try {
          // Supabase's realtime serializer expects the Phoenix array tuple form.
          socket.send(
            JSON.stringify([
              msg.join_ref ?? null,
              msg.ref ?? null,
              msg.topic,
              "phx_reply",
              {
                status: "ok",
                response: msg.event === "phx_join" ? { postgres_changes: joinConfig } : {},
              },
            ]),
          );
        } catch {
          /* socket already closed */
        }
      }
    });
  };

  // Register routes. A single handler owns the Supabase origin so storage,
  // auth, REST, RPC and edge functions can never shadow each other.
  context.route("https://supabase.test/**", async (route) => {
    try {
      await handleSupabase(route);
    } catch (error) {
      warn(`unhandled route error: ${error.stack || error.message}`);
      try {
        await route.fulfill({
          status: 500,
          headers: CORS,
          body: JSON.stringify({ message: error.message }),
        });
      } catch {
        /* already fulfilled */
      }
    }
  });
  context.route("**/api/auth/**", async (route) => {
    try {
      await authRoute(route);
    } catch (error) {
      warn(`auth route error: ${error.message}`);
      try {
        await route.fulfill({ status: 500, body: JSON.stringify({ error: "mock" }) });
      } catch {
        /* ignore */
      }
    }
  });
  // CallAvatar renders avatar_url directly (the production rows carry a displayable
  // URL), so resolve raw avatar filenames requested from the dev-server origin.
  const directAvatarNames = new Set(Object.keys(AVATAR_FILES));
  const directAvatarPredicate = (url) => {
    if (url.origin !== new URL(baseUrl).origin) return false;
    let name = url.pathname.slice(1);
    try {
      name = decodeURIComponent(name);
    } catch {
      /* keep raw */
    }
    return directAvatarNames.has(name);
  };
  const directAvatarRoute = async (route) => {
    const url = new URL(route.request().url());
    let name = url.pathname.slice(1);
    try {
      name = decodeURIComponent(name);
    } catch {
      /* keep raw */
    }
    const rel = AVATAR_FILES[name];
    if (!rel) return route.fulfill({ status: 404, body: "not found" });
    const asset = readAsset(rel);
    return route.fulfill({
      status: 200,
      headers: { "content-type": asset.contentType, "cache-control": "public, max-age=3600" },
      body: asset.bytes,
    });
  };
  context.route(directAvatarPredicate, directAvatarRoute);
  context.route("**/fake-call-media/**", fakeCallMediaRoute);
  context.route("**/fake-channel-media/**", fakeChannelMediaRoute);
  context.route("**/sounds/*.mp3", soundsRoute);
  context.route("**/livekit-client.js*", livekitRoute);
  context.routeWebSocket("**/realtime/v1/websocket**", (socket) => {
    void realtimeSetup(socket);
  });

  return {
    db,
    diagnostics,
    resetTempCalls: clearTempCalls,
    messageIds: seeded.MESSAGE_IDS,
    FIXED_DEVICE_ID,
  };
}

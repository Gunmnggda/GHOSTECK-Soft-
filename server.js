// ../proj/server.ts
import "dotenv/config";
import crypto2 from "crypto";
import fs2 from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import pino from "pino";
import { createRequire } from "module";

// ../proj/server/sessionAccess.ts
import crypto from "crypto";
import fs from "fs";
var SESSION_ID_PATTERN = /^XEN-[a-f0-9]{48}$/i;
var TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
function createEmptyStore() {
  return { version: 1, sessions: {} };
}
function validSessionId(sessionId) {
  return typeof sessionId === "string" && SESSION_ID_PATTERN.test(sessionId);
}
function parseBool(value) {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1") return true;
  if (value === 0 || value === "0") return false;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return Boolean(value);
}
function loadStore(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.sessions || typeof parsed.sessions !== "object" || Array.isArray(parsed.sessions)) {
      return createEmptyStore();
    }
    const cleanSessions = {};
    for (const [sid, record] of Object.entries(parsed.sessions)) {
      if (validSessionId(sid) && record && typeof record.tokenHash === "string" && /^[a-f0-9]{64}$/.test(record.tokenHash)) {
        cleanSessions[sid] = {
          name: typeof record.name === "string" ? record.name.slice(0, 60) : "GhosteckSoft",
          tokenHash: record.tokenHash,
          createdAt: typeof record.createdAt === "string" ? record.createdAt : (/* @__PURE__ */ new Date()).toISOString(),
          ownerOnly: parseBool(record.ownerOnly),
          restricted: parseBool(record.restricted)
        };
      }
    }
    return {
      version: 1,
      adminPinHash: typeof parsed.adminPinHash === "string" ? parsed.adminPinHash : void 0,
      sessions: cleanSessions
    };
  } catch (err) {
    if (err?.code === "ENOENT") {
      return createEmptyStore();
    }
    return createEmptyStore();
  }
}
function saveStore(filePath, store2) {
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  const contents = JSON.stringify(store2, null, 2);
  let fd;
  try {
    fd = fs.openSync(temporaryPath, "w", 384);
    fs.writeFileSync(fd, contents, "utf8");
    try {
      fs.fsyncSync(fd);
    } catch {
    }
    fs.closeSync(fd);
    fd = void 0;
    fs.renameSync(temporaryPath, filePath);
    try {
      fs.chmodSync(filePath, 384);
    } catch {
    }
  } catch (error) {
    if (fd !== void 0) {
      try {
        fs.closeSync(fd);
      } catch {
      }
    }
    try {
      fs.unlinkSync(temporaryPath);
    } catch {
    }
    try {
      fs.writeFileSync(filePath, contents, "utf8");
      try {
        fs.chmodSync(filePath, 384);
      } catch {
      }
      return;
    } catch {
      throw error;
    }
  }
}
function createSessionCredentials(store2, name) {
  let sessionId;
  do {
    sessionId = `XEN-${crypto.randomBytes(24).toString("hex")}`;
  } while (store2.sessions[sessionId]);
  const sessionToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(sessionToken).digest("hex");
  store2.sessions = {
    [sessionId]: {
      name: name.trim().slice(0, 60),
      tokenHash,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      ownerOnly: false,
      restricted: false
    }
  };
  return { sessionId, sessionToken };
}
function verifySessionToken(store2, sessionId, sessionToken) {
  if (!validSessionId(sessionId) || typeof sessionToken !== "string" || !TOKEN_PATTERN.test(sessionToken)) {
    return false;
  }
  const record = store2.sessions[sessionId];
  if (!record || typeof record.tokenHash !== "string" || !/^[a-f0-9]{64}$/.test(record.tokenHash)) {
    return false;
  }
  const expected = Buffer.from(record.tokenHash, "hex");
  const supplied = crypto.createHash("sha256").update(sessionToken).digest();
  return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}
function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPinHash(pin, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, "hex");
  const supplied = crypto.scryptSync(pin, salt, 64);
  return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}
function timingSafeStringEqual(a, b) {
  const da = crypto.createHash("sha256").update(a).digest();
  const db = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(da, db);
}

// ../proj/server.ts
var baileys = createRequire(import.meta.url)("@aldy11/baileys");
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var makeWASocket = baileys.makeWASocket || baileys.default;
var baileysAny = baileys;
var {
  useMultiFileAuthState,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  DisconnectReason,
  Browsers
} = baileys;
var getContentType = baileysAny.getContentType;
var isJidBroadcast = baileysAny.isJidBroadcast;
var isJidStatusBroadcast = baileysAny.isJidStatusBroadcast;
var AUTH_DIR = path.resolve(__dirname, "auth");
var SESSION_STORE_FILE = path.resolve(__dirname, "session-store.json");
var PORT = Number(process.env.PORT || process.env.SERVER_PORT || 3e3);
var CACHE_TTL_MS = 24 * 60 * 60 * 1e3;
var CACHE_MAX = 500;
var DOWNLOAD_TIMEOUT_MS = 12e3;
var PENDING_WAIT_MS = 9e3;
var ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1e3;
var viewOnceCache = /* @__PURE__ */ new Map();
var pendingDownloads = /* @__PURE__ */ new Map();
var messageStore = /* @__PURE__ */ new Map();
var messageArchive = /* @__PURE__ */ new Map();
var deletedByChat = /* @__PURE__ */ new Map();
var sseClients = /* @__PURE__ */ new Set();
var sessionLogs = [];
var adminTokens = /* @__PURE__ */ new Map();
var activeSocket = null;
var reconnectTimer = null;
var cachedVersion = null;
var botState = {
  connected: false,
  registered: false,
  pairing: false,
  connection: "close",
  pairingMode: null,
  lastQr: null,
  lastPairingCode: null,
  phone: null,
  userId: null,
  statusText: "Offline",
  lastError: null
};
var store = loadStore(SESSION_STORE_FILE);
var pairingCodeWaiters = [];
function getActiveSessionId() {
  const keys = Object.keys(store.sessions);
  return keys.length > 0 ? keys[0] : null;
}
function getActiveSessionRecord() {
  const sid = getActiveSessionId();
  return sid ? store.sessions[sid] : null;
}
process.on("unhandledRejection", (err) => {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("bad-request") || msg.includes("Internal Server Error") || msg.includes("Connection Closed") || msg.includes("Timed Out") || msg.includes("timeout:")) {
    console.warn("[guard]", msg);
    return;
  }
  console.error("[unhandledRejection]", err);
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err?.message || err);
});
function withTimeout(promise, ms, label) {
  let t;
  const timeout = new Promise((_, rej) => {
    t = setTimeout(() => rej(new Error("timeout:" + label)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
}
function normPhone(input) {
  const digits = String(input || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  return digits;
}
function hasRegisteredCreds() {
  try {
    const p = path.join(AUTH_DIR, "creds.json");
    if (!fs2.existsSync(p)) return false;
    const creds = JSON.parse(fs2.readFileSync(p, "utf8"));
    return Boolean(creds?.registered || creds?.me?.id);
  } catch {
    return false;
  }
}
function maskPhone(phone) {
  if (!phone) return null;
  const clean = phone.replace(/\D/g, "");
  if (clean.length <= 6) return clean;
  return `${clean.slice(0, 4)}\u2022\u2022\u2022\u2022${clean.slice(-3)}`;
}
function pushLog(line, type = "info") {
  const now = Date.now();
  const d = new Date(now);
  const time = d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
  const msg = String(line);
  const entry = { t: now, time, msg, line: msg, type };
  sessionLogs.push(entry);
  if (sessionLogs.length > 300) sessionLogs.shift();
  broadcastSSE("log", entry);
  console.log(msg);
}
function buildClientStatus() {
  const sid = getActiveSessionId();
  const rec = getActiveSessionRecord();
  return {
    registered: botState.registered || hasRegisteredCreds(),
    connected: botState.connected,
    pairing: botState.pairing,
    connection: botState.connection,
    pairingMode: botState.pairingMode,
    status: botState.statusText,
    statusText: botState.statusText,
    phone: botState.phone,
    userId: botState.userId,
    pairingCode: botState.lastPairingCode,
    qr: botState.lastQr,
    hasQr: Boolean(botState.lastQr),
    lastError: botState.lastError,
    ownerOnly: Boolean(rec?.ownerOnly),
    restricted: Boolean(rec?.restricted),
    brand: "GhosteckSoft",
    sessionId: sid,
    sessionName: rec?.name || null
  };
}
function broadcastSSE(event, data) {
  const payload = `event: ${event}
data: ${JSON.stringify(data)}

`;
  for (const res of sseClients) {
    if (res.destroyed || res.writableEnded) {
      sseClients.delete(res);
      continue;
    }
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}
function setBotStatus(patch) {
  Object.assign(botState, patch);
  broadcastSSE("status", buildClientStatus());
}
function cacheSet(id, entry) {
  if (viewOnceCache.size >= CACHE_MAX) {
    const oldest = viewOnceCache.keys().next().value;
    if (oldest) viewOnceCache.delete(oldest);
  }
  viewOnceCache.set(id, { ...entry, ts: Date.now() });
}
function pruneCache() {
  const now = Date.now();
  for (const [id, e] of viewOnceCache) {
    if (now - e.ts > CACHE_TTL_MS) viewOnceCache.delete(id);
  }
  let archiveBuffers = 0;
  for (const [id, arch] of messageArchive) {
    if (now - arch.ts > 6 * 60 * 60 * 1e3) {
      messageArchive.delete(id);
      continue;
    }
    if (arch.buffer) {
      archiveBuffers++;
      if (now - arch.ts > 30 * 60 * 1e3 || archiveBuffers > 40) {
        arch.buffer = null;
      }
    }
  }
  for (const list of deletedByChat.values()) {
    for (const item of list) {
      if (item.buffer && now - item.ts > 2 * 60 * 60 * 1e3) {
        item.buffer = null;
      }
    }
  }
  for (const [tok, exp] of adminTokens) {
    if (!exp || exp < now) adminTokens.delete(tok);
  }
}
function storeMessage(msg) {
  if (!msg?.key?.id || !msg.message) return;
  if (messageStore.size >= 2e3) {
    const oldest = messageStore.keys().next().value;
    if (oldest) messageStore.delete(oldest);
  }
  messageStore.set(msg.key.id, msg.message);
}
function formatWaktuID(ts) {
  try {
    return new Date(ts).toLocaleString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
  } catch {
    return String(ts);
  }
}
function getInnerMessage(msg) {
  let m = msg?.message;
  if (!m) return null;
  for (let i = 0; i < 5; i++) {
    const wrapped = m.viewOnceMessage?.message || m.viewOnceMessageV2?.message || m.viewOnceMessageV2Extension?.message || m.ephemeralMessage?.message || m.documentWithCaptionMessage?.message;
    if (!wrapped) break;
    m = wrapped;
  }
  return m;
}
function getText(msg) {
  const inner = getInnerMessage(msg);
  if (!inner) return "";
  const type = getContentType(inner);
  if (!type) return "";
  const c = inner[type];
  if (type === "conversation") return typeof c === "string" ? c : "";
  if (type === "extendedTextMessage") return c?.text || "";
  return c?.caption || "";
}
function archiveIncomingMessage(msg) {
  try {
    if (!msg?.key?.id || msg.key.fromMe) return;
    const id = msg.key.id;
    const chatJid = msg.key.remoteJid;
    if (!chatJid || isJidBroadcast(chatJid) || isJidStatusBroadcast(chatJid)) return;
    const text = getText(msg) || "";
    const inner = getInnerMessage(msg);
    const type = inner ? getContentType(inner) : null;
    let mediaType = null;
    let mimetype = null;
    let caption = "";
    if (type === "imageMessage") {
      mediaType = "image";
      mimetype = inner?.[type]?.mimetype || null;
      caption = inner?.[type]?.caption || "";
    } else if (type === "videoMessage") {
      mediaType = "video";
      mimetype = inner?.[type]?.mimetype || null;
      caption = inner?.[type]?.caption || "";
    } else if (type === "audioMessage") {
      mediaType = "audio";
      mimetype = inner?.[type]?.mimetype || null;
    } else if (type === "documentMessage") {
      mediaType = "document";
      mimetype = inner?.[type]?.mimetype || null;
      caption = inner?.[type]?.fileName || "";
    } else if (type === "stickerMessage") {
      mediaType = "sticker";
      mimetype = inner?.[type]?.mimetype || null;
    }
    if (messageArchive.size >= 1500) {
      const oldest = messageArchive.keys().next().value;
      if (oldest) messageArchive.delete(oldest);
    }
    messageArchive.set(id, {
      text: text || caption || "",
      mediaType,
      mimetype,
      buffer: null,
      chatJid,
      from: msg.pushName || msg.key.participant || chatJid,
      ts: Date.now(),
      inner
    });
  } catch (e) {
    console.warn("[archive]", e instanceof Error ? e.message : e);
  }
}
function catatPesanTerhapus(msgKey) {
  try {
    const id = msgKey?.id;
    const chatJid = msgKey?.remoteJid;
    if (!id || !chatJid) return;
    const arch = messageArchive.get(id);
    const entry = {
      id,
      text: arch?.text || "(tanpa teks)",
      mediaType: arch?.mediaType || null,
      timeLabel: formatWaktuID(Date.now()),
      ts: Date.now(),
      buffer: arch?.buffer || null,
      mimetype: arch?.mimetype || null,
      from: arch?.from || "-"
    };
    if (!deletedByChat.has(chatJid)) deletedByChat.set(chatJid, []);
    const list = deletedByChat.get(chatJid);
    if (list.some((x) => x.id === id)) return;
    list.push(entry);
    if (list.length > 100) list.shift();
    pushLog(`[delete] pesan terhapus di ${chatJid} id=${id}`);
  } catch (e) {
    console.warn("[delete]", e instanceof Error ? e.message : e);
  }
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function getBrowserConfig() {
  try {
    if (Browsers && typeof Browsers.android === "function") {
      const b = Browsers.android("Chrome");
      if (Array.isArray(b) && b.length >= 3) return b;
    }
  } catch {
  }
  return ["Android", "Chrome", "14.0.0"];
}
async function getVersion() {
  if (cachedVersion) return cachedVersion;
  try {
    const res = await withTimeout(fetchLatestBaileysVersion(), 3e3, "version");
    cachedVersion = res.version;
    return cachedVersion;
  } catch {
    cachedVersion = [2, 3e3, 1015901307];
    return cachedVersion;
  }
}
function extractViewOnce(msg) {
  const raw = msg?.message;
  if (!raw) return null;
  const wrapperVO = Boolean(
    raw.viewOnceMessage || raw.viewOnceMessageV2 || raw.viewOnceMessageV2Extension
  );
  const inner = getInnerMessage(msg);
  if (!inner) return null;
  const type = getContentType(inner);
  if (!type) return null;
  const media = inner[type];
  if (!media) return null;
  if (!wrapperVO && !media.viewOnce) return null;
  if (type === "imageMessage") return { mediaType: "image", raw: media, inner };
  if (type === "videoMessage") return { mediaType: "video", raw: media, inner };
  if (type === "audioMessage") return { mediaType: "audio", raw: media, inner };
  return null;
}
async function downloadInner(sock, msg, inner) {
  try {
    const synthetic = { key: msg.key, message: inner, pushName: msg.pushName };
    const buffer = await withTimeout(
      downloadMediaMessage(
        synthetic,
        "buffer",
        {},
        {
          logger: pino({ level: "silent" }),
          reuploadRequest: (m) => sock.updateMediaMessage(m)
        }
      ),
      DOWNLOAD_TIMEOUT_MS,
      "download"
    );
    if (!buffer || buffer.length === 0) return null;
    const type = getContentType(inner);
    const media = type ? inner[type] : null;
    let mediaType = null;
    if (type === "imageMessage") mediaType = "image";
    else if (type === "videoMessage") mediaType = "video";
    else if (type === "audioMessage") mediaType = "audio";
    if (!mediaType) return null;
    return {
      buffer,
      mimetype: media?.mimetype || "application/octet-stream",
      mediaType,
      caption: media?.caption || ""
    };
  } catch (err) {
    pushLog("[download] gagal: " + (err instanceof Error ? err.message : String(err)), "error");
    return null;
  }
}
function ensureViewOnce(sock, msg, vo) {
  const id = msg.key.id;
  if (viewOnceCache.has(id)) return Promise.resolve(viewOnceCache.get(id));
  if (pendingDownloads.has(id)) return pendingDownloads.get(id);
  const p = (async () => {
    const data = await downloadInner(sock, msg, vo.inner);
    if (!data) {
      pushLog(`[cache] GAGAL unduh ${id}`, "error");
      return null;
    }
    cacheSet(id, { ...data, chatJid: msg.key.remoteJid, pnJid: msg.key.remoteJidAlt });
    pushLog(`[cache] OK ${id} (${data.mediaType}, ${data.buffer.length}B)`);
    return viewOnceCache.get(id) || null;
  })().finally(() => pendingDownloads.delete(id));
  pendingDownloads.set(id, p);
  return p;
}
function getContextInfo(msg) {
  const inner = getInnerMessage(msg);
  if (!inner) return null;
  const type = getContentType(inner);
  if (!type) return null;
  return inner[type]?.contextInfo || null;
}
function patchLid(sock) {
  const origRelay = sock.relayMessage?.bind(sock);
  if (!origRelay) return;
  sock.relayMessage = async (jid, message, options) => {
    let target = jid;
    const isPDoM = Boolean(
      message?.placeholderMessageResendRequest || message?.peerDataOperationRequestMessage
    );
    if (isPDoM && typeof jid === "string" && jid.endsWith("@lid")) {
      const mk = message?.placeholderMessageResendRequest?.[0]?.messageKey;
      let pn = mk?.remoteJidAlt || mk?.senderPn || null;
      if (!pn && sock.signalRepository?.lidMapping?.getPNForLID) {
        try {
          pn = await sock.signalRepository.lidMapping.getPNForLID(jid);
        } catch {
          pn = null;
        }
      }
      if (pn) {
        target = pn;
        pushLog(`[lid] relay PDoM @lid -> PN: ${jid} => ${pn}`);
      }
    }
    try {
      return await origRelay(target, message, options);
    } catch (err) {
      console.warn("[relay]", err instanceof Error ? err.message : err);
      return void 0;
    }
  };
}
function isSenderOwner(msg) {
  if (msg?.key?.fromMe) return true;
  const ownerId = botState.userId;
  if (!ownerId) return false;
  const sender = String(msg?.key?.participant || msg?.key?.remoteJid || "").split("@")[0].split(":")[0];
  return Boolean(sender && sender === ownerId);
}
function getGreetingByTime() {
  const tz = process.env.TZ || "Asia/Jakarta";
  let hour = (/* @__PURE__ */ new Date()).getHours();
  try {
    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      hour12: false
    }).format(/* @__PURE__ */ new Date());
    const parsed = parseInt(formatted, 10);
    if (!Number.isNaN(parsed)) hour = parsed % 24;
  } catch {
  }
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}
function getDisplayName(msg, origSock) {
  const push = String(msg?.pushName || "").trim();
  if (push) return push;
  if (msg?.key?.fromMe) {
    const selfName = String(origSock?.user?.name || "").trim();
    if (selfName) return selfName;
  }
  const rawJid = String(msg?.key?.participant || msg?.key?.remoteJid || "").split("@")[0].split(":")[0];
  if (rawJid && /^\d+$/.test(rawJid)) return rawJid;
  return "Kak";
}
async function handleMessage(sock, msg, source = "notify") {
  const startedAt = Date.now();
  if (!msg || source === "history") return;
  const key = msg.key || {};
  const chatJid = key.remoteJid;
  if (!msg.message) {
    if (key.isViewOnce) {
      pushLog("[vo] stub kosong \u2014 re-pair sebagai Android jika perlu");
    }
    return;
  }
  if (!chatJid || isJidBroadcast(chatJid) || isJidStatusBroadcast(chatJid)) return;
  const vo = extractViewOnce(msg);
  if (vo) {
    pushLog(`[vo] terdeteksi id=${key.id} type=${vo.mediaType}`);
    ensureViewOnce(sock, msg, vo).catch(
      (e) => pushLog("[cache] error: " + (e instanceof Error ? e.message : String(e)), "error")
    );
    return;
  }
  const text = getText(msg).trim().toLowerCase();
  const isCommand = text === ".hai" || text === ".pesan" || text === ".baca" || text === ".rvo" || text.startsWith(".rvo ");
  if (!isCommand) return;
  const rec = getActiveSessionRecord();
  if (rec?.ownerOnly && !isSenderOwner(msg)) {
    return;
  }
  if (rec?.restricted) {
    await sock.sendMessage(
      chatJid,
      { text: "\u26D4 Perintah bot sedang dibatasi oleh admin." },
      { quoted: msg }
    );
    pushLog(`[restrict] blokir perintah ${text} di ${chatJid}`);
    return;
  }
  const userName = getDisplayName(msg, sock);
  if (source === "notify") {
    recordUser(msg);
    const send = sock.sendMessage.bind(sock);
    let measured = false;
    sock = {
      sendMessage: async (...args) => {
        const result = await send(...args);
        if (!measured) {
          measured = true;
          recordResponse(Date.now() - startedAt);
        }
        return result;
      }
    };
  }
  if (text === ".hai") {
    const greeting = getGreetingByTime();
    const replyText = `${greeting} ${userName}
GHOSTECKSOFT SIAP MELAYANI

List perintah:
.rvo
.pesan`;
    await sock.sendMessage(chatJid, { text: replyText }, { quoted: msg });
    pushLog("[.hai] respon dikirim");
    return;
  }
  if (text === ".pesan" || text === ".baca") {
    const list = deletedByChat.get(chatJid) || [];
    if (!list.length) {
      await sock.sendMessage(
        chatJid,
        {
          text: "Belum ada pesan terhapus yang tercatat untuk chat ini.\nBot harus online saat pesan masuk & dihapus."
        },
        { quoted: msg }
      );
      return;
    }
    let out = "List Pesan Delete :\n\n";
    list.slice(-30).forEach((item, i) => {
      const n = i + 1;
      let body = (item.text || "").trim() || "(tanpa teks)";
      if (item.mediaType) {
        const tag = item.mediaType === "image" ? "\u{1F4F7} foto" : item.mediaType === "video" ? "\u{1F3AC} video" : item.mediaType === "audio" ? "\u{1F3B5} audio" : item.mediaType === "sticker" ? "\u{1F3F7}\uFE0F stiker" : item.mediaType === "document" ? "\u{1F4C4} dokumen" : "\u{1F4CE} media";
        body = body === "(tanpa teks)" ? tag : `${body} + ${tag}`;
      }
      out += `${n}. ${body} (${item.timeLabel})
`;
    });
    await sock.sendMessage(chatJid, { text: out }, { quoted: msg });
    for (const item of list.slice(-10)) {
      if (!item.buffer || !item.mediaType) continue;
      try {
        if (item.mediaType === "image") {
          await sock.sendMessage(chatJid, {
            image: item.buffer,
            caption: item.text || "Pesan terhapus (foto)"
          });
        } else if (item.mediaType === "video") {
          await sock.sendMessage(chatJid, {
            video: item.buffer,
            caption: item.text || "Pesan terhapus (video)"
          });
        } else if (item.mediaType === "audio") {
          await sock.sendMessage(chatJid, {
            audio: item.buffer,
            mimetype: item.mimetype || "audio/ogg; codecs=opus"
          });
        }
      } catch (e) {
        pushLog("[.pesan] gagal kirim media: " + (e instanceof Error ? e.message : String(e)), "error");
      }
    }
    pushLog(`[.pesan] list ${list.length} item dikirim`);
    return;
  }
  const ctx = getContextInfo(msg);
  if (!ctx?.stanzaId) {
    await sock.sendMessage(
      chatJid,
      { text: "GhosteckSoft: balas (reply) pesan media *sekali lihat* dengan *.rvo*" },
      { quoted: msg }
    );
    return;
  }
  let cached = viewOnceCache.get(ctx.stanzaId);
  if (!cached && pendingDownloads.has(ctx.stanzaId)) {
    try {
      cached = await withTimeout(pendingDownloads.get(ctx.stanzaId), PENDING_WAIT_MS, "pending") || void 0;
    } catch {
      pushLog("[.rvo] nunggu download timeout", "error");
    }
  }
  if (!cached) {
    pushLog(`[.rvo] miss stanzaId=${ctx.stanzaId} cache=${viewOnceCache.size}`);
    await sock.sendMessage(
      chatJid,
      {
        text: "Media sekali lihat tidak ada di cache.\nPastikan bot online saat view-once dikirim, lalu balas *.rvo*."
      },
      { quoted: msg }
    );
    return;
  }
  const targets = [chatJid];
  if (key.remoteJidAlt && key.remoteJidAlt !== chatJid) targets.push(key.remoteJidAlt);
  if (cached.pnJid && !targets.includes(cached.pnJid)) targets.push(cached.pnJid);
  let sent = false;
  let lastErr = null;
  for (const target of targets) {
    try {
      if (cached.mediaType === "image") {
        await sock.sendMessage(
          target,
          {
            image: cached.buffer,
            mimetype: cached.mimetype,
            caption: cached.caption || "GhosteckSoft \xB7 RVO"
          },
          { quoted: msg }
        );
      } else if (cached.mediaType === "video") {
        await sock.sendMessage(
          target,
          {
            video: cached.buffer,
            mimetype: cached.mimetype,
            caption: cached.caption || "GhosteckSoft \xB7 RVO",
            gifPlayback: false
          },
          { quoted: msg }
        );
      } else {
        await sock.sendMessage(
          target,
          {
            audio: cached.buffer,
            mimetype: cached.mimetype,
            ptt: false
          },
          { quoted: msg }
        );
      }
      sent = true;
      pushLog(`[.rvo] kirim ${cached.mediaType} dari ${ctx.stanzaId} ke ${target}`);
      break;
    } catch (err) {
      lastErr = err;
      pushLog(`[.rvo] gagal kirim ke ${target}: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }
  if (!sent) {
    const msgErr = lastErr instanceof Error ? lastErr.message : "unknown";
    await sock.sendMessage(chatJid, { text: `Gagal mengirim ulang media: ${msgErr}` }, { quoted: msg });
  }
}
async function stopBot() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (activeSocket) {
    try {
      activeSocket.ev?.removeAllListeners();
      activeSocket.end(void 0);
    } catch {
    }
    activeSocket = null;
  }
  setBotStatus({
    connected: false,
    pairing: false,
    connection: "close",
    pairingMode: null,
    lastQr: null,
    lastPairingCode: null,
    statusText: "Offline"
  });
  pushLog("[bot] dihentikan");
}
function notifyPairingCode(code, phone) {
  setBotStatus({
    lastPairingCode: code,
    pairing: true,
    pairingMode: "number",
    phone: phone || botState.phone,
    statusText: "Kode pairing siap"
  });
  broadcastSSE("pairing_code", { code, phone: phone || botState.phone });
  for (const w of pairingCodeWaiters.splice(0)) {
    try {
      w.resolve(code);
    } catch {
    }
  }
}
function waitForPairingCode(ms = 25e3) {
  return new Promise((resolve, reject) => {
    if (botState.lastPairingCode) return resolve(botState.lastPairingCode);
    const entry = { resolve, reject };
    pairingCodeWaiters.push(entry);
    setTimeout(() => {
      const i = pairingCodeWaiters.indexOf(entry);
      if (i >= 0) {
        pairingCodeWaiters.splice(i, 1);
        reject(new Error("Timeout menunggu kode pairing. Coba lagi."));
      }
    }, ms);
  });
}
async function startBot({
  phone = null,
  preferQr = false
} = {}) {
  await stopBot();
  pairingCodeWaiters = [];
  if (!fs2.existsSync(AUTH_DIR)) fs2.mkdirSync(AUTH_DIR, { recursive: true });
  const registered = hasRegisteredCreds();
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const version = await getVersion();
  const browserConfig = getBrowserConfig();
  pushLog("[bot] Browser profile: " + JSON.stringify(browserConfig));
  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: "silent" }),
    browser: browserConfig,
    syncFullHistory: false,
    markOnlineOnConnect: false,
    maxMsgRetryCount: 3,
    getMessage: async (key) => {
      if (!key?.id) return void 0;
      return messageStore.get(key.id) || void 0;
    },
    printQRInTerminal: false,
    defaultQueryTimeoutMs: 15e3
  });
  activeSocket = sock;
  patchLid(sock);
  sock.ev.on("creds.update", saveCreds);
  setBotStatus({
    registered,
    pairing: !registered,
    connection: "connecting",
    pairingMode: preferQr ? "qr" : phone ? "number" : null,
    phone: phone || botState.phone,
    lastError: null,
    statusText: registered ? "Menghubungkan\u2026" : "Menunggu pairing\u2026"
  });
  let codeRequested = false;
  const requestCode = async (num) => {
    if (codeRequested || !num) return null;
    codeRequested = true;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        pushLog(`[pairing] minta kode (percobaan ${attempt}) untuk ${num}`);
        const code = await sock.requestPairingCode(num);
        if (!code) throw new Error("Kode kosong dari WhatsApp");
        notifyPairingCode(code, num);
        pushLog(`[pairing] kode: ${code} untuk ${num}`);
        return code;
      } catch (e) {
        pushLog(`[pairing] percobaan ${attempt} gagal: ${e instanceof Error ? e.message : String(e)}`, "error");
        await sleep(1500);
      }
    }
    setBotStatus({ statusText: "Gagal dapat kode", lastError: "requestPairingCode gagal" });
    for (const w of pairingCodeWaiters.splice(0)) {
      try {
        w.reject(new Error("Gagal meminta kode pairing dari WhatsApp"));
      } catch {
      }
    }
    return null;
  };
  if (phone && !preferQr && !registered) {
    setTimeout(() => {
      if (!codeRequested && activeSocket === sock) {
        requestCode(phone).catch(() => {
        });
      }
    }, 1200);
  }
  sock.ev.on("connection.update", async (u) => {
    if (activeSocket !== sock) return;
    const { connection, lastDisconnect, qr } = u;
    if (qr) {
      setBotStatus({
        lastQr: qr,
        pairing: true,
        pairingMode: preferQr ? "qr" : botState.pairingMode,
        statusText: "Scan QR"
      });
      broadcastSSE("qr", { qr });
      pushLog("[pairing] QR tersedia (dashboard)");
      if (phone && !preferQr && !codeRequested && !registered) {
        setTimeout(() => requestCode(phone).catch(() => {
        }), 300);
      }
    }
    if (connection === "open") {
      const uid = sock.user?.id?.split(":")[0]?.split("@")[0] || null;
      setBotStatus({
        connected: true,
        registered: true,
        pairing: false,
        connection: "open",
        pairingMode: null,
        lastQr: null,
        lastPairingCode: null,
        userId: uid,
        lastError: null,
        statusText: "Online"
      });
      pushLog("[bot] GhosteckSoft tersambung. Nomor: " + uid);
      pushLog("[bot] Siap. Perintah: .hai | .rvo | .pesan");
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      const isLoggedOut = code === DisconnectReason.loggedOut;
      setBotStatus({
        connected: false,
        pairing: false,
        connection: "close",
        statusText: isLoggedOut ? "Logged out" : "Offline",
        lastError: isLoggedOut ? "Sesi keluar (logged out)" : null
      });
      if (isLoggedOut) {
        pushLog("[bot] Logged out. Hapus folder auth untuk pairing ulang.", "error");
        try {
          fs2.rmSync(AUTH_DIR, { recursive: true, force: true });
        } catch {
        }
        setBotStatus({ registered: false });
        return;
      }
      pushLog(`[bot] Koneksi tutup (kode: ${code}). Reconnect 2s\u2026`);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        startBot({ phone: botState.phone }).catch(
          (e) => pushLog("[reconnect] " + (e instanceof Error ? e.message : String(e)), "error")
        );
      }, 2e3);
    }
  });
  sock.ev.on("messages.upsert", ({ messages, type }) => {
    for (const msg of messages || []) {
      storeMessage(msg);
      archiveIncomingMessage(msg);
      if (type === "notify" && activeSocket === sock) {
        (async () => {
          try {
            const id = msg?.key?.id;
            if (!id || msg.key?.fromMe) return;
            const arch = messageArchive.get(id);
            if (!arch?.inner || !arch.mediaType || arch.buffer) return;
            if (arch.mediaType !== "image" && arch.mediaType !== "video" && arch.mediaType !== "audio") return;
            const innerType = getContentType(arch.inner);
            const rawLen = innerType ? Number(arch.inner[innerType]?.fileLength || 0) : 0;
            if (rawLen > 8 * 1024 * 1024) return;
            const data = await downloadInner(sock, msg, arch.inner);
            if (data?.buffer && data.buffer.length <= 8 * 1024 * 1024) {
              arch.buffer = data.buffer;
              arch.mimetype = data.mimetype || arch.mimetype;
            }
          } catch {
          }
        })();
      }
      handleMessage(sock, msg, type || "notify").catch((err) => {
        pushLog("[message] " + (err instanceof Error ? err.message : String(err)), "error");
      });
    }
  });
  sock.ev.on("messages.update", (updates) => {
    for (const u of updates || []) {
      try {
        const upd = u?.update || {};
        const proto = upd.message?.protocolMessage || upd.protocolMessage;
        if (proto) {
          const t = proto.type;
          if (t === 0 || t === "REVOKE" || t === 1 || String(t).toUpperCase() === "REVOKE") {
            const key = proto.key || u.key;
            if (key) catatPesanTerhapus(key);
          }
        }
        const stub = upd.messageStubType;
        if (u?.key && (stub === 1 || stub === 2 || stub === 67 || stub === 68)) {
          catatPesanTerhapus(u.key);
        }
      } catch (e) {
        console.warn("[messages.update]", e instanceof Error ? e.message : e);
      }
    }
  });
  sock.ev.on("messaging-history.set", ({ messages }) => {
    if (Array.isArray(messages) && messages.length) {
      pushLog(`[history] ${messages.length} pesan sync dilewati`);
    }
  });
}
function getEnvAdminPin() {
  return String(process.env.ADMIN_PIN || "").trim();
}
function issueAdminToken() {
  const token = crypto2.randomBytes(32).toString("base64url");
  adminTokens.set(token, Date.now() + ADMIN_TOKEN_TTL_MS);
  return token;
}
function verifyAdminBearer(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return false;
  const token = auth.slice(7).trim();
  const expiresAt = adminTokens.get(token);
  if (!expiresAt || expiresAt < Date.now()) {
    adminTokens.delete(token);
    return false;
  }
  return true;
}
function requireAdminAuth(req, res, next) {
  if (!verifyAdminBearer(req)) {
    res.status(401).json({ error: "Sesi admin belum terautentikasi.", code: "ADMIN_UNAUTHORIZED" });
    return;
  }
  next();
}
var STATS_FILE = path.resolve(__dirname, "stats.json");
function loadStats() {
  try {
    const data = JSON.parse(fs2.readFileSync(STATS_FILE, "utf8"));
    if (typeof data.salt === "string" && Array.isArray(data.users) && Array.isArray(data.times)) return data;
  } catch {
  }
  return { salt: crypto2.randomBytes(16).toString("hex"), users: [], times: [] };
}
var botStats = loadStats();
function saveStats() {
  try {
    fs2.writeFileSync(STATS_FILE, JSON.stringify(botStats), { mode: 384 });
  } catch (e) {
    console.warn("[stats]", e instanceof Error ? e.message : e);
  }
}
function recordUser(msg) {
  const raw = msg.key?.fromMe ? botState.userId : msg.key?.participant || msg.key?.remoteJid;
  const id = String(raw || "").split("@")[0].split(":")[0];
  if (!id) return;
  const hash = crypto2.createHmac("sha256", botStats.salt).update(id).digest("hex");
  if (botStats.users.includes(hash)) return;
  botStats.users.push(hash);
  saveStats();
}
function recordResponse(ms) {
  botStats.times = [...botStats.times, ms].slice(-20);
  saveStats();
}
function averageResponse() {
  const t = botStats.times;
  return t.length ? Math.max(1, Math.round(t.reduce((a, b) => a + b, 0) / t.length)) : null;
}
var pinFails = [];
function pinBlocked(ip) {
  const limit = Date.now() - 10 * 60 * 1e3;
  while (pinFails.length && pinFails[0].at < limit) pinFails.shift();
  return pinFails.length >= 30 || pinFails.filter((f) => f.ip === ip).length >= 5;
}
function checkAdminPin(pin) {
  const envPin = getEnvAdminPin();
  if (envPin) return timingSafeStringEqual(pin, envPin);
  return Boolean(store.adminPinHash && verifyPinHash(pin, store.adminPinHash));
}
async function main() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use("/api", (_req, res, next) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    next();
  });
  function readSessionCredentials(req) {
    const sid = req.headers["x-session-id"];
    const tok = req.headers["x-session-token"];
    return {
      sid: Array.isArray(sid) ? sid[0] : sid || null,
      tok: Array.isArray(tok) ? tok[0] : tok || null
    };
  }
  function requireSessionOwner(req, res, next) {
    const activeId = getActiveSessionId();
    const { sid, tok } = readSessionCredentials(req);
    if (!activeId) {
      if (!sid && !tok) {
        next();
        return;
      }
      res.status(403).json({
        error: "Sesi di server tidak ditemukan atau sudah direset. Buat sesi baru.",
        code: "SESSION_EXPIRED"
      });
      return;
    }
    if (!sid || !tok) {
      res.status(403).json({
        error: "Kunci sesi wajib. Buat atau hubungkan sesi di tab Pemasangan.",
        code: "SESSION_REQUIRED"
      });
      return;
    }
    if (!verifySessionToken(store, sid, tok)) {
      res.status(403).json({
        error: "Kunci sesi tidak cocok atau sesi telah kedaluwarsa.",
        code: "SESSION_EXPIRED"
      });
      return;
    }
    next();
  }
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      brand: "GhosteckSoft",
      uptime: process.uptime(),
      connected: botState.connected,
      registered: botState.registered || hasRegisteredCreds(),
      hasSession: Boolean(getActiveSessionId())
    });
  });
  app.get("/api/ping", (_req, res) => {
    res.json({ ok: true, t: Date.now() });
  });
  app.get("/api/stats", (_req, res) => {
    const sid = getActiveSessionId();
    const rec = getActiveSessionRecord();
    const hasSesi = Boolean(sid);
    const connected = botState.connected ? 1 : 0;
    res.json({
      brand: "GhosteckSoft",
      connected,
      registered: botState.registered || hasRegisteredCreds() ? 1 : 0,
      totalSessions: hasSesi ? 1 : 0,
      onlineSessions: connected,
      offlineSessions: hasSesi && !botState.connected ? 1 : 0,
      restrictedSessions: rec?.restricted ? 1 : 0,
      cacheViewOnce: viewOnceCache.size,
      deletedTracked: [...deletedByChat.values()].reduce((a, b) => a + b.length, 0),
      logs: sessionLogs.length,
      serverAlive: true,
      totalUsers: botStats.users.length,
      botResponseMs: averageResponse(),
      statusText: botState.statusText
    });
  });
  app.post("/api/sessions", (req, res) => {
    const nama = String(req.body?.name || "").trim();
    if (!nama || nama.length > 60) {
      res.status(400).json({ error: "Nama sesi wajib diisi dan maksimal 60 karakter." });
      return;
    }
    if (!getEnvAdminPin() && !store.adminPinHash) {
      res.status(503).json({ error: "Isi ADMIN_PIN di file .env lalu restart server." });
      return;
    }
    const ip = req.ip || "";
    if (pinBlocked(ip)) {
      res.status(429).json({ error: "Terlalu banyak PIN salah. Coba lagi 10 menit lagi." });
      return;
    }
    if (!checkAdminPin(String(req.body?.pin || ""))) {
      pinFails.push({ ip, at: Date.now() });
      res.status(401).json({ error: "PIN admin salah." });
      return;
    }
    const { sessionId, sessionToken } = createSessionCredentials(store, nama);
    saveStore(SESSION_STORE_FILE, store);
    pushLog(`[session] dibuat: ${nama} (${sessionId})`);
    res.status(201).json({
      success: true,
      sessionId,
      sessionToken,
      name: nama
    });
  });
  app.delete("/api/sessions/current", requireSessionOwner, async (_req, res) => {
    await stopBot();
    try {
      if (fs2.existsSync(AUTH_DIR)) fs2.rmSync(AUTH_DIR, { recursive: true, force: true });
    } catch {
    }
    store.sessions = {};
    saveStore(SESSION_STORE_FILE, store);
    setBotStatus({ registered: false, connected: false, statusText: "Offline", lastError: null });
    res.json({ success: true, dataRetained: false });
  });
  app.get("/api/status", requireSessionOwner, (_req, res) => {
    res.json(buildClientStatus());
  });
  app.post("/api/pair", requireSessionOwner, async (req, res) => {
    try {
      const phone = normPhone(req.body?.phone || req.body?.number || "");
      const preferQr = Boolean(req.body?.qr);
      if (!preferQr && (!phone || phone.length < 10)) {
        res.status(400).json({ error: "Nomor tidak valid. Contoh: 6281234567890" });
        return;
      }
      pushLog(`[pair] mulai ${preferQr ? "QR" : "code"} ${phone || ""}`);
      botState.lastPairingCode = null;
      botState.lastQr = null;
      botState.lastError = null;
      await startBot({ phone: phone || null, preferQr });
      if (preferQr) {
        res.json({ success: true, message: "Menunggu QR\u2026", phone: phone || null });
        return;
      }
      try {
        const code = await waitForPairingCode(28e3);
        res.json({
          success: true,
          message: "Kode pairing siap",
          phone: phone || null,
          pairingCode: code
        });
      } catch (waitErr) {
        res.json({
          success: true,
          message: waitErr instanceof Error ? waitErr.message : "Menunggu kode pairing\u2026",
          phone: phone || null,
          pairingCode: botState.lastPairingCode || null,
          pending: !botState.lastPairingCode
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal pairing";
      pushLog("[pair] gagal: " + msg, "error");
      res.status(500).json({ error: msg });
    }
  });
  app.post("/api/pair/cancel", requireSessionOwner, async (_req, res) => {
    await stopBot();
    res.json({ success: true });
  });
  app.get("/api/logs", requireSessionOwner, (_req, res) => {
    res.json({ logs: sessionLogs.slice(-100) });
  });
  app.delete("/api/logs", requireSessionOwner, (_req, res) => {
    sessionLogs.length = 0;
    res.json({ success: true });
  });
  app.post("/api/bot/:action", requireSessionOwner, async (req, res) => {
    const action = req.params.action;
    try {
      if (action === "start" || action === "restart") {
        await startBot({ phone: botState.phone, preferQr: action === "start" && !hasRegisteredCreds() });
        res.json({ success: true, message: "Bot dimulai" });
        return;
      }
      if (action === "stop") {
        await stopBot();
        res.json({ success: true, message: "Bot dihentikan" });
        return;
      }
      if (action === "owneronly") {
        const rec = getActiveSessionRecord();
        if (!rec) {
          res.status(404).json({ error: "Belum ada sesi aktif." });
          return;
        }
        const prev = Boolean(rec.ownerOnly);
        const next = parseBool(req.body?.enabled);
        rec.ownerOnly = next;
        try {
          saveStore(SESSION_STORE_FILE, store);
        } catch (saveErr) {
          rec.ownerOnly = prev;
          throw saveErr;
        }
        pushLog(`[mode] Owner Only ${rec.ownerOnly ? "diaktifkan" : "dimatikan"}`);
        broadcastSSE("status", buildClientStatus());
        res.json({ success: true, ownerOnly: rec.ownerOnly });
        return;
      }
      res.status(400).json({ error: "Aksi tidak dikenal" });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Server error" });
    }
  });
  app.get("/api/events", requireSessionOwner, (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    res.write(`event: status
data: ${JSON.stringify(buildClientStatus())}

`);
    res.write(`event: logs
data: ${JSON.stringify(sessionLogs.slice(-50))}

`);
    if (botState.lastQr) {
      res.write(`event: qr
data: ${JSON.stringify({ qr: botState.lastQr })}

`);
    }
    if (botState.lastPairingCode) {
      res.write(
        `event: pairing_code
data: ${JSON.stringify({ code: botState.lastPairingCode, phone: botState.phone })}

`
      );
    }
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    res.on("error", () => sseClients.delete(res));
  });
  app.get("/api/admin/auth-status", (_req, res) => {
    const envPin = getEnvAdminPin();
    res.json({
      configured: Boolean(envPin),
      claimed: Boolean(envPin || store.adminPinHash)
    });
  });
  app.post("/api/admin/claim", (req, res) => {
    if (getEnvAdminPin() || store.adminPinHash) {
      res.status(409).json({ error: "PIN admin sudah dikonfigurasi. Silakan masuk dengan PIN tersebut." });
      return;
    }
    const pin = String(req.body?.pin || "").trim();
    if (!/^\d{6}$/.test(pin)) {
      res.status(400).json({ error: "PIN admin harus tepat 6 digit angka." });
      return;
    }
    store.adminPinHash = hashPin(pin);
    saveStore(SESSION_STORE_FILE, store);
    const token = issueAdminToken();
    pushLog("[admin] PIN admin pertama kali diklaim");
    res.status(201).json({ success: true, token });
  });
  app.post("/api/admin/auth", (req, res) => {
    const pin = String(req.body?.pin || "").trim();
    if (!/^\d{6}$/.test(pin)) {
      res.status(400).json({ error: "Masukkan 6 digit angka PIN admin." });
      return;
    }
    const ip = req.ip || "";
    if (pinBlocked(ip)) {
      res.status(429).json({ error: "Terlalu banyak PIN salah. Coba lagi 10 menit lagi." });
      return;
    }
    const envPin = getEnvAdminPin();
    let valid = false;
    if (envPin) {
      valid = timingSafeStringEqual(pin, envPin);
    } else if (store.adminPinHash) {
      valid = verifyPinHash(pin, store.adminPinHash);
    } else {
      res.status(409).json({ error: "PIN admin belum dibuat.", code: "ADMIN_UNCLAIMED" });
      return;
    }
    if (!valid) {
      pinFails.push({ ip, at: Date.now() });
      res.status(401).json({ error: "Kode akses salah." });
      return;
    }
    const token = issueAdminToken();
    res.json({ success: true, token });
  });
  app.get("/api/admin/sessions", requireAdminAuth, (_req, res) => {
    const sid = getActiveSessionId();
    const rec = getActiveSessionRecord();
    if (!sid || !rec) {
      res.json({ sessions: [] });
      return;
    }
    const statusLevel = botState.connected ? "online" : botState.connection === "connecting" ? "standby" : "offline";
    const createdLabel = formatWaktuID(new Date(rec.createdAt).getTime());
    res.json({
      sessions: [
        {
          sessionId: sid,
          name: rec.name,
          connected: botState.connected,
          registered: botState.registered || hasRegisteredCreds(),
          statusLevel,
          statusBadge: botState.connected ? "ONLINE" : botState.connection === "connecting" ? "CONNECTING" : "STANDBY",
          statusDetail: botState.statusText,
          phoneMasked: maskPhone(botState.phone || botState.userId),
          restricted: Boolean(rec.restricted),
          ownerOnly: Boolean(rec.ownerOnly),
          createdLabel
        }
      ]
    });
  });
  app.post("/api/admin/broadcast", requireAdminAuth, async (req, res) => {
    const message = String(req.body?.message || "").trim();
    if (!message || message.length > 2e3) {
      res.status(400).json({ error: "Pesan broadcast wajib diisi (maksimal 2000 karakter)." });
      return;
    }
    if (!activeSocket || !botState.connected || !activeSocket.user?.id) {
      res.json({ success: true, ok: 0, fail: 0, skip: 1, message: "Tidak ada sesi online saat ini." });
      return;
    }
    try {
      const targetJid = activeSocket.user.id;
      await activeSocket.sendMessage(targetJid, {
        text: `\u{1F4E2} *Broadcast GhosteckSoft Admin*

${message}`
      });
      pushLog("[admin] broadcast terkirim ke owner sesi aktif");
      res.json({ success: true, ok: 1, fail: 0, skip: 0 });
    } catch (e) {
      pushLog("[admin] broadcast gagal: " + (e instanceof Error ? e.message : String(e)), "error");
      res.json({ success: false, ok: 0, fail: 1, skip: 0 });
    }
  });
  app.post("/api/admin/restrict", requireAdminAuth, (req, res) => {
    try {
      const sid = String(req.body?.sessionId || "").trim();
      const rawRestricted = req.body?.restricted;
      if (rawRestricted === void 0 || rawRestricted === null) {
        res.status(400).json({ error: "Nilai restricted wajib diisi." });
        return;
      }
      const restricted = parseBool(rawRestricted);
      if (!validSessionId(sid) || !store.sessions[sid]) {
        res.status(404).json({ error: "Sesi tidak ditemukan." });
        return;
      }
      const previous = Boolean(store.sessions[sid].restricted);
      store.sessions[sid].restricted = restricted;
      try {
        saveStore(SESSION_STORE_FILE, store);
      } catch (saveErr) {
        store.sessions[sid].restricted = previous;
        const msg = saveErr instanceof Error ? saveErr.message : String(saveErr);
        pushLog("[admin] gagal simpan restrict: " + msg, "error");
        res.status(500).json({ error: "Gagal menyimpan status pembatasan ke server." });
        return;
      }
      pushLog(`[admin] sesi ${sid} ${restricted ? "dibatasi" : "dibuka kuncinya"}`);
      broadcastSSE("status", buildClientStatus());
      res.json({ success: true, sessionId: sid, restricted });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengubah status pembatasan.";
      pushLog("[admin] restrict error: " + msg, "error");
      res.status(500).json({ error: msg });
    }
  });
  app.post("/api/admin/emergency-stop", requireAdminAuth, async (_req, res) => {
    const wasActive = Boolean(activeSocket || botState.connected);
    await stopBot();
    res.json({ success: true, stopped: wasActive ? 1 : 0 });
  });
  app.delete("/api/admin/sessions/:id", requireAdminAuth, async (req, res) => {
    const sid = String(req.params.id || "");
    if (!validSessionId(sid) || !store.sessions[sid]) {
      res.status(404).json({ error: "Sesi tidak ditemukan." });
      return;
    }
    await stopBot();
    delete store.sessions[sid];
    saveStore(SESSION_STORE_FILE, store);
    try {
      if (fs2.existsSync(AUTH_DIR)) fs2.rmSync(AUTH_DIR, { recursive: true, force: true });
    } catch {
    }
    setBotStatus({ registered: false, connected: false, statusText: "Offline", lastError: null });
    pushLog(`[admin] sesi ${sid} dihapus sepenuhnya`);
    res.json({ success: true });
  });
  app.use("/api", (err, _req, res, _next) => {
    const status = Number(err?.status || err?.statusCode || 500);
    const msg = err?.type === "entity.parse.failed" ? "Format JSON tidak valid." : err instanceof Error ? err.message : "Terjadi kesalahan pada server.";
    if (res.headersSent) return;
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
  });
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "Endpoint tidak ditemukan", path: req.path });
  });
  const httpServer = http.createServer(app);
  const publicAssetsDir = path.resolve(__dirname, "public", "assets", "aistudio");
  const publicIndex = path.join(publicAssetsDir, "index_89567def.html");
  const hasPublicAssets = fs2.existsSync(publicIndex);
  const distPath = path.resolve(__dirname, "dist");
  const distIndex = path.join(distPath, "index.html");
  const hasDistBuild = fs2.existsSync(distIndex);
  const staticAliases = {
    "/": "index_89567def.html",
    "/index.html": "index_89567def.html",
    "/app.js": "app_e41da875.js",
    "/style.css": "style_1c12a844.css",
    "/qrcode.min.js": "qrcode.min_c541ef06.js",
    "/manifest.json": "manifest_aec7e921.json",
    "/sw.js": "sw_7d6b91db.js",
    "/icon-192.png": "icon-192_b506a28a.png",
    "/icon-512.png": "icon-512_8a348e7f.png",
    "/apple-touch-icon.png": "apple-touch-icon_de0488ce.png",
    "/assets/aistudio/Icon_Ghosteck_Soft_acfcf422.png": "Icon_Ghosteck_Soft_acfcf422_acfcf422.png",
    "/assets/aistudio/ghosteck-banner_8279b7b8.mp4": "ghosteck-banner_8279b7b8_f4f3f092.mp4",
    "/assets/aistudio/blankspace_e7249685.mp3": "blankspace_e7249685_8f69138e.mp3"
  };
  if (hasPublicAssets) {
    app.get(Object.keys(staticAliases), (req, res, next) => {
      const targetName = staticAliases[req.path];
      if (!targetName) return next();
      const targetFile = path.join(publicAssetsDir, targetName);
      if (!fs2.existsSync(targetFile)) return next();
      res.sendFile(targetFile);
    });
  }
  const hasAnyFrontend = hasPublicAssets || hasDistBuild;
  const useViteDev = !hasAnyFrontend && process.env.NODE_ENV !== "production";
  if (useViteDev) {
    try {
      const { createServer: createViteServer } = await import("vite");
      const disableHmr = process.env.DISABLE_HMR === "true";
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : { server: httpServer },
          ws: disableHmr ? false : { server: httpServer }
        },
        appType: "spa"
      });
      app.use(vite.middlewares);
    } catch (viteErr) {
      pushLog(
        `[boot] Vite dev middleware dilewati: ${viteErr instanceof Error ? viteErr.message : String(viteErr)}`,
        "error"
      );
      if (hasDistBuild) {
        app.use(express.static(distPath));
        app.use((_req, res) => {
          res.sendFile(distIndex);
        });
      } else {
        app.use((_req, res) => {
          res.status(503).send(
            "<h1>GhosteckSoft Bot aktif</h1><p>Folder <code>dist/</code> belum dibangun. Jalankan <code>npm run build</code> lalu restart server.</p>"
          );
        });
      }
    }
  } else if (hasPublicAssets) {
    app.use(express.static(path.resolve(__dirname, "public")));
    if (hasDistBuild) app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(publicIndex);
    });
  } else if (hasDistBuild) {
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    app.use((_req, res) => {
      res.status(503).send(
        "<h1>GhosteckSoft Bot aktif</h1><p>Folder <code>dist/</code> belum dibangun. Jalankan <code>npm run build</code> lalu restart server.</p>"
      );
    });
  }
  const timer = setInterval(pruneCache, 10 * 60 * 1e3);
  if (timer.unref) timer.unref();
  if (hasRegisteredCreds()) {
    pushLog("[boot] kredensial ditemukan \u2014 auto start");
    startBot().catch(
      (e) => pushLog("[boot] " + (e instanceof Error ? e.message : String(e)), "error")
    );
  } else {
    pushLog("[boot] belum ada sesi \u2014 pairing lewat dashboard");
  }
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`
GhosteckSoft dashboard running on http://localhost:${PORT}`);
    console.log("WhatsApp commands: .hai | .rvo | .pesan\n");
  });
}
main().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});

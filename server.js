"use strict";
/**
 * EmotionAI production server — static files + real SQLite database API.
 * Zero npm dependencies: uses Node built-ins only (node:http, node:sqlite, node:crypto).
 *
 * Run:     npm start                     (PORT env var, default 8080)
 * Docker:  docker build -t emotionai . && docker run -p 8080:8080 emotionai
 *
 * Database: data/emotionai.db (SQLite file, created automatically).
 * Tables mirror SUPABASE-SCHEMA.sql. Auth is demo-grade (scrypt password
 * hashing + opaque session tokens) — for production accounts use Supabase Auth.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");
const { DatabaseSync } = require("node:sqlite");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";
const DB_PATH = process.env.DB_PATH || path.join(ROOT, "data", "emotionai.db");
const REPORTS_ROOT = process.env.REPORTS_DIR || path.join(ROOT, "reports");
const DEFAULT_GOOGLE_CLIENT_ID = "518995834722-l9c3atg5iuricumhb5ffal6pbm7rop8b.apps.googleusercontent.com";

/* ================= Database ================= */
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS emotion_entries (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ts INTEGER NOT NULL,
    source TEXT NOT NULL,
    emotion TEXT NOT NULL,
    confidence REAL,
    scores TEXT,
    detail TEXT DEFAULT '',
    trigger TEXT DEFAULT '',
    corrected_emotion TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_entries_user_ts ON emotion_entries(user_id, ts);
  CREATE TABLE IF NOT EXISTS mood_journals (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ts INTEGER NOT NULL,
    mood TEXT NOT NULL,
    note TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_journal_user_ts ON mood_journals(user_id, ts);
  CREATE TABLE IF NOT EXISTS gratitude_entries (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ts INTEGER NOT NULL,
    text TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_state (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (user_id, key)
  );
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    filename TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_reports_user_time ON reports(user_id, created_at DESC);
`);

/* ================= Auth helpers ================= */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");
}
function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}
function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = Date.now() + 7 * 24 * 3600 * 1000;
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(token, userId, expires);
  return token;
}
function userFromRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const row = db.prepare(
    "SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?"
  ).get(token, Date.now());
  return row || null;
}
const publicUser = (u) => ({ name: u.name, email: u.email });

function getSyncData(userId) {
  const detections = db.prepare(
    "SELECT id, ts, source, emotion, confidence, scores, detail, trigger, corrected_emotion FROM emotion_entries WHERE user_id = ? ORDER BY ts ASC"
  ).all(userId).map((r) => ({
    id: r.id, ts: r.ts, source: r.source, emotion: r.emotion, confidence: r.confidence,
    scores: safeJson(r.scores, {}), detail: r.detail || "", trigger: r.trigger || "",
    correctedEmotion: r.corrected_emotion || null,
  }));
  const journal = db.prepare("SELECT id, ts, mood, note FROM mood_journals WHERE user_id = ? ORDER BY ts DESC").all(userId);
  const gratitude = db.prepare("SELECT id, ts, text FROM gratitude_entries WHERE user_id = ? ORDER BY ts ASC").all(userId);
  const state = {};
  db.prepare("SELECT key, value FROM user_state WHERE user_id = ?").all(userId).forEach((r) => {
    state[r.key] = safeJson(r.value, null);
  });
  return { detections, journal, gratitude, state };
}
function safeJson(text, fallback) {
  try { return JSON.parse(text); } catch (e) { return fallback; }
}
function replaceSyncData(userId, payload) {
  const detections = Array.isArray(payload.detections) ? payload.detections.slice(-600) : [];
  const journal = Array.isArray(payload.journal) ? payload.journal.slice(-400) : [];
  const gratitude = Array.isArray(payload.gratitude) ? payload.gratitude.slice(-200) : [];
  const state = payload.state && typeof payload.state === "object" ? payload.state : {};
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM emotion_entries WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM mood_journals WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM gratitude_entries WHERE user_id = ?").run(userId);
    const insDet = db.prepare(
      "INSERT OR REPLACE INTO emotion_entries (id, user_id, ts, source, emotion, confidence, scores, detail, trigger, corrected_emotion) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    detections.forEach((d) => {
      insDet.run(String(d.id), userId, Number(d.ts) || Date.now(), String(d.source || "manual"), String(d.emotion || "neutral"),
        d.confidence != null ? Number(d.confidence) : null, JSON.stringify(d.scores || {}), String(d.detail || ""),
        String(d.trigger || ""), d.correctedEmotion ? String(d.correctedEmotion) : null);
    });
    const insJ = db.prepare("INSERT OR REPLACE INTO mood_journals (id, user_id, ts, mood, note) VALUES (?, ?, ?, ?, ?)");
    journal.forEach((j) => insJ.run(String(j.id), userId, Number(j.ts) || Date.now(), String(j.mood || "neutral"), String(j.note || "")));
    const insG = db.prepare("INSERT OR REPLACE INTO gratitude_entries (id, user_id, ts, text) VALUES (?, ?, ?, ?)");
    gratitude.forEach((g) => insG.run(String(g.id), userId, Number(g.ts) || Date.now(), String(g.text || "")));
    const insS = db.prepare("INSERT OR REPLACE INTO user_state (user_id, key, value) VALUES (?, ?, ?)");
    ["chat", "activities", "prefs", "stats", "faceSessions"].forEach((key) => {
      if (state[key] !== undefined) insS.run(userId, key, JSON.stringify(state[key]).slice(0, 300000));
    });
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/* ================= HTTP helpers ================= */
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body), "Cache-Control": "no-store" });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) { reject(new Error("payload too large")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e || "");

async function handleApi(req, res, url) {
  const route = url.pathname;

  if (route === "/api/register" && req.method === "POST") {
    const { name, email, password } = await readBody(req);
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (cleanName.length < 2) return sendJson(res, 400, { error: "Please enter your name." });
    if (!validEmail(cleanEmail)) return sendJson(res, 400, { error: "Please enter a valid email address." });
    if (!password || String(password).length < 6) return sendJson(res, 400, { error: "Password must be at least 6 characters." });
    const exists = db.prepare("SELECT id FROM users WHERE email = ?").get(cleanEmail);
    if (exists) return sendJson(res, 409, { error: "An account with this email already exists. Try logging in." });
    const info = db.prepare("INSERT INTO users (name, email, pass, created_at) VALUES (?, ?, ?, ?)").run(cleanName, cleanEmail, hashPassword(String(password)), Date.now());
    const user = { id: info.lastInsertRowid, name: cleanName, email: cleanEmail };
    return sendJson(res, 200, { token: createSession(user.id), user: publicUser(user) });
  }

  if (route === "/api/login" && req.method === "POST") {
    const { email, password } = await readBody(req);
    const cleanEmail = String(email || "").trim().toLowerCase();
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(cleanEmail);
    if (!user) return sendJson(res, 401, { error: "No account found for this email. Try signing up first." });
    if (!verifyPassword(String(password || ""), user.pass)) return sendJson(res, 401, { error: "Incorrect password. Please try again." });
    return sendJson(res, 200, { token: createSession(user.id), user: publicUser(user) });
  }

  if (route === "/api/demo" && req.method === "POST") {
    const email = "demo@emovision.app";
    let user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user) {
      const info = db.prepare("INSERT INTO users (name, email, pass, created_at) VALUES (?, ?, ?, ?)").run("Demo User", email, hashPassword("demo1234"), Date.now());
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(info.lastInsertRowid);
    }
    return sendJson(res, 200, { token: createSession(user.id), user: publicUser(user) });
  }

  if (route === "/api/reset" && req.method === "POST") {
    // Demo-grade reset (no email verification). Production: use Supabase Auth reset emails.
    const { email, password } = await readBody(req);
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!password || String(password).length < 6) return sendJson(res, 400, { error: "Password must be at least 6 characters." });
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(cleanEmail);
    if (!user) return sendJson(res, 404, { error: "No account found for this email." });
    db.prepare("UPDATE users SET pass = ? WHERE id = ?").run(hashPassword(String(password)), user.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    return sendJson(res, 200, { ok: true });
  }

  if (route === "/api/google" && req.method === "POST") {
    // Verify a Google ID token (Google Identity Services) and start a session.
    const { credential, clientId } = await readBody(req);
    if (!credential) return sendJson(res, 400, { error: "Missing Google credential." });
    const expectedAud = process.env.GOOGLE_CLIENT_ID || String(clientId || "").trim() || DEFAULT_GOOGLE_CLIENT_ID;
    if (!expectedAud) return sendJson(res, 500, { error: "Google sign-in is not configured on the server (GOOGLE_CLIENT_ID missing)." });
    let info;
    try {
      const vr = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(String(credential))}`);
      info = await vr.json();
      if (!vr.ok) return sendJson(res, 401, { error: "Invalid Google credential." });
    } catch (e) {
      return sendJson(res, 502, { error: "Could not verify Google credential." });
    }
    if (info.aud !== expectedAud) return sendJson(res, 401, { error: "Google credential is for a different app." });
    if (!info.email || info.email_verified === false || info.email_verified === "false") return sendJson(res, 401, { error: "Google email is not verified." });
    const email = String(info.email).toLowerCase();
    const name = String(info.name || email.split("@")[0]).slice(0, 60);
    let user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user) {
      const inf = db.prepare("INSERT INTO users (name, email, pass, created_at) VALUES (?, ?, ?, ?)").run(name, email, "GOOGLE_ACCOUNT", Date.now());
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(inf.lastInsertRowid);
    }
    return sendJson(res, 200, { token: createSession(user.id), user: publicUser(user) });
  }

  if (route === "/api/google-access" && req.method === "POST") {
    // Verify an OAuth access token (popup flow fallback when One Tap/FedCM is unavailable).
    const { accessToken, clientId } = await readBody(req);
    if (!accessToken) return sendJson(res, 400, { error: "Missing Google access token." });
    const expectedAud = process.env.GOOGLE_CLIENT_ID || String(clientId || "").trim() || DEFAULT_GOOGLE_CLIENT_ID;
    if (!expectedAud) return sendJson(res, 500, { error: "Google sign-in is not configured on the server (GOOGLE_CLIENT_ID missing)." });
    let info, profile;
    try {
      const tr = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(String(accessToken))}`);
      info = await tr.json();
      if (!tr.ok) return sendJson(res, 401, { error: "Invalid Google access token." });
      if (info.aud !== expectedAud) return sendJson(res, 401, { error: "Google credential is for a different app." });
      const ur = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } });
      profile = await ur.json();
      if (!ur.ok || !profile.email) return sendJson(res, 401, { error: "Could not fetch Google profile." });
    } catch (e) {
      return sendJson(res, 502, { error: "Could not verify Google access token." });
    }
    const email = String(profile.email).toLowerCase();
    const name = String(profile.name || email.split("@")[0]).slice(0, 60);
    let user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user) {
      const inf = db.prepare("INSERT INTO users (name, email, pass, created_at) VALUES (?, ?, ?, ?)").run(name, email, "GOOGLE_ACCOUNT", Date.now());
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(inf.lastInsertRowid);
    }
    return sendJson(res, 200, { token: createSession(user.id), user: publicUser(user) });
  }

  const user = userFromRequest(req);
  if (!user) return sendJson(res, 401, { error: "Not signed in." });

  if (route === "/api/me" && req.method === "GET") {
    return sendJson(res, 200, { user: publicUser(user), sync: getSyncData(user.id) });
  }

  const userReportsDir = (kind) => {
    const safeEmail = String(user.email || user.id).replace(/[^a-z0-9@._-]/gi, "_");
    return path.join(REPORTS_ROOT, safeEmail, kind === "voice-session" ? "voice" : "face");
  };

  if (route === "/api/reports" && req.method === "POST") {
    const { kind, filename, content, contentBase64 } = await readBody(req);
    if (!["face-session", "voice-session"].includes(kind)) return sendJson(res, 400, { error: "Unknown report kind." });
    let buffer = null;
    if (typeof contentBase64 === "string" && contentBase64) {
      buffer = Buffer.from(contentBase64, "base64");
      if (buffer.length > 2000000) return sendJson(res, 413, { error: "Report too large." });
    } else if (typeof content === "string" && content) {
      if (content.length > 1000000) return sendJson(res, 413, { error: "Report too large." });
      buffer = Buffer.from(content, "utf8");
    } else {
      return sendJson(res, 400, { error: "Missing report content." });
    }
    const dir = userReportsDir(kind);
    fs.mkdirSync(dir, { recursive: true });
    const base = path.basename(String(filename || "report.md")).replace(/[^a-zA-Z0-9._-]/g, "_") || "report.md";
    const filePath = path.join(dir, base);
    fs.writeFileSync(filePath, buffer);
    const info = db.prepare("INSERT INTO reports (user_id, kind, filename, created_at) VALUES (?, ?, ?, ?)").run(user.id, kind, base, Date.now());
    return sendJson(res, 200, { ok: true, id: info.lastInsertRowid, kind, filename: base, folder: path.relative(ROOT, filePath) });
  }

  if (route === "/api/reports" && req.method === "GET") {
    const rows = db.prepare("SELECT id, kind, filename, created_at FROM reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 100").all(user.id);
    return sendJson(res, 200, { reports: rows });
  }

  if (route.startsWith("/api/reports/") && route.endsWith("/download") && req.method === "GET") {
    const id = Number(route.split("/")[3]);
    const row = db.prepare("SELECT * FROM reports WHERE id = ? AND user_id = ?").get(id, user.id);
    if (!row) return sendJson(res, 404, { error: "Report not found." });
    const filePath = path.join(userReportsDir(row.kind), row.filename);
    fs.readFile(filePath, (err, data) => {
      if (err) return sendJson(res, 404, { error: "Report file missing." });
      const mime = row.filename.toLowerCase().endsWith(".pdf") ? "application/pdf" : "text/markdown; charset=utf-8";
      res.writeHead(200, { "Content-Type": mime, "Content-Disposition": `attachment; filename="${row.filename}"`, "Cache-Control": "no-store" });
      res.end(data);
    });
    return;
  }

  if (route === "/api/profile" && req.method === "PUT") {
    const { name, email } = await readBody(req);
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (cleanName.length < 2) return sendJson(res, 400, { error: "Please enter your name (2+ characters)." });
    if (!validEmail(cleanEmail)) return sendJson(res, 400, { error: "Please enter a valid email." });
    const dup = db.prepare("SELECT id FROM users WHERE email = ? AND id != ?").get(cleanEmail, user.id);
    if (dup) return sendJson(res, 409, { error: "That email is already in use." });
    db.prepare("UPDATE users SET name = ?, email = ? WHERE id = ?").run(cleanName, cleanEmail, user.id);
    return sendJson(res, 200, { user: { name: cleanName, email: cleanEmail } });
  }

  if (route === "/api/sync" && req.method === "PUT") {
    const payload = await readBody(req);
    replaceSyncData(user.id, payload);
    return sendJson(res, 200, { ok: true, detections: (payload.detections || []).length });
  }

  if (route === "/api/logout" && req.method === "POST") {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return sendJson(res, 200, { ok: true });
  }

  if (route === "/api/account" && req.method === "DELETE") {
    db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: "Unknown API route." });
}

/* ================= Static file server ================= */
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8",
  ".pdf": "application/pdf", ".csv": "text/csv; charset=utf-8", ".sql": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".ico": "image/x-icon", ".webp": "image/webp", ".woff": "font/woff", ".woff2": "font/woff2",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    let pathname = decodeURIComponent(url.pathname);

    if (pathname === "/healthz") {
      return sendJson(res, 200, { status: "ok", app: "Emotion Visualization Dashboard", db: "sqlite", time: new Date().toISOString() });
    }
    if (pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    if (pathname === "/") pathname = "/index.html";
    const filePath = path.join(ROOT, pathname);
    const insideRoot = filePath === ROOT || filePath.startsWith(ROOT + path.sep);
    if (!insideRoot) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Forbidden");
    }

    fs.stat(filePath, (err, stat) => {
      if (!err && stat.isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME[ext] || "application/octet-stream",
          "Content-Length": stat.size,
          "Cache-Control": [".html", ".js", ".css"].includes(ext) ? "no-cache" : "public, max-age=3600",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "same-origin",
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      if (!path.extname(pathname)) {
        fs.readFile(path.join(ROOT, "index.html"), (readErr, data) => {
          if (readErr) { res.writeHead(500); return res.end("Server error"); }
          res.writeHead(200, { "Content-Type": MIME[".html"], "Cache-Control": "no-cache" });
          res.end(data);
        });
        return;
      }
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
    });
  } catch (e) {
    if (!res.headersSent) sendJson(res, 400, { error: String(e && e.message || "Bad request") });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Emotion Visualization Dashboard server listening on http://${HOST}:${PORT} (API: /api, health: /healthz, db: ${DB_PATH})`);
});

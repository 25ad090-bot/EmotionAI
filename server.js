"use strict";
/**
 * EmotionAI production server (zero dependencies — Node.js built-ins only).
 * Serves the static app from this folder and exposes a health check.
 *
 * Run:        npm start            (PORT env var, default 8080)
 * Docker:     docker build -t emotionai . && docker run -p 8080:8080 emotionai
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".pdf": "application/pdf",
  ".csv": "text/csv; charset=utf-8",
  ".sql": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function send(res, status, type, body, cache) {
  res.writeHead(status, {
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    ...(cache ? { "Cache-Control": cache } : {}),
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    let pathname = decodeURIComponent(url.pathname);

    if (pathname === "/healthz") {
      send(res, 200, "application/json", JSON.stringify({ status: "ok", app: "EmotionAI", time: new Date().toISOString() }));
      return;
    }

    if (pathname === "/") pathname = "/index.html";

    const filePath = path.join(ROOT, pathname);
    const insideRoot = filePath === ROOT || filePath.startsWith(ROOT + path.sep);
    if (!insideRoot) {
      send(res, 403, "text/plain; charset=utf-8", "Forbidden");
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (!err && stat.isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const cache = ext === ".html" ? "no-cache" : "public, max-age=3600";
        res.writeHead(200, {
          "Content-Type": MIME[ext] || "application/octet-stream",
          "Content-Length": stat.size,
          "Cache-Control": cache,
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "same-origin",
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      // SPA-style fallback for extensionless paths
      if (!path.extname(pathname)) {
        const indexPath = path.join(ROOT, "index.html");
        fs.readFile(indexPath, (readErr, data) => {
          if (readErr) send(res, 500, "text/plain; charset=utf-8", "Server error");
          else send(res, 200, MIME[".html"], data, "no-cache");
        });
        return;
      }
      send(res, 404, "text/plain; charset=utf-8", "Not found");
    });
  } catch (e) {
    send(res, 500, "text/plain; charset=utf-8", "Internal server error");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`EmotionAI server listening on http://${HOST}:${PORT} (health: /healthz)`);
});

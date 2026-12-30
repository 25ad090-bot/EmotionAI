"use strict";

/* ================= Core data ================= */
const EMOTIONS = ["neutral", "happy", "sad", "angry", "fear", "surprise", "disgust"];
const EMO_META = {
  neutral:  { label: "Neutral",  icon: "😐", color: "#94a3b8" },
  happy:    { label: "Happy",    icon: "😊", color: "#facc15" },
  sad:      { label: "Sad",      icon: "😢", color: "#60a5fa" },
  angry:    { label: "Angry",    icon: "😠", color: "#f87171" },
  fear:     { label: "Fear",     icon: "😨", color: "#c084fc" },
  surprise: { label: "Surprise", icon: "😮", color: "#fb923c" },
  disgust:  { label: "Disgust",  icon: "🤢", color: "#4ade80" },
};
const VALENCE_AROUSAL = {
  happy: [0.85, 0.55], surprise: [0.25, 0.9], neutral: [0, 0],
  sad: [-0.7, -0.5], fear: [-0.55, 0.75], angry: [-0.85, 0.85], disgust: [-0.6, 0.25],
};
const LS_DET = "emoVisionDetectionsV1";
const LS_STATS = "emoVisionStatsV1";
const FACE_MODELS_URL = "https://justadudewhohacks.github.io/face-api.js/models";

const $ = (id) => document.getElementById(id);
const cssVar = (name, fallback) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
};
const isDarkTheme = () => document.documentElement.dataset.theme !== "light";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); };
const fmtTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const fmtWhen = (ts) => {
  const sameDay = dayKey(ts) === dayKey(Date.now());
  return (sameDay ? "" : new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" }) + " ") + fmtTime(ts);
};

function emptyScores() { const s = {}; EMOTIONS.forEach((e) => { s[e] = 0; }); return s; }
function normalizeScores(obj) {
  const s = emptyScores();
  EMOTIONS.forEach((e) => { s[e] = Math.max(0, Number(obj && obj[e]) || 0); });
  const sum = Object.values(s).reduce((a, b) => a + b, 0);
  if (sum <= 0) { s.neutral = 1; return s; }
  EMOTIONS.forEach((e) => { s[e] /= sum; });
  return s;
}
function dominantOf(scores) {
  let best = "neutral", bv = -1;
  EMOTIONS.forEach((e) => { if (scores[e] > bv) { bv = scores[e]; best = e; } });
  return { emotion: best, confidence: bv };
}
function makeScores(dominant, conf) {
  const s = emptyScores();
  const rest = 1 - conf;
  EMOTIONS.forEach((e) => { s[e] = e === dominant ? conf : rest / (EMOTIONS.length - 1); });
  return s;
}
function mulberry(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ================= Storage + seed ================= */
let detections = [];
let stats = { faceScans: 0, scansDate: dayKey(Date.now()) };

function seedDetections() {
  const now = Date.now();
  const specs = [
    { agoH: 26, source: "text",   emotion: "sad",      conf: 0.72, detail: "Horrible experience, I am disappointed" },
    { agoH: 25, source: "text",   emotion: "happy",    conf: 0.84, detail: "This exceeded my expectations!" },
    { agoH: 22, source: "sample", emotion: "neutral",  conf: 0.68, detail: "Sample face scan" },
    { agoH: 18, source: "text",   emotion: "fear",     conf: 0.61, detail: "I feel anxious about tomorrow" },
    { agoH: 9,  source: "sample", emotion: "happy",    conf: 0.88, detail: "Sample face scan" },
    { agoH: 7,  source: "text",   emotion: "angry",    conf: 0.79, detail: "Frustrating service, very annoying" },
    { agoH: 5,  source: "voice",  emotion: "surprise", conf: 0.66, detail: "Voice tone · pitch 248 Hz" },
    { agoH: 3,  source: "sample", emotion: "happy",    conf: 0.91, detail: "Sample face scan" },
    { agoH: 2,  source: "text",   emotion: "happy",    conf: 0.82, detail: "What a wonderful, joyful day!" },
    { agoH: 1,  source: "sample", emotion: "neutral",  conf: 0.74, detail: "Sample face scan" },
  ];
  return specs.map((s, i) => ({
    id: "seed" + i, ts: now - s.agoH * 3600000, source: s.source,
    emotion: s.emotion, confidence: s.conf, scores: makeScores(s.emotion, s.conf), detail: s.detail,
  })).sort((a, b) => a.ts - b.ts);
}
function storageUserId() {
  try {
    const s = JSON.parse(localStorage.getItem("emoVisionSessionV1"));
    return s && s.email ? s.email : "guest";
  } catch (e) { return "guest"; }
}
function detKey() { return LS_DET + ":" + storageUserId(); }
function statKey() { return LS_STATS + ":" + storageUserId(); }
function loadAll() {
  try {
    const perUser = localStorage.getItem(detKey());
    if (perUser === null) {
      const shared = localStorage.getItem(LS_DET);
      if (shared !== null) {
        localStorage.setItem(detKey(), shared);
        detections = JSON.parse(shared) || [];
      } else {
        detections = seedDetections();
        localStorage.setItem(detKey(), JSON.stringify(detections));
      }
    } else {
      detections = JSON.parse(perUser) || [];
    }
  } catch (e) { detections = []; }
  try {
    const perUserStats = localStorage.getItem(statKey());
    if (perUserStats === null && localStorage.getItem(LS_STATS) !== null) {
      localStorage.setItem(statKey(), localStorage.getItem(LS_STATS));
      stats = JSON.parse(localStorage.getItem(LS_STATS));
    } else if (perUserStats !== null) {
      stats = JSON.parse(perUserStats);
    }
  } catch (e) { /* keep defaults */ }
  if (stats.scansDate !== dayKey(Date.now())) { stats = { faceScans: 0, scansDate: dayKey(Date.now()) }; }
  if (!localStorage.getItem(statKey())) { stats.faceScans = 17; saveStats(); }
}
function saveDetections() { try { localStorage.setItem(detKey(), JSON.stringify(detections.slice(-400))); } catch (e) {} }
function saveStats() { try { localStorage.setItem(statKey(), JSON.stringify(stats)); } catch (e) {} }

function addDetection(source, scoresInput, detail, extra) {
  const scores = normalizeScores(scoresInput);
  const dom = dominantOf(scores);
  detections.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    ts: Date.now(), source, emotion: dom.emotion, confidence: dom.confidence, scores, detail: detail || "",
    userId: (typeof currentUser !== "undefined" && currentUser) ? currentUser.email : "guest",
    trigger: (extra && extra.trigger) || "",
    correctedEmotion: null,
  });
  if (detections.length > 400) detections = detections.slice(-400);
  saveDetections();
  queueSync();
  renderAll();
  return dom;
}
function bumpFaceScan() {
  if (stats.scansDate !== dayKey(Date.now())) stats = { faceScans: 0, scansDate: dayKey(Date.now()) };
  stats.faceScans += 1;
  saveStats();
  /* today's scan total is shown in the camera card */
  $("scanCountLabel").textContent = "Scans: " + stats.faceScans;
}

/* ================= Rendering: KPIs, probabilities, analytics ================= */
function renderKPIs() {
  $("scanCountLabel").textContent = "Scans: " + stats.faceScans;
  $("kTotal").textContent = detections.length.toLocaleString();
  const todayDets = detections.filter((d) => dayKey(d.ts) === dayKey(Date.now()));
  const todayLast = todayDets[todayDets.length - 1];
  const tm = $("kTodayMood");
  if (tm) tm.textContent = todayLast ? EMO_META[todayLast.emotion].label : "—";
  const tsub = $("kTodaySub");
  if (tsub) tsub.textContent = todayLast ? "via " + todayLast.source + " · " + fmtTime(todayLast.ts) : "no check-in yet today";
  const totalSub = $("kTotalSub");
  if (totalSub) totalSub.textContent = "+" + todayDets.length + " today";
  const weekAgoK = Date.now() - 7 * 86400000;
  const weekK = detections.filter((d) => d.ts >= weekAgoK);
  $("kPositive").textContent = positivePct(weekK.length ? weekK : detections) + "%";
  const psub = $("kPositiveSub");
  if (psub) psub.textContent = weekK.length ? "last 7 days" : "all time";
  const top = topOf(detections);
  $("kTrending").textContent = top ? EMO_META[top.emotion].label : "—";
  const trSub = $("kTrendingSub");
  if (trSub) trSub.textContent = top ? top.count + " record(s)" : "no records";
  const note = $("updatedNote");
  if (note) note.textContent = "Last updated: " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function renderProbabilities(scores) {
  const box = $("probList");
  const badge = $("dominantBadge");
  if (!scores) {
    box.innerHTML = EMOTIONS.map((e) =>
      `<div class="prob-row"><span class="pname">${EMO_META[e].icon} ${EMO_META[e].label}</span><div class="prob-track"><i style="width:0%;background:${EMO_META[e].color}"></i></div><span class="prob-val">—</span></div>`
    ).join("");
    badge.classList.add("hidden");
    return;
  }
  const sorted = EMOTIONS.slice().sort((a, b) => scores[b] - scores[a]);
  box.innerHTML = sorted.map((e) =>
    `<div class="prob-row"><span class="pname">${EMO_META[e].icon} ${EMO_META[e].label}</span><div class="prob-track"><i style="width:${(scores[e] * 100).toFixed(1)}%;background:${EMO_META[e].color}"></i></div><span class="prob-val">${Math.round(scores[e] * 100)}%</span></div>`
  ).join("");
  const dom = dominantOf(scores);
  badge.textContent = EMO_META[dom.emotion].icon + " " + EMO_META[dom.emotion].label + " · " + Math.round(dom.confidence * 100) + "%";
  badge.style.background = EMO_META[dom.emotion].color;
  badge.style.color = dom.emotion === "happy" ? "#1c1917" : "#fff";
  badge.classList.remove("hidden");
}

let distChart = null, timelineChart = null;
function renderDistChart() {
  const counts = {};
  EMOTIONS.forEach((e) => { counts[e] = 0; });
  filteredDetections().forEach((d) => { counts[d.emotion] = (counts[d.emotion] || 0) + 1; });
  $("distLegend").innerHTML = EMOTIONS.filter((e) => counts[e] > 0)
    .map((e) => `<span><i style="background:${EMO_META[e].color}"></i>${EMO_META[e].label} · ${counts[e]}</span>`).join("") || "<span>No detections yet</span>";
  if (typeof Chart === "undefined") return;
  if (distChart) distChart.destroy();
  distChart = new Chart($("distChart"), {
    type: "doughnut",
    data: {
      labels: EMOTIONS.map((e) => EMO_META[e].label),
      datasets: [{ data: EMOTIONS.map((e) => counts[e]), backgroundColor: EMOTIONS.map((e) => EMO_META[e].color), borderColor: cssVar("--card", "#101827"), borderWidth: 3 }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, cutout: "62%" },
  });
}

function renderTimeline() {
  const recent = filteredDetections().slice(-40);
  const present = EMOTIONS.filter((e) => recent.some((d) => d.scores && d.scores[e] > 0.03));
  if (typeof Chart === "undefined") return;
  if (timelineChart) timelineChart.destroy();
  timelineChart = new Chart($("timelineChart"), {
    type: "line",
    data: {
      labels: recent.map((d) => fmtTime(d.ts)),
      datasets: present.map((e) => ({
        label: EMO_META[e].label,
        data: recent.map((d) => d.scores ? +(d.scores[e] || 0).toFixed(3) : 0),
        borderColor: EMO_META[e].color, backgroundColor: EMO_META[e].color,
        borderWidth: 2, pointRadius: 0, tension: 0.35,
      })),
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        y: { min: 0, max: 1, grid: { color: cssVar("--border", "#22345c") }, ticks: { color: cssVar("--muted", "#8ea0bd") } },
        x: { grid: { display: false }, ticks: { color: cssVar("--muted", "#8ea0bd"), maxTicksLimit: 8 } },
      },
      plugins: { legend: { labels: { color: "#cbd5e1", boxWidth: 12, usePointStyle: true } } },
    },
  });
}

function drawWheel() {
  const canvas = $("wheelCanvas");
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || 320, H = 300;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const padL = 36, padR = 14, padT = 16, padB = 30;
  const pw = W - padL - padR, ph = H - padT - padB;
  const X = (v) => padL + ((v + 1) / 2) * pw;
  const Y = (a) => padT + ((1 - (a + 1) / 2)) * ph;
  // quadrant tints
  ctx.fillStyle = "rgba(250,204,21,0.10)";  ctx.fillRect(X(0), padT, pw / 2, ph / 2);          // happy
  ctx.fillStyle = "rgba(239,68,68,0.10)";   ctx.fillRect(padL, padT, pw / 2, ph / 2);          // angry/fear
  ctx.fillStyle = "rgba(96,165,250,0.10)";  ctx.fillRect(padL, padT + ph / 2, pw / 2, ph / 2); // sad
  ctx.fillStyle = "rgba(45,212,191,0.10)";  ctx.fillRect(X(0), padT + ph / 2, pw / 2, ph / 2); // calm
  // axes
  ctx.strokeStyle = isDarkTheme() ? "rgba(255,255,255,0.38)" : "rgba(28,25,23,0.35)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(padL + pw, Y(0)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(X(0), padT); ctx.lineTo(X(0), padT + ph); ctx.stroke();
  ctx.strokeStyle = isDarkTheme() ? "rgba(255,255,255,0.12)" : "rgba(28,25,23,0.14)";
  ctx.strokeRect(padL, padT, pw, ph);
  ctx.font = "600 11px Inter"; ctx.fillStyle = cssVar("--text", "#e8eef8");
  ctx.fillText("Happy / Excited", X(0.04), padT + 14);
  ctx.fillText("Angry / Fear", padL + 6, padT + 14);
  ctx.fillText("Sad", padL + 6, padT + ph - 8);
  ctx.fillText("Calm", X(0.04), padT + ph - 8);
  ctx.fillStyle = cssVar("--muted", "#8ea0bd"); ctx.font = "11px Inter";
  ctx.fillText("Valence →", padL + pw - 62, H - 8);
  ctx.save(); ctx.translate(12, padT + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center"; ctx.fillText("Arousal →", 0, 0); ctx.restore();
  // points (deterministic jitter from id)
  const hash = (s) => { let h = 0; const str = String(s); for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 997; return h; };
  filteredDetections().slice(-150).forEach((d) => {
    const base = VALENCE_AROUSAL[d.emotion] || [0, 0];
    const j1 = ((hash(d.id) % 21) - 10) / 100, j2 = ((hash(d.id + "x") % 21) - 10) / 100;
    const v = Math.max(-1, Math.min(1, base[0] + j1));
    const a = Math.max(-1, Math.min(1, base[1] + j2));
    ctx.beginPath();
    ctx.arc(X(v), Y(a), 4.5, 0, Math.PI * 2);
    ctx.fillStyle = EMO_META[d.emotion].color;
    ctx.fill();
    ctx.strokeStyle = cssVar("--card", "#101827"); ctx.lineWidth = 1.2; ctx.stroke();
  });
}

function renderLog() {
  const body = $("logBody");
  const rows = filteredDetections().slice(-14).reverse();
  if (!rows.length) {
    body.innerHTML = '<tr class="empty-row"><td colspan="9">No detections match the current filters — try the camera, text analyzer or microphone above.</td></tr>';
    return;
  }
  body.innerHTML = rows.map((d, i) => {
    const va = VALENCE_AROUSAL[d.emotion] || [0, 0];
    const vClass = va[0] > 0.1 ? "val-pos" : va[0] < -0.1 ? "val-neg" : "val-neu";
    return `<tr><td>${detections.length - i}</td><td>${fmtWhen(d.ts)}</td>` +
      `<td><span class="src-badge src-${esc(d.source)}">${esc(d.source)}</span></td>` +
      `<td class="emo-cell" style="color:${EMO_META[d.emotion].color}">${EMO_META[d.emotion].icon} ${EMO_META[d.emotion].label}</td>` +
      `<td><span class="conf-pill">${Math.round(d.confidence * 100)}%</span></td>` +
      `<td class="${vClass}">${va[0].toFixed(2)}</td><td>${va[1].toFixed(2)}</td>` +
      `<td>${esc(d.detail || "")}</td><td><button type="button" class="mini-btn danger" data-del-det="${d.id}">Delete</button></td></tr>`;
  }).join("");
}

function renderRecentText() {
  const list = $("recentPredictions");
  const items = detections.filter((d) => d.source === "text").slice(-5).reverse();
  list.innerHTML = items.length
    ? items.map((d) => {
        const meta = EMO_META[d.emotion];
        const cls = d.emotion === "happy" || d.emotion === "surprise" ? "pos" : (d.emotion === "neutral" ? "neu" : "neg");
        return `<li>${fmtTime(d.ts)} <b class="${cls}">${meta.label}</b> “${esc((d.detail || "").slice(0, 60))}”</li>`;
      }).join("")
    : '<li>No text predictions yet.</li>';
}

function renderAll() {
  renderKPIs();
  renderDistChart();
  renderTimeline();
  drawWheel();
  renderLog();
  renderRecentText();
  renderCheckinExtras();
  renderNewPages();
  if (typeof renderFaceSessionUI === "function") renderFaceSessionUI();
}

/* ================= Live face detection ================= */
const video = $("camVideo"), placeholder = $("camPlaceholder"), faceBox = $("faceBox"), faceBoxLabel = $("faceBoxLabel");
let camStream = null, camTimer = null, camMode = null, modelsReady = false, lastFaceEmotion = null, noFaceStreak = 0, camBusy = false;
let demoScores = null;

function setCamStatus(text, cls) {
  const el = $("camStatus");
  el.textContent = text;
  el.className = "status-pill" + (cls ? " " + cls : "");
}

async function loadFaceModels() {
  if (modelsReady) return;
  if (typeof faceapi === "undefined") throw new Error("face-api unavailable");
  await Promise.race([
    Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(FACE_MODELS_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(FACE_MODELS_URL),
      faceapi.nets.faceExpressionNet.loadFromUri(FACE_MODELS_URL),
    ]),
    new Promise((_, rej) => setTimeout(() => rej(new Error("model load timeout")), 20000)),
  ]);
  modelsReady = true;
}

async function startCamera() {
  $("startCamBtn").disabled = true;
  setCamStatus("Loading model…", "");
  $("camHint").textContent = "Loading the face-detection model (needs internet)…";
  try {
    await loadFaceModels();
  } catch (e) {
    startDemo("AI model could not be loaded — demo simulation is running instead.");
    return;
  }
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 960 }, audio: false });
  } catch (e) {
    startDemo("Camera unavailable or permission denied — demo simulation is running instead.");
    return;
  }
  camMode = "live";
  video.srcObject = camStream;
  video.style.display = "block";
  placeholder.classList.add("hidden");
  setCamStatus("● Live", "live");
  $("camHint").textContent = "Position your face in the camera view for emotion detection";
  $("stopCamBtn").disabled = false;
  camTimer = setInterval(analyzeFrame, 750);
  startFaceSession("live");
}

async function analyzeFrame() {
  if (video.readyState < 2 || camBusy) return;
  camBusy = true;
  try {
    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 });
    // NOTE: detectSingleFace + chain works reliably; detectAllFaces+expressions returns [] in face-api 0.22.2 (verified live).
    const det = await faceapi.detectSingleFace(video, opts).withFaceLandmarks().withFaceExpressions();
    bumpFaceScan();
    if (!det) {
      noFaceStreak += 1;
      faceBox.classList.add("hidden");
      renderProbabilities(null);
      if (noFaceStreak >= 3) $("camHint").textContent = "No face detected yet — center your face in the frame, look at the camera, and improve the lighting.";
      return;
    }
    noFaceStreak = 0;
    $("camHint").textContent = "Position your face in the camera view for emotion detection";
    // det is the single best face from detectSingleFace
    const raw = det.expressions || {};
    const scores = normalizeScores({
      neutral: raw.neutral, happy: raw.happy, sad: raw.sad, angry: raw.angry,
      fear: raw.fearful, surprise: raw.surprised, disgust: raw.disgusted,
    });
    // facial movement intensity: mean landmark displacement vs previous frame (pixels/frame)
    let movement = 0;
    const pts = det.landmarks && det.landmarks.positions;
    if (pts && prevLandmarks && pts.length === prevLandmarks.length) {
      let sum = 0;
      pts.forEach((p, i) => { const q = prevLandmarks[i]; sum += Math.hypot(p.x - q.x, p.y - q.y); });
      movement = sum / pts.length;
    }
    if (pts) prevLandmarks = pts.map((p) => ({ x: p.x, y: p.y }));
    // position the overlay box (video is mirrored + object-fit: cover)
    // chained result shape: det.detection.box (det.box is undefined in face-api 0.22.2)
    const box = det.box || (det.detection && det.detection.box);
    if (!box) return;
    const stage = $("stage").getBoundingClientRect();
    const scale = Math.max(stage.width / video.videoWidth, stage.height / video.videoHeight);
    const offX = (video.videoWidth * scale - stage.width) / 2;
    const offY = (video.videoHeight * scale - stage.height) / 2;
    const cssW = box.width * scale, cssH = box.height * scale;
    const cssX = box.x * scale - offX;
    const left = stage.width - cssX - cssW;
    faceBox.style.left = left + "px";
    faceBox.style.top = (box.y * scale - offY) + "px";
    faceBox.style.width = cssW + "px";
    faceBox.style.height = cssH + "px";
    const dom = dominantOf(scores);
    faceBoxLabel.textContent = EMO_META[dom.emotion].icon + " " + EMO_META[dom.emotion].label + " " + Math.round(dom.confidence * 100) + "%";
    faceBox.classList.remove("hidden");
    renderProbabilities(scores);
    if (dom.emotion !== lastFaceEmotion) {
      lastFaceEmotion = dom.emotion;
      addDetection("face", scores, "Face scan · " + Math.round(dom.confidence * 100) + "% " + EMO_META[dom.emotion].label);
    }
    trackFaceEmotion(dom.emotion, dom.confidence, movement);
  } catch (e) { /* transient frame errors are ignored */ } finally { camBusy = false; }
}

function startDemo(reason) {
  camMode = "demo";
  demoScores = makeScores("neutral", 0.55);
  placeholder.classList.remove("hidden");
  video.style.display = "none";
  $("camHint").textContent = reason;
  $("demoFace").textContent = "🙂";
  setCamStatus("Demo simulation", "demo");
  $("stopCamBtn").disabled = false;
  faceBox.style.left = "33%"; faceBox.style.top = "16%"; faceBox.style.width = "34%"; faceBox.style.height = "54%";
  faceBox.classList.remove("hidden");
  let tick = 0;
  camTimer = setInterval(() => {
    tick++;
    if (tick % 4 === 0) {
      const pick = EMOTIONS[Math.floor(Math.random() * EMOTIONS.length)];
      demoScores = makeScores(pick, 0.55 + Math.random() * 0.3);
    } else {
      const next = {};
      EMOTIONS.forEach((e) => { next[e] = Math.max(0.02, demoScores[e] + (Math.random() - 0.5) * 0.22); });
      demoScores = normalizeScores(next);
    }
    bumpFaceScan();
    const dom = dominantOf(demoScores);
    $("demoFace").textContent = EMO_META[dom.emotion].icon;
    faceBoxLabel.textContent = EMO_META[dom.emotion].icon + " " + EMO_META[dom.emotion].label + " " + Math.round(dom.confidence * 100) + "%";
    renderProbabilities(demoScores);
    if (dom.emotion !== lastFaceEmotion) {
      lastFaceEmotion = dom.emotion;
      addDetection("face", demoScores, "Demo simulation · " + Math.round(dom.confidence * 100) + "% " + EMO_META[dom.emotion].label);
    }
    trackFaceEmotion(dom.emotion, dom.confidence, 0);
  }, 1400);
  startFaceSession("demo");
}

function stopCamera() {
  if (camTimer) clearInterval(camTimer);
  camTimer = null;
  finalizeFaceSession();
  if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; }
  video.srcObject = null;
  video.style.display = "none";
  placeholder.classList.remove("hidden");
  $("demoFace").textContent = "🙂";
  $("camHint").textContent = "Position your face in the camera view for emotion detection";
  faceBox.classList.add("hidden");
  faceBox.style.cssText = "";
  lastFaceEmotion = null;
  noFaceStreak = 0;
  camMode = null;
  setCamStatus("Idle", "");
  $("startCamBtn").disabled = false;
  $("stopCamBtn").disabled = true;
  renderProbabilities(null);
}

/* ===== Face emotion sessions: movement tracking → storage → analysis → report ===== */
let faceSessions = [];
let faceSession = null;
let prevLandmarks = null;
let fsTimer = null;
let currentFaceReportId = null;

function faceSessionsKey() { return "emoVisionFaceSessionsV1:" + storageUserId(); }
function loadFaceSessions() {
  try { faceSessions = JSON.parse(localStorage.getItem(faceSessionsKey())) || []; } catch (e) { faceSessions = []; }
  if (!Array.isArray(faceSessions)) faceSessions = [];
}
function saveFaceSessions(skipSync) {
  try { localStorage.setItem(faceSessionsKey(), JSON.stringify(faceSessions.slice(-20))); } catch (e) {}
  if (!skipSync) queueSync();
}
function fmtDur(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function startFaceSession(mode) {
  if (faceSession) finalizeFaceSession();
  faceSession = {
    id: "fs" + Date.now().toString(36), startedAt: Date.now(), mode: mode || "live",
    segments: [], current: null, changes: 0, moveSum: 0, moveSamples: 0, peakMoveFrame: 0,
  };
  prevLandmarks = null;
  if (fsTimer) clearInterval(fsTimer);
  fsTimer = setInterval(updateFaceSessionLive, 1000);
  updateFaceSessionLive();
}
function trackFaceEmotion(emotion, confidence, movement) {
  if (!faceSession) return;
  const now = Date.now();
  const mv = Number(movement) || 0;
  faceSession.moveSum += mv;
  faceSession.moveSamples += 1;
  faceSession.peakMoveFrame = Math.max(faceSession.peakMoveFrame || 0, mv);
  const cur = faceSession.current;
  if (cur && cur.emotion === emotion) {
    cur.peak = Math.max(cur.peak || 0, confidence || 0);
    cur.moveSum += mv;
    cur.moveSamples += 1;
    return;
  }
  if (cur) {
    cur.endedAt = now;
    cur.duration = now - cur.startedAt;
    cur.avgMovement = cur.moveSamples ? cur.moveSum / cur.moveSamples : 0;
    faceSession.segments.push(cur);
    faceSession.changes += 1;
  }
  faceSession.current = { emotion, startedAt: now, endedAt: null, duration: 0, peak: confidence || 0, moveSum: mv, moveSamples: 1, avgMovement: 0 };
  updateFaceSessionLive();
}
function sessionShares(sess, nowTs) {
  const totals = {};
  let total = 0;
  (sess.segments || []).forEach((s) => {
    const d = s.duration || 0;
    totals[s.emotion] = (totals[s.emotion] || 0) + d;
    total += d;
  });
  if (sess.current) {
    const d = Math.max(0, (nowTs || Date.now()) - sess.current.startedAt);
    totals[sess.current.emotion] = (totals[sess.current.emotion] || 0) + d;
    total += d;
  }
  return { totals, total };
}
function dominantFromShares(totals) {
  let best = null, bestMs = -1;
  Object.entries(totals).forEach(([e, ms]) => { if (ms > bestMs) { bestMs = ms; best = e; } });
  return best;
}
function finalizeFaceSession() {
  if (!faceSession) return null;
  if (fsTimer) clearInterval(fsTimer);
  fsTimer = null;
  const now = Date.now();
  const cur = faceSession.current;
  if (cur) {
    cur.endedAt = now;
    cur.duration = now - cur.startedAt;
    cur.avgMovement = cur.moveSamples ? cur.moveSum / cur.moveSamples : 0;
    faceSession.segments.push(cur);
    faceSession.current = null;
  }
  prevLandmarks = null;
  if (!faceSession.segments.length) { faceSession = null; renderFaceSessionUI(); return null; }
  const { totals, total } = sessionShares(faceSession, now);
  const dominant = dominantFromShares(totals);
  const sess = {
    id: faceSession.id, startedAt: faceSession.startedAt, endedAt: now, mode: faceSession.mode,
    segments: faceSession.segments, changes: faceSession.changes,
    totalMs: now - faceSession.startedAt,
    dominant, dominantShare: total ? Math.round(((totals[dominant] || 0) / total) * 100) : 0,
    avgMovement: faceSession.moveSamples ? faceSession.moveSum / faceSession.moveSamples : 0,
    peakMovement: faceSession.peakMoveFrame || 0,
  };
  faceSessions.push(sess);
  faceSessions = faceSessions.slice(-20);
  currentFaceReportId = sess.id;
  faceSession = null;
  saveFaceSessions();
  const faceFile = "face-session-" + new Date(sess.startedAt).toISOString().replace(/[:.]/g, "-") + ".md";
  saveReportToServer("face-session", faceFile, buildFaceReportMarkdown(sess)).catch(() => {});
  renderFaceSessionUI();
  showToast("Face session saved — report ready 🎬");
  return sess;
}
function updateFaceSessionLive() {
  const el = $("fsLive");
  if (!el || !faceSession) return;
  const now = Date.now();
  const { totals, total } = sessionShares(faceSession, now);
  const dom = dominantFromShares(totals);
  const domPct = total && dom ? Math.round(((totals[dom] || 0) / total) * 100) : 0;
  const cur = faceSession.current;
  el.innerHTML =
    `Elapsed <strong>${fmtDur(now - faceSession.startedAt)}</strong> · Current <strong>${cur ? EMO_META[cur.emotion].icon + " " + EMO_META[cur.emotion].label : "—"}</strong> · ` +
    `Changes <strong>${faceSession.changes}</strong> · Dominant so far <strong>${dom ? EMO_META[dom].icon + " " + EMO_META[dom].label + " (" + domPct + "%)" : "—"}</strong> · ` +
    `Movement <strong>${(faceSession.moveSamples ? faceSession.moveSum / faceSession.moveSamples : 0).toFixed(2)} px/frame</strong>`;
}
function selectedFaceSession() {
  return faceSessions.find((s) => s.id === currentFaceReportId) || faceSessions[faceSessions.length - 1] || null;
}
function renderFaceSessionUI() {
  const status = $("fsStatus"), live = $("fsLive"), list = $("faceSessionList"), section = $("faceReportSection");
  if (!status || !list) return;
  if (faceSession) {
    status.textContent = "● Recording session";
    status.className = "status-pill live";
  } else if (faceSessions.length) {
    status.textContent = faceSessions.length + " session(s) saved";
    status.className = "status-pill";
    if (live) live.textContent = "Last session analysed below — start the camera again to record a new one.";
  } else {
    status.textContent = "No session";
    status.className = "status-pill";
  }
  const reportBtn = $("faceReportBtn");
  if (reportBtn) reportBtn.classList.toggle("hidden", !faceSessions.length);
  list.innerHTML = faceSessions.length
    ? faceSessions.slice().reverse().map((s) => {
        const meta = EMO_META[s.dominant] || EMO_META.neutral;
        return `<li class="clickable" data-fs-view="${s.id}" title="View report"><span class="dl-ico">${meta.icon}</span>` +
          `<span class="dl-main"><strong>${meta.label} · ${fmtDur(s.totalMs)}</strong><small>${fmtWhen(s.startedAt)} · ${s.changes} emotion change(s) · ${s.mode === "demo" ? "Demo simulation" : "Live camera"}</small></span>` +
          `<button type="button" class="mini-btn" data-fs-csv="${s.id}" title="Download CSV">CSV</button>` +
          `<button type="button" class="mini-btn" data-fs-pdf="${s.id}" title="Print / PDF">PDF</button></li>`;
      }).join("")
    : '<li><span class="dl-main">No sessions yet — your first camera session will appear here.</span></li>';
  const sel = selectedFaceSession();
  if (section) section.classList.toggle("hidden", !sel);
  if (sel) renderFaceReport(sel);
}
function renderFaceReport(sess) {
  const summary = $("faceReportSummary"), timeline = $("faceSegmentTimeline"), body = $("faceSegmentBody");
  if (!summary || !timeline || !body) return;
  const meta = EMO_META[sess.dominant] || EMO_META.neutral;
  summary.innerHTML =
    `<div class="fs-summary">` +
    `<span class="fs-chip">⏱ Duration <strong>${fmtDur(sess.totalMs)}</strong></span>` +
    `<span class="fs-chip">🏆 Dominant <strong>${meta.icon} ${meta.label} (${sess.dominantShare}%)</strong></span>` +
    `<span class="fs-chip">🔄 Emotion changes <strong>${sess.changes}</strong></span>` +
    `<span class="fs-chip">🎭 Segments <strong>${sess.segments.length}</strong></span>` +
    `<span class="fs-chip">📈 Avg movement <strong>${(sess.avgMovement || 0).toFixed(2)} px/frame</strong></span>` +
    `<span class="fs-chip">🚀 Peak movement <strong>${(sess.peakMovement || 0).toFixed(2)} px/frame</strong></span>` +
    `<span class="fs-chip">📷 Mode <strong>${sess.mode === "demo" ? "Demo simulation" : "Live camera"}</strong></span>` +
    `</div>`;
  const total = sess.totalMs || 1;
  timeline.innerHTML = sess.segments.map((s) => {
    const pct = Math.max(1.5, (s.duration / total) * 100);
    const label = EMO_META[s.emotion].label;
    return `<i style="width:${pct.toFixed(1)}%;background:${EMO_META[s.emotion].color}" title="${label} · ${fmtDur(s.duration)}"></i>`;
  }).join("");
  body.innerHTML = sess.segments.map((s, i) => {
    const m = EMO_META[s.emotion];
    return `<tr><td>${i + 1}</td><td>${fmtTime(s.startedAt)}</td>` +
      `<td class="emo-cell" style="color:${m.color}">${m.icon} ${m.label}</td>` +
      `<td>${fmtDur(s.duration)}</td><td>${Math.round((s.duration / total) * 100)}%</td>` +
      `<td><span class="conf-pill">${Math.round((s.peak || 0) * 100)}%</span></td>` +
      `<td>${(s.avgMovement || 0).toFixed(2)}</td></tr>`;
  }).join("");
}
function downloadFaceSessionCSV(sess) {
  if (!sess) return;
  const escCsv = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [["Face Emotion Session Report"], ["Session ID", sess.id], ["Started", new Date(sess.startedAt).toLocaleString()], ["Mode", sess.mode], ["Duration (seconds)", Math.round(sess.totalMs / 1000)], ["Dominant emotion", (EMO_META[sess.dominant] || {}).label || sess.dominant], ["Dominant share (%)", sess.dominantShare], ["Emotion changes", sess.changes], [""], ["Segment", "Emotion", "Started", "Duration (seconds)", "Share (%)", "Peak confidence (%)", "Avg movement (px/frame)"]];
  sess.segments.forEach((s, i) => {
    rows.push([i + 1, (EMO_META[s.emotion] || {}).label || s.emotion, new Date(s.startedAt).toLocaleString(), Math.round(s.duration / 1000), Math.round((s.duration / (sess.totalMs || 1)) * 100), Math.round((s.peak || 0) * 100), (s.avgMovement || 0).toFixed(2)]);
  });
  const blob = new Blob([rows.map((r) => r.map(escCsv).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "face-session-" + sess.id + ".csv";
  a.click();
  URL.revokeObjectURL(a.href);
}
function openPrintableReport(title, bodyHtml) {
  const html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" + title + "</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#1c1917}h1{font-size:22px}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border:1px solid #ddd;padding:7px 9px;font-size:12px;text-align:left}th{background:#f6f1e9}.chip{display:inline-block;border:1px solid #ddd;border-radius:999px;padding:5px 12px;margin:4px 4px 0 0;font-size:12px}</style></head><body>" + bodyHtml + "</body></html>";
  // Primary: hidden print iframe (no popup permission needed, works everywhere)
  try {
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    iframe.setAttribute("title", title);
    iframe.onload = () => {
      try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) {}
      setTimeout(() => iframe.remove(), 60000);
    };
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    return true;
  } catch (e) {
    // Fallback: open as downloadable HTML file
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() + ".html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast("Report downloaded as HTML — open it and choose Print → Save as PDF.");
    return false;
  }
}
function printFaceSessionReport(sess) {
  if (!sess) return;
  const meta = EMO_META[sess.dominant] || EMO_META.neutral;
  const rows = sess.segments.map((s, i) => {
    const m = EMO_META[s.emotion];
    return `<tr><td>${i + 1}</td><td>${esc(fmtTime(s.startedAt))}</td><td>${esc(m.label)}</td><td>${esc(fmtDur(s.duration))}</td><td>${Math.round((s.duration / (sess.totalMs || 1)) * 100)}%</td><td>${Math.round((s.peak || 0) * 100)}%</td><td>${(s.avgMovement || 0).toFixed(2)}</td></tr>`;
  }).join("");
  const bodyHtml =
    "<h1>🎬 Face Emotion Session Report</h1>" +
    "<p>" + esc(new Date(sess.startedAt).toLocaleString()) + " · " + esc(sess.mode === "demo" ? "Demo simulation" : "Live camera") + " · Session " + esc(sess.id) + "</p>" +
    `<span class="chip">Duration <strong>${esc(fmtDur(sess.totalMs))}</strong></span>` +
    `<span class="chip">Dominant <strong>${esc(meta.label)} (${sess.dominantShare}%)</strong></span>` +
    `<span class="chip">Emotion changes <strong>${sess.changes}</strong></span>` +
    `<span class="chip">Avg movement <strong>${(sess.avgMovement || 0).toFixed(2)} px/frame</strong></span>` +
    `<span class="chip">Peak movement <strong>${(sess.peakMovement || 0).toFixed(2)} px/frame</strong></span>` +
    "<table><thead><tr><th>#</th><th>Started</th><th>Emotion</th><th>Duration</th><th>Share</th><th>Peak confidence</th><th>Avg movement</th></tr></thead><tbody>" + rows + "</tbody></table>" +
    "<p style='margin-top:20px;color:#78716c;font-size:12px'>Facial-expression estimates support reflection and are not psychological diagnoses. Generated by Emotion Visualization Dashboard.</p>";
  openPrintableReport("Emotion Visualization Dashboard — Face Session Report", bodyHtml);
}

document.addEventListener("DOMContentLoaded", () => {
  loadFaceSessions();
  $("faceReportBtn")?.addEventListener("click", () => {
    const sel = selectedFaceSession();
    if (!sel) return;
    currentFaceReportId = sel.id;
    renderFaceSessionUI();
    $("faceReportSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("faceCsvBtn")?.addEventListener("click", () => downloadFaceSessionCSV(selectedFaceSession()));
  $("facePdfBtn")?.addEventListener("click", () => printFaceSessionReport(selectedFaceSession()));
  $("faceSessionList")?.addEventListener("click", (ev) => {
    const pdfBtn = ev.target.closest("[data-fs-pdf]");
    const csvBtn = ev.target.closest("[data-fs-csv]");
    const viewItem = ev.target.closest("[data-fs-view]");
    const find = (id) => faceSessions.find((s) => s.id === id);
    if (pdfBtn) { printFaceSessionReport(find(pdfBtn.dataset.fsPdf)); return; }
    if (csvBtn) { downloadFaceSessionCSV(find(csvBtn.dataset.fsCsv)); return; }
    if (viewItem) {
      currentFaceReportId = viewItem.dataset.fsView;
      renderFaceSessionUI();
      $("faceReportSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
  renderFaceSessionUI();
});

/* ================= Text sentiment (lexicon demo) ================= */
const LEX = {
  happy: ["happy", "joy", "joyful", "glad", "delighted", "excellent", "amazing", "fantastic", "wonderful", "awesome", "love", "loved", "loving", "great", "brilliant", "perfect", "enjoyed", "enjoyable", "pleased", "grateful", "excited", "thrilled", "ecstatic", "cheerful", "superb", "splendid", "marvelous", "marvellous", "best", "beautiful", "proud", "satisfied", "impressed", "exceeded"],
  sad: ["sad", "unhappy", "sorrow", "gloomy", "depressed", "miserable", "lonely", "tears", "cry", "crying", "grief", "disappointed", "dreadful", "upset", "heartbroken", "down", "sorrowful", "melancholy"],
  angry: ["angry", "anger", "furious", "rage", "annoyed", "annoying", "irritated", "frustrating", "frustrated", "hate", "hated", "mad", "wrath", "furiously", "stressed", "tense", "overwhelmed"],
  fear: ["fear", "afraid", "scared", "anxious", "anxiety", "worried", "nervous", "terrified", "frightened", "dread", "dreadful", "panic", "insecure", "uneasy"],
  surprise: ["surprised", "surprise", "amazed", "astonished", "shocked", "wow", "incredible", "unbelievable", "unexpected", "startled", "astounded"],
  disgust: ["disgust", "disgusted", "gross", "repulsive", "revolting", "nasty", "disgusting", "awful", "terrible", "horrible", "dreadful"],
};
const LEX_SETS = {};
EMOTIONS.forEach((e) => { if (LEX[e]) LEX_SETS[e] = new Set(LEX[e]); });
const POS_SET = new Set([...LEX.happy, "good", "nice", "fine", "okay", "ok", "wonderful"]);
const NEG_SET = new Set([...LEX.sad, ...LEX.angry, ...LEX.fear, ...LEX.disgust, "bad", "worst", "poor", "fail", "failed", "failure", "problem", "sorry"]);

function analyzeTextValue(text) {
  const tokens = (text.toLowerCase().match(/[a-z']+/g) || []);
  const hits = emptyScores();
  let pos = 0, neg = 0;
  tokens.forEach((tok) => {
    EMOTIONS.forEach((e) => { if (LEX_SETS[e] && LEX_SETS[e].has(tok)) hits[e] += 1; });
    if (POS_SET.has(tok)) pos += 1;
    if (NEG_SET.has(tok)) neg += 1;
  });
  const totalHits = Object.values(hits).reduce((a, b) => a + b, 0);
  const polarity = (pos + neg) === 0 ? 0 : (pos - neg) / (pos + neg);
  const personal = tokens.filter((t) => ["i", "me", "my", "we", "our", "feel", "think", "am"].includes(t)).length;
  const subjectivity = Math.min(0.95, Math.max(0.08, 0.25 + (tokens.length ? (personal / tokens.length) * 1.2 : 0) + (text.includes("!") ? 0.18 : 0)));
  let scores;
  if (totalHits === 0) {
    scores = makeScores("neutral", 0.6);
  } else {
    scores = emptyScores();
    EMOTIONS.forEach((e) => { scores[e] = (hits[e] + 0.3) / (totalHits + 0.3 * EMOTIONS.length); });
  }
  const dom = dominantOf(scores);
  const confidence = totalHits === 0 ? 0.52 : Math.min(0.97, 0.55 + 0.10 * hits[dom.emotion] + 0.25 * (hits[dom.emotion] / totalHits));
  const sentiment = polarity > 0.12 ? "Positive" : polarity < -0.12 ? "Negative" : "Neutral";
  return { tokens, hits, pos, neg, polarity, subjectivity, scores, dominant: dom.emotion, confidence, sentiment };
}

function renderTokenHighlights(text, res) {
  const box = $("tokenHighlights");
  box.innerHTML = text.split(/\s+/).filter(Boolean).map((raw) => {
    const core = raw.toLowerCase().replace(/[^a-z']/g, "");
    if (POS_SET.has(core)) return `<span class="tok-pos">${esc(raw)}</span>`;
    if (NEG_SET.has(core)) return `<span class="tok-neg">${esc(raw)}</span>`;
    return esc(raw);
  }).join(" ");
}

function doAnalyzeText() {
  const text = $("sentimentText").value.trim();
  if (!text) { $("sentimentText").focus(); return; }
  const res = analyzeTextValue(text);
  const meta = EMO_META[res.dominant];
  const wrap = $("sentimentResult");
  wrap.classList.remove("hidden", "positive", "negative", "neutral");
  wrap.classList.add(res.sentiment.toLowerCase());
  const sentIcon = res.sentiment === "Positive" ? "😊" : res.sentiment === "Negative" ? "😞" : "😐";
  $("sentLabel").textContent = sentIcon + " " + res.sentiment;
  $("sentConfidence").textContent = Math.round(res.confidence * 100) + "%";
  $("sentEmotion").textContent = meta.icon + " " + meta.label;
  $("sentSubjectivity").textContent = res.subjectivity.toFixed(2);
  $("polarityVal").textContent = "Polarity: " + res.polarity.toFixed(2);
  $("polarityMarker").style.left = ((res.polarity + 1) / 2 * 100) + "%";
  $("sentEcho").textContent = "“" + text + "”";
  renderTokenHighlights(text, res);
  addDetection("text", res.scores, text.slice(0, 90));
}

/* ================= Voice (microphone heuristic demo) ================= */
let audioCtx = null, micStream = null, analyser = null, voiceRaf = null, lastVoiceScores = null, lastVoicePitch = null, lastVoiceCheck = 0;
let mediaRecorder = null, voiceChunks = [];
let voiceModelActive = false, voiceClassifyBusy = false, lastVoiceClassifyAt = 0;

function estimatePitch(samples, sampleRate) {
  let rms = 0;
  for (let i = 0; i < samples.length; i++) rms += samples[i] * samples[i];
  rms = Math.sqrt(rms / samples.length);
  if (rms < 0.015) return null;
  const minP = Math.floor(sampleRate / 400), maxP = Math.floor(sampleRate / 70);
  let bestLag = -1, bestCorr = 0;
  for (let lag = minP; lag <= maxP; lag++) {
    let corr = 0;
    for (let i = 0; i < samples.length - lag; i++) corr += samples[i] * samples[i + lag];
    corr /= samples.length;
    if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
  }
  return bestLag > 0 ? Math.round(sampleRate / bestLag) : null;
}

function voiceHeuristic(volume, pitch) {
  if (volume < 0.03) return { emotion: "neutral", confidence: 0.7 };
  if (pitch && pitch > 300 && volume > 0.15) return { emotion: "surprise", confidence: 0.68 };
  if (volume > 0.28 && (!pitch || pitch > 200)) return { emotion: "angry", confidence: 0.74 };
  if (volume > 0.16) return { emotion: "happy", confidence: 0.7 };
  if (pitch && pitch < 115) return { emotion: "sad", confidence: 0.66 };
  return { emotion: "neutral", confidence: 0.62 };
}

function drawVoiceFrame(ts) {
  if (!analyser) return;
  const canvas = $("voiceCanvas"), ctx = canvas.getContext("2d");
  const data = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(data);
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = "#201a17"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
  ctx.strokeStyle = "#2dd4bf"; ctx.lineWidth = 2.5; ctx.beginPath();
  let rms = 0;
  const floatData = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const v = (data[i] - 128) / 128;
    floatData[i] = v;
    rms += v * v;
    const x = (i / data.length) * W, y = (v * 0.5 + 0.5) * H;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  rms = Math.sqrt(rms / data.length);
  const volPct = Math.min(100, Math.round(rms * 320));
  $("volumeBar").style.width = volPct + "%";
  $("volumeVal").textContent = volPct + "%";

  if (ts - lastVoiceCheck > 600) {
    lastVoiceCheck = ts;
    lastVoicePitch = estimatePitch(floatData, audioCtx.sampleRate);
    const h = voiceHeuristic(rms, lastVoicePitch);
    if (!voiceModelActive) {
      lastVoiceScores = makeScores(h.emotion, h.confidence);
      $("voiceEmotion").textContent = EMO_META[h.emotion].icon + " " + EMO_META[h.emotion].label + " (heuristic)";
      $("voiceConfidence").textContent = Math.round(h.confidence * 100) + "%";
    }
    maybeClassifyVoiceAI();
    $("voicePitch").textContent = lastVoicePitch ? lastVoicePitch + " Hz" : "—";
    $("saveVoiceBtn").disabled = false;
  }
  voiceRaf = requestAnimationFrame(drawVoiceFrame);
}

async function startMic() {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    $("voiceStatus").textContent = "Mic blocked";
    $("voiceStatus").className = "status-pill error";
    return;
  }
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const source = audioCtx.createMediaStreamSource(micStream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  try {
    mediaRecorder = new MediaRecorder(micStream);
    voiceChunks = [];
    mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size) voiceChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      if (voiceChunks.length) {
        const blob = new Blob(voiceChunks, { type: (mediaRecorder && mediaRecorder.mimeType) || "audio/webm" });
        const pb = $("voicePlayback");
        if (pb) { pb.src = URL.createObjectURL(blob); pb.classList.remove("hidden"); }
      }
    };
    mediaRecorder.start(250); // 250ms timeslice so chunks stream in for live AI classification
  } catch (e) { mediaRecorder = null; }
  if (window.__voiceAI && !window.__voiceAI.classifier) {
    window.__voiceAI.load().catch(() => {});
    const pill = $("voiceStatus");
    if (pill) pill.textContent = "● Listening · AI loading…";
  }
  $("voiceStatus").textContent = "● Listening";
  $("voiceStatus").className = "status-pill live";
  $("startMicBtn").disabled = true;
  $("stopMicBtn").disabled = false;
  voiceRaf = requestAnimationFrame(drawVoiceFrame);
}

function stopMic() {
  if (voiceRaf) cancelAnimationFrame(voiceRaf);
  voiceRaf = null;
  if (mediaRecorder && mediaRecorder.state !== "inactive") { try { mediaRecorder.stop(); } catch (e) {} }
  mediaRecorder = null;
  if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
  if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
  analyser = null;
  $("voiceStatus").textContent = "Idle";
  $("voiceStatus").className = "status-pill";
  $("startMicBtn").disabled = false;
  $("stopMicBtn").disabled = true;
  $("saveVoiceBtn").disabled = true;
  $("volumeBar").style.width = "0%";
  $("volumeVal").textContent = "0%";
  $("voiceEmotion").textContent = "—";
  $("voiceConfidence").textContent = "—";
  $("voicePitch").textContent = "—";
  lastVoiceScores = null;
  voiceModelActive = false;
  const canvas = $("voiceCanvas"), ctx = canvas.getContext("2d");
  ctx.fillStyle = "#201a17"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath(); ctx.moveTo(0, canvas.height / 2); ctx.lineTo(canvas.width, canvas.height / 2); ctx.stroke();
}

function resampleTo16k(samples, srcRate) {
  if (srcRate === 16000) return samples;
  const ratio = srcRate / 16000;
  const out = new Float32Array(Math.max(1, Math.floor(samples.length / ratio)));
  for (let i = 0; i < out.length; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = samples[idx] || 0;
    const b = samples[idx + 1] || a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

async function maybeClassifyVoiceAI() {
  if (!window.__voiceAI || !window.__voiceAI.classifier || voiceClassifyBusy || !voiceChunks.length || !audioCtx) return;
  const now = Date.now();
  if (now - lastVoiceClassifyAt < 4000) return;
  lastVoiceClassifyAt = now;
  voiceClassifyBusy = true;
  try {
    const blob = new Blob(voiceChunks, { type: (mediaRecorder && mediaRecorder.mimeType) || "audio/webm" });
    const buf = await blob.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(buf.slice(0));
    const channel = decoded.getChannelData(0);
    const resampled = resampleTo16k(channel, decoded.sampleRate);
    const segment = resampled.length > 64000 ? resampled.slice(resampled.length - 64000) : resampled;
    if (segment.length < 8000) return;
    const out = await window.__voiceAI.classify(segment);
    if (!out) return;
    const list = Array.isArray(out) ? out : [out];
    const scores = emptyScores();
    list.forEach((item) => {
      const key = String(item.label || "").toLowerCase();
      const mapped = key === "fearful" ? "fear" : key;
      if (scores[mapped] !== undefined) scores[mapped] = Number(item.score) || 0;
    });
    const normalized = normalizeScores(scores);
    const dom = dominantOf(normalized);
    lastVoiceScores = normalized;
    voiceModelActive = true;
    $("voiceEmotion").textContent = EMO_META[dom.emotion].icon + " " + EMO_META[dom.emotion].label + " (AI model)";
    $("voiceConfidence").textContent = Math.round(dom.confidence * 100) + "%";
    const pill = $("voiceStatus");
    if (pill) pill.textContent = "● Listening · AI ready";
    $("saveVoiceBtn").disabled = false;
  } catch (e) { /* model hiccup: heuristic continues */ }
  finally { voiceClassifyBusy = false; }
}

/* ================= Restored daily check-in (from the old project) ================= */
const CHECKIN_MOODS = ["😊 Happy", "😢 Sad", "😤 Stressed", "😌 Calm", "😰 Anxious", "🥳 Excited", "😑 Meh", "😡 Angry"];
const JOKES = [
  "Why don't scientists trust atoms? Because they make up everything!",
  "I told my wife she was drawing her eyebrows too high. She looked surprised.",
  "Why did the scarecrow win an award? Because he was outstanding in his field.",
  "I'm reading a book about anti-gravity. It's impossible to put down.",
  "Did you hear about the mathematician who's afraid of negative numbers? He'll stop at nothing to avoid them.",
  "Why do cows wear bells? Because their horns don't work!",
  "What do you call a fake noodle? An impasta.",
  "I used to hate facial hair, but then it grew on me.",
  "Why can't you give Elsa a balloon? Because she'll let it go.",
  "What do you call cheese that isn't yours? Nacho cheese.",
  "I'm on a seafood diet. I see food, and I eat it.",
  "Why did the bicycle fall over? Because it was two-tired.",
];
const QUOTES = [
  { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
  { text: "In the middle of every difficulty lies opportunity.", author: "Albert Einstein" },
  { text: "It does not matter how slowly you go as long as you do not stop.", author: "Confucius" },
  { text: "Life is what happens when you're busy making other plans.", author: "John Lennon" },
  { text: "You are enough, exactly as you are.", author: "Meghan Markle" },
  { text: "Stars can't shine without darkness.", author: "Unknown" },
  { text: "Your feelings are valid. All of them.", author: "Unknown" },
  { text: "Every storm runs out of rain.", author: "Unknown" },
  { text: "You don't have to be positive all the time.", author: "Unknown" },
  { text: "Difficult roads often lead to beautiful destinations.", author: "Zig Ziglar" },
  { text: "Be the energy you want to attract.", author: "Unknown" },
  { text: "Small steps still move you forward.", author: "Unknown" },
];
let checkinMood = "", lastBoostChoice = "", usedJokeIdx = [], usedQuoteIdx = [];

function randPick(arr, used) {
  let avail = arr.map((_, i) => i).filter((i) => !used.includes(i));
  if (!avail.length) { used.length = 0; avail = arr.map((_, i) => i); }
  const pick = avail[Math.floor(Math.random() * avail.length)];
  used.push(pick);
  return arr[pick];
}
function buildMoodChips() {
  const box = $("moodChips");
  if (!box) return;
  box.innerHTML = CHECKIN_MOODS.map((mood) => {
    const [ico, ...rest] = mood.split(" ");
    return `<button type="button" class="mood-chip" data-mood="${esc(mood)}"><span class="chip-emoji">${ico}</span><span>${rest.join(" ")}</span></button>`;
  }).join("");
  box.querySelectorAll(".mood-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      checkinMood = chip.dataset.mood;
      box.querySelectorAll(".mood-chip").forEach((c) => c.classList.toggle("selected", c === chip));
      const custom = $("moodCustom");
      if (custom) custom.value = checkinMood;
    });
  });
}
function updateCheckinIntensity() {
  const range = $("checkinIntensity"), label = $("intensityLabel2");
  if (!range || !label) return;
  const words = ["", "Very low", "Low", "Okay", "High", "Very high"];
  const v = Number(range.value) || 3;
  label.textContent = words[v] + " · " + v + "/5";
}
function updateCheckinGreet() {
  const nameEl = $("checkinName"), greet = $("checkinGreet");
  const n = nameEl ? nameEl.value.trim() : "";
  if (greet) greet.textContent = "Hi, " + (n || "there") + "! 👋 How are you feeling?";
  const greetName = $("greetName");
  if (greetName) greetName.textContent = n || "there";
  const greetAvatar = $("greetAvatar");
  if (greetAvatar) greetAvatar.textContent = n ? n.charAt(0).toUpperCase() : "?";
}
function computeStreakDays() {
  const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const days = new Set(detections.map((d) => keyOf(new Date(d.ts))));
  let cursor = new Date(); cursor.setHours(0, 0, 0, 0);
  if (!days.has(keyOf(cursor))) cursor = new Date(cursor.getTime() - 86400000);
  let streak = 0;
  while (days.has(keyOf(cursor))) { streak += 1; cursor = new Date(cursor.getTime() - 86400000); }
  return streak;
}
function blendScores(a, b) {
  const out = emptyScores();
  EMOTIONS.forEach((e) => { out[e] = ((a[e] || 0) + (b[e] || 0)) / 2; });
  return normalizeScores(out);
}
function doLogCheckin() {
  const msg = $("checkinMsg");
  const name = ($("checkinName")?.value || "").trim();
  const custom = ($("moodCustom")?.value || "").trim();
  const moodText = custom || checkinMood;
  if (!moodText) {
    if (msg) msg.textContent = "Pick a mood chip or type your mood first.";
    $("moodCustom")?.focus();
    return;
  }
  if (name) { try { localStorage.setItem("emoVisionUserName", name); } catch (e) {} }
  updateCheckinGreet();
  const intensity = Number($("checkinIntensity")?.value) || 3;
  const analysis = analyzeTextValue(moodText);
  const boosted = makeScores(analysis.dominant, Math.min(0.92, 0.4 + 0.1 * intensity));
  const scores = blendScores(analysis.scores, boosted);
  const note = ($("checkinNote")?.value || "").trim();
  addDetection("manual", scores, note ? moodText + " — " + note : moodText, { trigger: $("checkinTrigger")?.value || "" });
  if (msg) msg.textContent = "Logged " + moodText + " · intensity " + intensity + "/5 ✓";
  if ($("checkinNote")) $("checkinNote").value = "";
  setTimeout(() => { if (msg) msg.textContent = ""; }, 3500);
}
function showBoostContent(type) {
  const textEl = $("boostText"), typeEl = $("boostType"), tagEl = $("boostTag");
  if (!textEl || !typeEl) return;
  if (type === "joke") {
    typeEl.textContent = "😂 JOKE";
    textEl.textContent = randPick(JOKES, usedJokeIdx);
    if (tagEl) tagEl.textContent = "Here's a laugh for you ✨";
    return;
  }
  const quote = randPick(QUOTES, usedQuoteIdx);
  typeEl.textContent = "💬 QUOTE";
  textEl.innerHTML = `“${esc(quote.text)}”<br><span style="color:#c4b5fd;font-size:13px;display:block;margin-top:8px">- ${esc(quote.author)}</span>`;
  if (tagEl) tagEl.textContent = "Some wisdom for you ✨";
}
function chooseBoost(choice) {
  lastBoostChoice = choice;
  const result = $("boostResult");
  if (choice === "music") {
    window.open("https://open.spotify.com", "_blank");
    $("boostType").textContent = "🎵 MUSIC";
    $("boostText").textContent = "Spotify is opening in a new tab. Come back whenever you need a boost!";
    $("boostTag").textContent = "Opening Spotify for you ✨";
  } else {
    showBoostContent(choice);
  }
  if (result) {
    result.classList.remove("hidden");
    result.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}
let breathTimer = null, breathStep = 0;
function toggleBreathing() {
  const btn = $("breathBtn"), circle = $("breathCircle"), txt = $("breathText");
  if (!btn || !circle || !txt) return;
  if (breathTimer) {
    clearTimeout(breathTimer);
    breathTimer = null;
    btn.textContent = "▶ Start breathing";
    txt.textContent = "Ready?";
    circle.classList.remove("expand", "contract");
    return;
  }
  const phases = [
    { t: "Breathe in", d: 4000 },
    { t: "Hold", d: 4000 },
    { t: "Breathe out", d: 4000 },
  ];
  btn.textContent = "⏸ Stop";
  breathStep = 0;
  const cycle = () => {
    const p = phases[breathStep % phases.length];
    breathStep += 1;
    txt.textContent = p.t;
    circle.classList.toggle("expand", p.t === "Breathe in");
    circle.classList.toggle("contract", p.t === "Breathe out");
    breathTimer = setTimeout(cycle, p.d);
  };
  cycle();
}
function renderCalendar28() {
  const box = $("moodCalendar");
  if (!box) return;
  const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = {};
  detections.forEach((d) => { byDay[keyOf(new Date(d.ts))] = d; });
  let html = "";
  for (let i = 27; i >= 0; i--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const e = byDay[keyOf(dt)];
    if (e) {
      const meta = EMO_META[e.emotion];
      const title = `${dt.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}: ${meta.label} · ${Math.round(e.confidence * 100)}%${e.detail ? " — " + e.detail : ""}`;
      html += `<div class="cal-cell filled${i === 0 ? " today" : ""}" title="${esc(title)}" style="background:${meta.color}33">${meta.icon}</div>`;
    } else {
      html += `<div class="cal-cell${i === 0 ? " today" : ""}" title="${esc(dt.toLocaleDateString([], { month: "short", day: "numeric" }))}: no check-in">${dt.getDate()}</div>`;
    }
  }
  box.innerHTML = html;
  const legend = $("calLegend");
  if (legend) {
    const since = Date.now() - 28 * 86400000;
    const present = EMOTIONS.filter((em) => detections.some((d) => d.ts >= since && d.emotion === em));
    legend.innerHTML = present.map((em) => `<span class="cal-chip">${EMO_META[em].icon} ${EMO_META[em].label}</span>`).join("");
  }
}
function renderCheckinExtras() {
  const streak = computeStreakDays();
  const pill = $("streakPill");
  if (pill) pill.textContent = streak ? `🔥 ${streak}-day streak` : "🔥 No streak yet";
  const weekAgo = Date.now() - 7 * 86400000;
  const manualWeek = detections.filter((d) => d.source === "manual" && d.ts >= weekAgo).length;
  const goalBar = $("goalBar2"), goalText = $("goalText2");
  if (goalBar) goalBar.style.width = Math.min(100, (manualWeek / 5) * 100) + "%";
  if (goalText) goalText.textContent = manualWeek >= 5 ? "Goal reached 🎉" : `${manualWeek} / 5 check-ins`;
  const bars = $("checkinWeekBars");
  if (bars) {
    const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const counts = {};
    detections.forEach((d) => { const k = keyOf(new Date(d.ts)); counts[k] = (counts[k] || 0) + 1; });
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(); dt.setDate(dt.getDate() - i);
      days.push({ count: counts[keyOf(dt)] || 0, today: i === 0 });
    }
    const max = Math.max(1, ...days.map((d) => d.count));
    bars.innerHTML = days.map((d) =>
      `<i class="${d.today ? "today" : d.count === 0 ? "zero" : ""}" style="height:${d.count ? Math.max(14, (d.count / max) * 100) : 8}%"></i>`
    ).join("");
  }
  renderCalendar28();
}
function filterLogRows(q) {
  const query = (q || "").trim().toLowerCase();
  document.querySelectorAll("#logBody tr").forEach((row) => {
    row.style.display = row.textContent.toLowerCase().includes(query) ? "" : "none";
  });
}
function exportDetectionsCSV() {
  if (!detections.length) { alert("No detections to export yet."); return; }
  const escCsv = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [["Time", "Source", "Emotion", "Confidence", "Valence", "Arousal", "Detail"]];
  detections.forEach((d) => {
    const va = VALENCE_AROUSAL[d.emotion] || [0, 0];
    rows.push([new Date(d.ts).toLocaleString(), d.source, EMO_META[d.emotion].label, Math.round(d.confidence * 100) + "%", va[0].toFixed(2), va[1].toFixed(2), d.detail || ""]);
  });
  const csv = rows.map((r) => r.map(escCsv).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "emotion-detections.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}
function migrateLegacy() {
  try {
    if (localStorage.getItem("emoVisionMigratedV1")) return;
    const raw = localStorage.getItem("moodCompanionData");
    localStorage.setItem("emoVisionMigratedV1", "1");
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.name) localStorage.setItem("emoVisionUserName", parsed.name);
    const oldLog = Array.isArray(parsed.log) ? parsed.log : [];
    oldLog.forEach((entry, i) => {
      const moodText = String(entry.mood || "neutral");
      const analysis = analyzeTextValue(moodText);
      let scores = analysis.scores;
      if (entry.intensity) {
        scores = blendScores(analysis.scores, makeScores(analysis.dominant, Math.min(0.92, 0.4 + 0.1 * Number(entry.intensity))));
      }
      const dom = dominantOf(scores);
      detections.push({
        id: "legacy" + i, ts: new Date(entry.time).getTime() || Date.now(), source: "manual",
        emotion: dom.emotion, confidence: dom.confidence, scores,
        detail: "Migrated check-in: " + moodText + (entry.note ? " — " + entry.note : "") + (entry.feeling ? " · felt " + entry.feeling + " after boost" : ""),
      });
    });
    detections.sort((a, b) => a.ts - b.ts);
    saveDetections();
  } catch (e) { /* migration is best-effort */ }
}

/* ================= Demo auth: login / sign up / sign out ================= */
const LS_USERS = "emoVisionUsersV1";
const LS_SESSION = "emoVisionSessionV1";
const SS_GUEST = "emoVisionGuest";
let currentUser = null;
let guestMode = false;
let authTabMode = "login";

/* ===== Real database sync (server.js SQLite API) with localStorage fallback =====
   When served by the Node server, login/register use the real database and
   records sync to SQLite. On static hosting (GitHub Pages, no API) every call
   fails soft and the original local demo auth/storage keeps working. */
let serverToken = "";
try { serverToken = localStorage.getItem("emoVisionServerToken") || ""; } catch (e) {}
let serverOnline = null;
let syncTimer = null;

async function dbFetch(path, opts) {
  opts = opts || {};
  try {
    const headers = { "Content-Type": "application/json" };
    if (serverToken) headers.Authorization = "Bearer " + serverToken;
    const res = await fetch(path, { method: opts.method || "GET", headers, body: opts.body });
    const data = await res.json().catch(() => null);
    if (res.ok && data) serverOnline = true;
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    serverOnline = false;
    return { ok: false, status: 0, data: null };
  }
}

function queueSync() {
  if (!serverToken || !currentUser) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { pushSync().catch(() => {}); }, 500);
}

async function pushSync() {
  if (!serverToken || !currentUser) return false;
  const payload = {
    detections,
    journal: journalEntries,
    gratitude: gratitudeEntries,
    state: {
      chat: chatHistory,
      activities: { counts: activityCounts, lastDay: activityLastDay },
      prefs: notifPrefs,
      stats,
      faceSessions,
    },
  };
  const r = await dbFetch("/api/sync", { method: "PUT", body: JSON.stringify(payload) });
  return r.ok;
}

async function pullSync() {
  if (!serverToken || !currentUser) return false;
  const r = await dbFetch("/api/me");
  if (!r.ok || !r.data || !r.data.sync) return false;
  serverOnline = true;
  const sync = r.data.sync;
  const hasServerData = (sync.detections && sync.detections.length) || (sync.journal && sync.journal.length) || (sync.gratitude && sync.gratitude.length);
  if (hasServerData) {
    detections = (sync.detections || []).slice().sort((a, b) => a.ts - b.ts);
    journalEntries = (sync.journal || []).slice().sort((a, b) => b.ts - a.ts);
    gratitudeEntries = sync.gratitude || [];
    const st = sync.state || {};
    if (Array.isArray(st.chat)) {
      chatHistory = st.chat;
      const log = $("chatLog");
      if (log) {
        log.innerHTML = "";
        chatHistory.forEach((m) => appendChat(m.role, m.text, false));
      }
    }
    if (st.activities && st.activities.counts) { activityCounts = st.activities.counts; activityLastDay = st.activities.lastDay || ""; saveActivities(); }
    if (st.prefs) { notifPrefs = { daily: true, weekly: true, streak: true, journal: true, wellbeing: true, ...st.prefs }; saveNotifPrefs(); }
    if (Array.isArray(st.faceSessions)) { faceSessions = st.faceSessions; saveFaceSessions(true); }
    if (st.stats && typeof st.stats === "object") { stats = { ...stats, ...st.stats }; saveStats(); }
    saveDetections(); saveJournal(); saveGratitude(); saveChat();
  } else {
    await pushSync(); // first server login: upload existing local records (migration)
  }
  return true;
}

async function tryServerAuth(mode, creds) {
  // Returns "handled" (session started), "error" (error shown), or "offline" (caller falls back to local demo auth)
  const routes = { login: "/api/login", signup: "/api/register", demo: "/api/demo" };
  const route = routes[mode];
  if (!route) return "offline";
  const r = await dbFetch(route, { method: "POST", body: JSON.stringify(creds || {}) });
  if (r.data && r.data.user && r.data.token) {
    serverToken = r.data.token;
    try { localStorage.setItem("emoVisionServerToken", serverToken); } catch (e) {}
    startSession(r.data.user); // reloads; pullSync runs on init and loads DB records
    return "handled";
  }
  if (r.data && r.data.error) { setAuthError(r.data.error); return "error"; }
  return "offline";
}

function getUsers() {
  try { return JSON.parse(localStorage.getItem(LS_USERS)) || []; } catch (e) { return []; }
}
function saveUsers(users) {
  try { localStorage.setItem(LS_USERS, JSON.stringify(users)); } catch (e) {}
}
function hashPassword(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}
function loadSession() {
  try { currentUser = JSON.parse(localStorage.getItem(LS_SESSION)); } catch (e) { currentUser = null; }
  guestMode = sessionStorage.getItem(SS_GUEST) === "1";
}
function renderAuthState() {
  const loggedIn = !!currentUser;
  $("authButtons")?.classList.toggle("hidden", loggedIn);
  $("loggedInArea")?.classList.toggle("hidden", !loggedIn);
  if (loggedIn) {
    const nm = $("navUserName");
    if (nm) nm.textContent = currentUser.name;
    const av = $("navAvatar");
    if (av) av.textContent = (currentUser.name || "?").charAt(0).toUpperCase();
  }
  const topName = $("topUserName"), topAvatar = $("topAvatar");
  if (topName) topName.textContent = loggedIn ? currentUser.name : "Guest";
  if (topAvatar) topAvatar.textContent = loggedIn ? (currentUser.name || "?").charAt(0).toUpperCase() : "?";
  const menuName = $("menuUserName"), menuEmail = $("menuUserEmail"), menuAvatar = $("menuAvatar");
  if (menuName) menuName.textContent = loggedIn ? currentUser.name : "Guest";
  if (menuEmail) menuEmail.textContent = loggedIn ? currentUser.email : guestMode ? "Browsing as guest" : "Not signed in";
  if (menuAvatar) menuAvatar.textContent = loggedIn ? (currentUser.name || "?").charAt(0).toUpperCase() : "?";
  $("topMenuSignOut")?.classList.toggle("hidden", !loggedIn);
  $("topMenuLogin")?.classList.toggle("hidden", loggedIn);
  $("topMenuSettings")?.classList.toggle("hidden", !loggedIn);
  $("settingsSignOutBtn")?.classList.toggle("hidden", !loggedIn);
  if (!loggedIn) $("topUserMenu")?.classList.add("hidden");
  const close = $("authCloseBtn");
  if (close) close.classList.toggle("hidden", !(loggedIn || guestMode));
}
function syncAuthIdentity() {
  if (!currentUser) return;
  const inp = $("checkinName");
  if (inp) inp.value = currentUser.name;
  updateCheckinGreet();
}
function hideAuth() { $("authOverlay")?.classList.add("hidden"); }
function showAuthForm() { $("authFormWrap")?.classList.remove("hidden"); }
function showAuth(mode) {
  $("authOverlay")?.classList.remove("hidden");
  renderAuthState();
  if (mode === "signup" || mode === "reset") {
    showAuthForm();
    switchAuthTab(mode);
  } else {
    // Landing state (like the sample): headline + Google/Email choices, form hidden
    $("authFormWrap")?.classList.add("hidden");
    const t = $("authTitle");
    if (t) t.textContent = "Understand yourself better.";
    const s = $("authSub");
    if (s) s.textContent = "Discover your emotions, build emotional awareness, and grow into a better version of yourself.";
    setAuthError("");
  }
}
function setAuthError(msg) {
  const el = $("authError");
  if (el) el.textContent = msg || "";
  if (msg) {
    const card = document.querySelector(".auth-card");
    if (card) { card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake"); }
  }
}
function switchAuthTab(mode) {
  authTabMode = mode === "signup" ? "signup" : mode === "reset" ? "reset" : "login";
  const login = authTabMode === "login";
  const signup = authTabMode === "signup";
  const reset = authTabMode === "reset";
  $("tabLogin")?.classList.toggle("active", login);
  $("tabSignup")?.classList.toggle("active", signup);
  $("nameField")?.classList.toggle("hidden", !signup);
  $("confirmField")?.classList.toggle("hidden", login);
  $("forgotBtn")?.classList.toggle("hidden", !login);
  const title = $("authTitle"), sub = $("authSub"), submit = $("authSubmit"), pw = $("authPassword");
  if (title) title.textContent = login ? "Welcome back" : reset ? "Reset your password" : "Create your account";
  if (sub) sub.textContent = login ? "Log in to continue to your emotion dashboard." : reset ? "Enter your account email and a new password." : "Sign up to personalize your emotion dashboard.";
  if (submit) submit.textContent = login ? "Log in" : reset ? "Reset password" : "Create account";
  if (pw) pw.autocomplete = login ? "current-password" : "new-password";
  setAuthError("");
}
function startSession(user) {
  currentUser = { name: user.name, email: user.email };
  try { localStorage.setItem(LS_SESSION, JSON.stringify(currentUser)); } catch (e) {}
  guestMode = false;
  sessionStorage.removeItem(SS_GUEST);
  try { localStorage.setItem("emoVisionUserName", user.name); } catch (e) {}
  renderAuthState();
  syncAuthIdentity();
  hideAuth();
  location.reload(); // reload so per-user data (detections/journal/chat) loads for this account
}
/* ===== Google sign-in (Google Identity Services + server verification) =====
   One-time setup (see DEPLOY.md “Google sign-in”):
   1) Create a Web OAuth client ID in Google Cloud Console.
   2) Paste it into the setup box on the login page (saved in this browser)
      and/or set GOOGLE_CLIENT_ID env on the server.
   Until then the button explains the setup instead of faking a login. */
let GOOGLE_CLIENT_ID = "518995834722-l9c3atg5iuricumhb5ffal6pbm7rop8b.apps.googleusercontent.com";
try { const savedGoogleId = localStorage.getItem("emoVisionGoogleClientId"); if (savedGoogleId) GOOGLE_CLIENT_ID = savedGoogleId; } catch (e) {}
let googleReady = false;
let googleInitTries = 0;
let googlePopupDone = false;
function googleOriginHint() {
  const origin = (window.location.origin && window.location.origin !== "null") ? window.location.origin : "http://localhost:3000";
  return origin;
}
function setGoogleStatus(msg) {
  const el = $("googleStatus");
  if (el) el.textContent = msg || "";
}
function showGoogleRedirectBtn(show) {
  $("googleRedirectBtn")?.classList.toggle("hidden", !show);
}
/* Full-page redirect fallback: goes straight to Google's account chooser in this
   tab (no popup, no One-Tap iframe), so it cannot hang on a blank page.
   Google returns here with #access_token=... — handled on load below.
   Requires this exact URL under Authorized redirect URIs in Cloud Console. */
function startGoogleRedirect() {
  if (!GOOGLE_CLIENT_ID) { startGoogleSignIn(); return; }
  try { sessionStorage.setItem("emoVisionGoogleRedirect", "1"); } catch (e) {}
  const redirectUri = window.location.href.split("#")[0];
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "token",
    scope: "openid email profile",
    prompt: "select_account",
    include_granted_scopes: "true",
  });
  window.location.href = "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString();
}
async function handleGoogleRedirectReturn() {
  const hash = window.location.hash || "";
  if (!hash.includes("access_token=") && !hash.includes("error=")) return;
  const params = new URLSearchParams(hash.slice(1));
  const accessToken = params.get("access_token");
  const errParam = params.get("error");
  // Remove the token/error from the URL bar first (never keep it visible/stored).
  try { history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) {}
  if (errParam) {
    showAuth("login");
    setGoogleStatus("Google sign-in in this tab didn't complete (" + errParam + "). If it mentions redirect_uri_mismatch, add " + window.location.href.split("#")[0] + " exactly as an Authorized redirect URI for this Client ID, then try again — or use email/demo below.");
    showGoogleRedirectBtn(true);
    return;
  }
  if (!accessToken) return;
  showAuth("login");
  setGoogleStatus("Finishing Google sign-in…");
  const ok = await finishGoogleAccessToken(accessToken);
  if (!ok) {
    showAuth("login");
    setGoogleStatus("Google verification failed. Make sure " + googleOriginHint() + " is an Authorized JavaScript origin AND " + window.location.href + " is an Authorized redirect URI for this Client ID, then try again — or use email/demo below.");
    showGoogleRedirectBtn(true);
  }
}
function initGoogleSignIn() {
  if (!GOOGLE_CLIENT_ID || googleReady) return;
  if (typeof google === "undefined" || !google.accounts || !google.accounts.id) {
    if (++googleInitTries < 24) setTimeout(initGoogleSignIn, 500);
    return;
  }
  // use_fedcm_for_prompt:false — FedCM prompts are disabled/blank in several
  // browsers (e.g. Brave); never rely on the /gsi/transform iframe (see below).
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleGoogleCredential, use_fedcm_for_prompt: false, auto_select: false, cancel_on_tap_outside: true });
  googleReady = true;
  // Deliberately do NOT renderButton() or prompt(): both load Google's
  // accounts.google.com/gsi/transform iframe, which stays blank white when
  // FedCM or third-party cookies are blocked, and its callback may never
  // fire. The custom button below goes straight to the OAuth popup chooser.
  renderGoogleButton();
}
let googleButtonRendered = false;
function renderGoogleButton() {
  // Intentional no-op: the custom #googleBtn stays visible and is the only
  // Google entry point (see initGoogleSignIn note). Kept so older calls are safe.
  googleButtonRendered = false;
}
function finishGoogleLocalSession(profile) {
  const email = String((profile && profile.email) || "").trim().toLowerCase();
  if (!email) return false;
  const name = String(profile.name || email.split("@")[0]).slice(0, 60);
  const users = getUsers();
  let user = users.find((u) => u.email === email);
  if (!user) {
    user = { name, email, pass: hashPassword(email + ":" + Math.random().toString(36).slice(2)), provider: "google", createdAt: Date.now() };
    users.push(user);
  } else if (name && user.name !== name) {
    user.name = name;
  }
  saveUsers(users);
  startSession(user);
  return true;
}
async function verifyGoogleIdTokenClientSide(token) {
  let step = "decode";
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) { window.__googleVerifyFail = "bad-format"; return null; }
    const decodePart = (s) => {
      let b = s.replace(/-/g, "+").replace(/_/g, "/");
      while (b.length % 4) b += "=";
      const bin = atob(b);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    };
    const header = JSON.parse(new TextDecoder().decode(decodePart(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(decodePart(parts[1])));
    if (header.alg !== "RS256" || !header.kid) { window.__googleVerifyFail = "bad-header"; return null; }
    step = "certs-fetch";
    const certsRes = await fetch("https://www.googleapis.com/oauth2/v3/certs");
    if (!certsRes.ok) { window.__googleVerifyFail = "certs-fetch-failed"; return null; }
    const certs = await certsRes.json();
    const jwk = (certs.keys || []).find((k) => k.kid === header.kid);
    if (!jwk) { window.__googleVerifyFail = "kid-not-found"; return null; }
    step = "import-key";
    const cleanJwk = { kty: "RSA", n: jwk.n, e: jwk.e };
    const key = await crypto.subtle.importKey("jwk", cleanJwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    step = "verify-signature";
    const ok = await crypto.subtle.verify(key.algorithm, key, decodePart(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
    if (!ok) { window.__googleVerifyFail = "signature-invalid"; return null; }
    step = "payload-checks";
    if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") { window.__googleVerifyFail = "issuer"; return null; }
    if (payload.aud !== GOOGLE_CLIENT_ID) { window.__googleVerifyFail = "audience-mismatch"; return null; }
    if (!payload.exp || payload.exp * 1000 <= Date.now()) { window.__googleVerifyFail = "expired"; return null; }
    if (!payload.email || !(payload.email_verified === true || payload.email_verified === "true")) { window.__googleVerifyFail = "email-not-verified"; return null; }
    window.__googleVerifyFail = null;
    return { email: payload.email, name: payload.name || "" };
  } catch (e) {
    window.__googleVerifyFail = step + ": " + String((e && e.message) || e);
    return null;
  }
}
async function handleGoogleCredential(resp) {
  const r = await dbFetch("/api/google", { method: "POST", body: JSON.stringify({ credential: resp.credential, clientId: GOOGLE_CLIENT_ID }) });
  if (r.data && r.data.user && r.data.token) {
    serverToken = r.data.token;
    try { localStorage.setItem("emoVisionServerToken", serverToken); } catch (e) {}
    serverOnline = true;
    startSession(r.data.user);
    return;
  }
  // Static hosting (no Node API): verify the ID-token signature against Google's certs.
  const profile = await verifyGoogleIdTokenClientSide(resp.credential);
  if (profile && finishGoogleLocalSession(profile)) return;
  showAuthForm();
  if (r.data && r.data.error) setAuthError(r.data.error);
  else setAuthError("Google verification failed (" + (window.__googleVerifyFail || "unknown") + "). Make sure http://localhost:3000 and https://25ad090-bot.github.io are Authorized JavaScript origins for this Client ID, then try again — or use email/demo below.");
}
let googleTokenClient = null;
/* Shared: verify an access token (popup callback OR redirect return) and
   start the session. Server first (/api/google-access), then a direct
   userinfo check for static hosting without the Node API. */
async function finishGoogleAccessToken(accessToken) {
  if (!accessToken) return false;
  const r = await dbFetch("/api/google-access", { method: "POST", body: JSON.stringify({ accessToken, clientId: GOOGLE_CLIENT_ID }) });
  if (r.data && r.data.user && r.data.token) {
    serverToken = r.data.token;
    try { localStorage.setItem("emoVisionServerToken", serverToken); } catch (e) {}
    serverOnline = true;
    startSession(r.data.user);
    return true;
  }
  try {
    const uiRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + accessToken } });
    const ui = await uiRes.json().catch(() => null);
    if (uiRes.ok && ui && ui.email && (ui.email_verified === true || ui.email_verified === "true")) {
      if (finishGoogleLocalSession(ui)) return true;
    }
  } catch (e) {}
  if (r.data && r.data.error) { showAuthForm(); setAuthError(r.data.error); }
  return false;
}
function launchGooglePopup() {
  if (typeof google === "undefined" || !google.accounts || !google.accounts.oauth2) {
    setGoogleStatus("Google sign-in is still loading — or use “Open Google sign-in in this tab” below.");
    showGoogleRedirectBtn(true);
    return;
  }
  try {
    if (!googleTokenClient) {
      googleTokenClient = google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: "openid email profile",
        callback: async (resp) => {
          googlePopupDone = true;
          if (!resp || resp.error) {
            const msg = "Google popup didn't complete (" + ((resp && resp.error) || "no response") + "). Add " + googleOriginHint() + " as an Authorized JavaScript origin for this Client ID, then try again — or use “Open Google sign-in in this tab” below / email / demo.";
            setGoogleStatus(msg);
            showGoogleRedirectBtn(true);
            showAuthForm();
            setAuthError(msg);
            return;
          }
          setGoogleStatus("Finishing Google sign-in…");
          const ok = await finishGoogleAccessToken(resp.access_token);
          if (!ok) {
            const msg = "Google verification failed. Make sure " + googleOriginHint() + " is an Authorized JavaScript origin for this Client ID, then try again — or use email/demo below.";
            setGoogleStatus(msg);
            showGoogleRedirectBtn(true);
            showAuthForm();
            setAuthError(msg);
          }
        },
        error_callback: (err) => {
          googlePopupDone = true;
          const msg = "Google popup was blocked or failed (" + ((err && err.type) || "error") + "). Allow popups for this site, add " + googleOriginHint() + " as an Authorized JavaScript origin for this Client ID, then try again — or use “Open Google sign-in in this tab” below.";
          setGoogleStatus(msg);
          showGoogleRedirectBtn(true);
          showAuthForm();
          setAuthError(msg);
        },
      });
    }
    googlePopupDone = false;
    setGoogleStatus("Opening Google sign-in window — pick your account there. If the window stays blank, close it and use “Open Google sign-in in this tab” below.");
    showGoogleRedirectBtn(true);
    googleTokenClient.requestAccessToken({ prompt: "select_account" });
    // Watchdog: if the popup hangs blank (gsi/transform never responds), its
    // callback may never fire — tell the user how to escape instead of hanging.
    setTimeout(() => {
      if (!googlePopupDone) {
        setGoogleStatus("Google window still blank? Close that blank tab/window, allow popups for this site, make sure " + googleOriginHint() + " is an Authorized JavaScript origin for this Client ID — or use “Open Google sign-in in this tab” below (no popup needed).");
        showGoogleRedirectBtn(true);
      }
    }, 15000);
  } catch (e) {
    setGoogleStatus("Google popup couldn't start. Use “Open Google sign-in in this tab” below, or add " + googleOriginHint() + " as an Authorized JavaScript origin and try again.");
    showGoogleRedirectBtn(true);
  }
}
function startGoogleSignIn() {
  if (!GOOGLE_CLIENT_ID) {
    showAuthForm();
    $("googleSetup")?.classList.remove("hidden");
    $("googleDemoBox")?.classList.remove("hidden");
    const input = $("googleClientIdInput");
    if (input) { input.value = GOOGLE_CLIENT_ID || ""; }
    setAuthError("Add your free Google Client ID in the setup box (one-time) for verified Google login — or use the demo continue below meanwhile.");
    return;
  }
  // Go straight to the OAuth popup account chooser. prompt()/renderButton()
  // are NOT used: their accounts.google.com/gsi/transform iframe renders
  // blank when FedCM/third-party cookies are blocked (Brave, some Chrome),
  // and the notification callback may never fire to trigger a fallback.
  setGoogleStatus("Opening Google sign-in…");
  showGoogleRedirectBtn(true);
  initGoogleSignIn();
  if (googleReady && typeof google !== "undefined" && google.accounts && google.accounts.oauth2) {
    launchGooglePopup();
    return;
  }
  // GIS script still loading: wait briefly for it, then open the popup.
  let tries = 0;
  const waitTimer = setInterval(() => {
    initGoogleSignIn();
    if (googleReady && typeof google !== "undefined" && google.accounts && google.accounts.oauth2) {
      clearInterval(waitTimer);
      launchGooglePopup();
    } else if (++tries > 20) {
      clearInterval(waitTimer);
      setGoogleStatus("Google sign-in didn't load (network or blocker?). Check your connection, or use “Open Google sign-in in this tab” below / email / demo.");
      showGoogleRedirectBtn(true);
    }
  }, 250);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initGoogleSignIn);
else initGoogleSignIn();
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { handleGoogleRedirectReturn(); });
else handleGoogleRedirectReturn();

async function handleAuthSubmit(ev) {
  ev.preventDefault();
  const email = (($("authEmail")?.value) || "").trim().toLowerCase();
  const pass = $("authPassword")?.value || "";
  const users = getUsers();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setAuthError("Please enter a valid email address."); return; }
  if (pass.length < 6) { setAuthError("Password must be at least 6 characters."); return; }
  if (authTabMode === "reset") {
    const confirmReset = $("authConfirm")?.value || "";
    if (pass !== confirmReset) { setAuthError("Passwords do not match."); return; }
    const sr = await dbFetch("/api/reset", { method: "POST", body: JSON.stringify({ email, password: pass }) });
    if (sr.ok) {
      const pwEl = $("authPassword"); if (pwEl) pwEl.value = "";
      switchAuthTab("login");
      $("authEmail").value = email;
      showToast("Password reset ✓ Please log in with your new password.");
      return;
    }
    if (sr.data && sr.data.error) { setAuthError(sr.data.error); return; }
    // offline (static hosting): fall through to local demo reset below
    const idx = users.findIndex((u) => u.email === email);
    if (idx < 0) { setAuthError("No account found for this email."); return; }
    users[idx].pass = hashPassword(email + ":" + pass);
    saveUsers(users);
    const pwEl = $("authPassword");
    if (pwEl) pwEl.value = "";
    switchAuthTab("login");
    $("authEmail").value = email;
    showToast("Password reset ✓ Please log in with your new password.");
    return;
  }
  if (authTabMode === "signup") {
    const name = (($("authName")?.value) || "").trim();
    const confirm = $("authConfirm")?.value || "";
    if (name.length < 2) { setAuthError("Please enter your name."); return; }
    if (pass !== confirm) { setAuthError("Passwords do not match."); return; }
    const sr = await tryServerAuth("signup", { name, email, password: pass });
    if (sr === "handled" || sr === "error") return;
    if (users.some((u) => u.email === email)) { setAuthError("An account with this email already exists. Try logging in."); return; }
    const user = { name, email, pass: hashPassword(email + ":" + pass), createdAt: Date.now() };
    users.push(user);
    saveUsers(users);
    startSession(user);
    return;
  }
  const sr = await tryServerAuth("login", { email, password: pass });
  if (sr === "handled" || sr === "error") return;
  const user = users.find((u) => u.email === email);
  if (!user) { setAuthError("No account found for this email. Try signing up first."); return; }
  if (user.pass !== hashPassword(email + ":" + pass)) { setAuthError("Incorrect password. Please try again."); return; }
  startSession(user);
}
async function demoLogin() {
  const sr = await tryServerAuth("demo", {});
  if (sr === "handled" || sr === "error") return;
  const email = "demo@emovision.app", pass = "demo1234";
  const users = getUsers();
  let user = users.find((u) => u.email === email);
  if (!user) {
    user = { name: "Demo User", email, pass: hashPassword(email + ":" + pass), createdAt: Date.now() };
    users.push(user);
    saveUsers(users);
  }
  startSession(user);
}
async function signOut() {
  if (serverToken) {
    const tok = serverToken;
    serverToken = "";
    try { localStorage.removeItem("emoVisionServerToken"); } catch (e) {}
    try { await fetch("/api/logout", { method: "POST", headers: { Authorization: "Bearer " + tok } }); } catch (e) {}
  }
  currentUser = null;
  guestMode = false;
  sessionStorage.removeItem(SS_GUEST);
  try { localStorage.removeItem(LS_SESSION); } catch (e) {}
  const inp = $("checkinName");
  if (inp) inp.value = "";
  updateCheckinGreet();
  renderAuthState();
  showAuth("login");
  location.reload(); // reload guest/default data after sign-out
}

/* ================= Wiring + init ================= */
function tickClock() {
  const now = new Date();
  const tc = $("topbarClock");
  if (tc) tc.textContent = now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + " · " + now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const td = $("todayDateText");
  if (td) td.textContent = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/* ===== Realistic emoji rendering (Twemoji images, consistent on every device) ===== */
let emojiBusy = false;
function enhanceEmojis(root) {
  if (typeof twemoji === "undefined" || !root) return;
  emojiBusy = true;
  try { twemoji.parse(root, { folder: "svg", ext: ".svg", className: "emoji-img" }); } catch (e) {}
  emojiBusy = false;
}
function initEmojiEnhancer() {
  if (typeof twemoji === "undefined") return;
  enhanceEmojis(document.body);
  const observer = new MutationObserver((mutations) => {
    if (emojiBusy) return;
    const nodes = new Set();
    mutations.forEach((m) => {
      m.addedNodes.forEach((n) => {
        if (n.nodeType === 1) nodes.add(n);
        else if (n.nodeType === 3 && n.parentElement) nodes.add(n.parentElement);
      });
      if (m.type === "characterData" && m.target.parentElement) nodes.add(m.target.parentElement);
    });
    nodes.forEach((n) => {
      if (!n.closest || !n.closest("script, style, textarea, input, select, code")) enhanceEmojis(n);
    });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

document.addEventListener("DOMContentLoaded", () => {
  loadAll();
  migrateLegacy();
  loadSession();
  if (serverToken && currentUser) {
    pullSync().then((ok) => { if (ok) renderAll(); }).catch(() => {});
  }
  if (typeof Chart !== "undefined") {
    Chart.defaults.color = cssVar("--muted", "#8ea0bd");
    Chart.defaults.font.family = "Inter";
  }
  renderProbabilities(null);
  renderAll();
  initEmojiEnhancer();
  tickClock();
  setInterval(tickClock, 1000);

  // Restored daily check-in wiring
  buildMoodChips();
  const savedName = localStorage.getItem("emoVisionUserName");
  if (savedName && $("checkinName")) $("checkinName").value = savedName;
  updateCheckinGreet();
  if (currentUser) syncAuthIdentity();
  updateCheckinIntensity();
  $("checkinName")?.addEventListener("input", updateCheckinGreet);
  $("moodCustom")?.addEventListener("input", (ev) => {
    checkinMood = ev.target.value.trim();
    document.querySelectorAll(".mood-chip").forEach((c) => c.classList.toggle("selected", c.dataset.mood === checkinMood));
  });
  $("checkinIntensity")?.addEventListener("input", updateCheckinIntensity);
  $("logCheckinBtn")?.addEventListener("click", doLogCheckin);
  document.querySelectorAll(".boost-choice").forEach((btn) => {
    btn.addEventListener("click", () => chooseBoost(btn.dataset.choice));
  });
  $("boostAgainBtn")?.addEventListener("click", () => { if (lastBoostChoice && lastBoostChoice !== "music") showBoostContent(lastBoostChoice); });
  document.querySelectorAll(".feedback-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const feel = btn.dataset.feel;
      const scores = feel === "worst" ? makeScores("sad", 0.72) : makeScores("happy", feel === "good" ? 0.75 : 0.62);
      addDetection("manual", scores, "After " + (lastBoostChoice || "check-in") + ": felt " + feel);
      const msg = $("checkinMsg");
      if (msg) msg.textContent = "Thanks for sharing how you feel now ✓";
    });
  });
  $("breathBtn")?.addEventListener("click", toggleBreathing);
  $("exportCsvBtn")?.addEventListener("click", exportDetectionsCSV);

  // Auth wiring (login / sign up / sign out)
  $("openLoginBtn")?.addEventListener("click", () => showAuth("login"));
  $("openSignupBtn")?.addEventListener("click", () => showAuth("signup"));
  $("tabLogin")?.addEventListener("click", () => switchAuthTab("login"));
  $("tabSignup")?.addEventListener("click", () => switchAuthTab("signup"));
  $("authForm")?.addEventListener("submit", handleAuthSubmit);
  $("demoLoginBtn")?.addEventListener("click", demoLogin);
  $("googleBtn")?.addEventListener("click", startGoogleSignIn);
  $("googleRedirectBtn")?.addEventListener("click", startGoogleRedirect);
  const googleDemoContinue = () => {
    const name = ($("googleDemoName")?.value || "").trim();
    const email = (($("googleDemoEmail")?.value || "").trim().toLowerCase());
    if (name.length < 2) { setAuthError("Enter your name for demo Google continue."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/@(gmail\.com|googlemail\.com)$/.test(email)) {
      setAuthError("Demo mode needs a Gmail address (@gmail.com). For school/work Google accounts, add your Client ID in the setup box above.");
      return;
    }
    const users = getUsers();
    let user = users.find((u) => u.email === email);
    if (!user) {
      user = { name, email, pass: hashPassword(email + ":" + Math.random().toString(36).slice(2)), provider: "google-demo", createdAt: Date.now() };
      users.push(user);
      saveUsers(users);
    }
    showToast("Continuing with Google (demo, unverified)…");
    startSession(user);
  };
  $("googleDemoContinue")?.addEventListener("click", googleDemoContinue);
  $("googleDemoEmail")?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); googleDemoContinue(); } });
  const saveGoogleClientId = () => {
    const input = $("googleClientIdInput");
    const v = (input?.value || "").trim();
    if (!v.endsWith(".apps.googleusercontent.com")) { setAuthError("That doesn't look like a Google Client ID (it should end with .apps.googleusercontent.com)."); return; }
    GOOGLE_CLIENT_ID = v;
    try { localStorage.setItem("emoVisionGoogleClientId", v); } catch (e) {}
    googleTokenClient = null;
    googleReady = false;
    googleInitTries = 0;
    initGoogleSignIn();
    $("googleSetup")?.classList.add("hidden");
    setAuthError("");
    showToast("Google Client ID saved ✓ Now tap Continue with Google");
  };
  $("saveGoogleClientIdBtn")?.addEventListener("click", saveGoogleClientId);
  $("googleClientIdInput")?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveGoogleClientId(); } });
  $("emailToggleBtn")?.addEventListener("click", () => {
    showAuthForm();
    switchAuthTab("login");
    setTimeout(() => $("authEmail")?.focus(), 60);
  });
  $("createAccountLink")?.addEventListener("click", () => {
    showAuthForm();
    switchAuthTab("signup");
    setTimeout(() => $("authName")?.focus(), 60);
  });
  $("forgotBtn")?.addEventListener("click", () => switchAuthTab("reset"));
  $("guestBtn")?.addEventListener("click", () => {
    guestMode = true;
    sessionStorage.setItem(SS_GUEST, "1");
    renderAuthState();
    hideAuth();
  });
  $("authCloseBtn")?.addEventListener("click", hideAuth);
  $("signOutBtn")?.addEventListener("click", signOut);
  renderAuthState();
  if (!currentUser && !guestMode) showAuth("login");

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(drawWheel, 150);
  });

  $("startCamBtn").addEventListener("click", startCamera);
  $("stopCamBtn").addEventListener("click", stopCamera);
  $("analyzeBtn").addEventListener("click", doAnalyzeText);
  $("clearTextBtn").addEventListener("click", () => {
    $("sentimentText").value = "";
    $("sentimentResult").classList.add("hidden");
    $("sentimentText").focus();
  });
  document.querySelectorAll(".sample-chip").forEach((chip) => {
    chip.addEventListener("click", () => { $("sentimentText").value = chip.dataset.sample; doAnalyzeText(); });
  });
  $("startMicBtn").addEventListener("click", startMic);
  $("stopMicBtn").addEventListener("click", stopMic);
  $("saveVoiceBtn").addEventListener("click", () => {
    if (!lastVoiceScores) return;
    addDetection("voice", lastVoiceScores, "Voice tone · pitch " + (lastVoicePitch ? lastVoicePitch + " Hz" : "—"));
    const det = detections[detections.length - 1];
    if (det) {
      const voiceFile = "voice-" + new Date(det.ts).toISOString().replace(/[:.]/g, "-") + ".md";
      saveReportToServer("voice-session", voiceFile, buildVoiceReportMarkdown(det)).catch(() => {});
    }
  });
  $("refreshBtn").addEventListener("click", () => { renderAll(); });
  $("clearHistoryBtn").addEventListener("click", () => {
    if (!confirm("Clear all detection history? This cannot be undone.")) return;
    detections = [];
    stats = { faceScans: 0, scansDate: dayKey(Date.now()) };
    saveDetections(); saveStats();
    renderAll();
    renderProbabilities(null);
  });
  // flat voice canvas at rest
  const canvas = $("voiceCanvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#201a17"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.moveTo(0, canvas.height / 2); ctx.lineTo(canvas.width, canvas.height / 2); ctx.stroke();
  }
});

/* ================= EMOTIONAI pages module ================= */
const LS_JOURNAL = "emoVisionJournalV1";
const LS_GRAT = "emoVisionGratitudeV1";
const LS_CHAT = "emoVisionChatV1";
const LS_NOTIF_PREFS = "emoVisionNotifPrefsV1";
const LS_NOTIF_READ = "emoVisionNotifReadDay";
const LS_THEME = "emoVisionThemeV1";
const LS_VIEW = "emoVisionViewV1";

const ACTIVITY_MAP = {
  happy: "Share the good mood — thank someone, journal three good moments, or save a favorite song.",
  sad: "Be gentle with yourself: a short walk, a warm drink, and the breathing exercise in Relaxation Studio.",
  angry: "Cool down first: slow breathing (4-4-4), then write what triggered the feeling in your journal.",
  fear: "Ground yourself: slow breathing, name 5 things you can see, and note what feels uncertain.",
  surprise: "Channel the energy: jot down what surprised you and pick one small next step.",
  disgust: "Reset your senses: fresh air and water, then re-check your mood in a few minutes.",
  neutral: "Keep the steady base: a short walk or a gratitude note can nudge the day upward.",
};
const AFFIRMATIONS = [
  "I am allowed to feel everything I feel, one moment at a time.",
  "Small steps count. Today I only need the next small step.",
  "My feelings are information, not instructions I must obey.",
  "I have survived every hard day so far — that is real evidence.",
  "Rest is productive too. I can pause without falling behind.",
  "I can be kind to myself while I figure things out.",
  "One feeling at a time, one breath at a time.",
  "Progress does not have to be loud to be real.",
  "I deserve the same patience I give to people I love.",
  "Today I will notice one good, ordinary moment.",
];
const JOURNAL_PROMPTS = [
  "What is one small moment from today you would like to remember?",
  "What triggered your strongest feeling today, and what did you need in that moment?",
  "Describe today in three words — then expand on the most important one.",
  "What would you say to yourself if you were your own best friend today?",
  "What is one thing that went slightly better than expected this week?",
];

function showToast(msg) {
  const box = $("toastBox");
  if (!box) return;
  const el = document.createElement("div");
  el.className = "toast-item";
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function applyTheme(mode, silent) {
  const m = mode === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = m;
  try { localStorage.setItem(LS_THEME, m); } catch (e) {}
  const btn = $("themeToggleBtn");
  if (btn) btn.textContent = m === "dark" ? "☀️ Light mode" : "🌙 Dark mode";
  if (typeof Chart !== "undefined") Chart.defaults.color = cssVar("--muted", "#8ea0bd");
  if (!silent) {
    showToast(m === "dark" ? "Dark navy theme on 🌙" : "Light theme on ☀️");
    requestAnimationFrame(() => { if (typeof renderAll === "function") renderAll(); });
  }
}
function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

const VIEW_TITLES = {
  dashboard: "Dashboard", checkin: "Emotion Check-in", results: "Emotion Results", journal: "Mood Journal",
  analytics: "Emotion Analytics", calendar: "Emotion Calendar", insights: "AI Emotion Insights",
  assistant: "AI Mood Assistant", recommendations: "Smart Recommendations", wellness: "Wellness Center",
  relaxation: "Relaxation Studio", achievements: "Achievements", reports: "Reports & Export",
  notifications: "Notifications", settings: "Profile & Settings",
};
function showView(view) {
  document.querySelectorAll("[data-view]:not(.side-item)").forEach((el) => {
    el.style.display = el.dataset.view === view ? "" : "none";
  });
  document.querySelectorAll(".side-item").forEach((b) => {
    const active = b.dataset.viewLink === view;
    b.classList.toggle("active", active);
    if (active) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  const titleEl = $("currentViewTitle");
  if (titleEl) titleEl.textContent = VIEW_TITLES[view] || "Emotion Visualization Dashboard";
  document.title = (VIEW_TITLES[view] || "Emotion Visualization Dashboard") + " · Emotion Visualization Dashboard";
  document.body.classList.remove("sidebar-open");
  $("sidebarBackdrop")?.classList.add("hidden");
  try { localStorage.setItem(LS_VIEW, view); } catch (e) {}
  requestAnimationFrame(() => renderNewPages());
  if (view === "reports" && typeof renderServerReports === "function") renderServerReports();
}

/* ---------- shared computations (from real records only) ---------- */
function emoCounts(list) {
  const c = {};
  EMOTIONS.forEach((e) => { c[e] = 0; });
  list.forEach((d) => { if (c[d.emotion] !== undefined) c[d.emotion] += 1; });
  return c;
}
function topOf(list) {
  if (!list.length) return null;
  const c = emoCounts(list);
  const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return { emotion: top[0], count: top[1] };
}
function positivePct(list) {
  if (!list.length) return 0;
  const pos = list.filter((d) => d.emotion === "happy" || d.emotion === "surprise").length;
  return Math.round((pos / list.length) * 100);
}
function rangeEvidence(list) {
  if (!list.length) return "No records in this range yet";
  const ts = list.map((d) => d.ts);
  return fmtWhen(Math.min(...ts)) + " – " + fmtWhen(Math.max(...ts)) + " · " + list.length + " record(s)";
}
function computeInsights() {
  const now = Date.now(), weekAgo = now - 7 * 86400000, prevStart = now - 14 * 86400000;
  const week = detections.filter((d) => d.ts >= weekAgo);
  const prev = detections.filter((d) => d.ts >= prevStart && d.ts < weekAgo);
  const out = [];
  const top = topOf(detections);
  if (top) {
    out.push({
      icon: EMO_META[top.emotion].icon, title: "Most frequently recorded emotion",
      text: `Your most recorded emotion is ${EMO_META[top.emotion].label} (${top.count} of ${detections.length} records).`,
      evidence: rangeEvidence(detections),
    });
  }
  if (week.length) {
    const pw = positivePct(week), pp = positivePct(prev);
    const diff = pw - pp;
    out.push({
      icon: "📈", title: "Positive mood trend",
      text: prev.length
        ? (diff > 3 ? `Positive share rose to ${pw}% this week (was ${pp}%).` : diff < -3 ? `Positive share eased to ${pw}% this week (was ${pp}%).` : `Your positive share stayed steady at ${pw}% this week (was ${pp}%).`)
        : `Your positive share this week is ${pw}% across ${week.length} record(s).`,
      evidence: rangeEvidence(week) + (prev.length ? " · previous week: " + prev.length + " record(s)" : ""),
    });
  }
  if (week.length || prev.length) {
    out.push({
      icon: "🗓️", title: "Week-over-week comparison",
      text: `This week: ${week.length} record(s), most frequent ${topOf(week) ? EMO_META[topOf(week).emotion].label : "—"}. Previous week: ${prev.length} record(s)${topOf(prev) ? ", most frequent " + EMO_META[topOf(prev).emotion].label : ""}.`,
      evidence: rangeEvidence(week.length ? week : prev),
    });
  }
  {
    const days = new Set(week.map((d) => dayKey(d.ts)));
    out.push({
      icon: "🧭", title: "Mood consistency",
      text: `You recorded emotions on ${days.size} of the last 7 days${days.size >= 5 ? " — a consistent tracking rhythm." : ". Aim for small daily check-ins to spot patterns sooner."}`,
      evidence: rangeEvidence(week),
    });
  }
  {
    const trigCounts = {};
    detections.forEach((d) => { if (d.trigger) trigCounts[d.trigger] = (trigCounts[d.trigger] || 0) + 1; });
    const topTrig = Object.entries(trigCounts).sort((a, b) => b[1] - a[1])[0];
    out.push(topTrig
      ? { icon: "🎯", title: "Frequently reported trigger", text: `“${topTrig[0]}” is the trigger you report most often (${topTrig[1]} time(s)). Noticing it is the first step to changing the pattern.`, evidence: rangeEvidence(detections.filter((d) => d.trigger === topTrig[0])) }
      : { icon: "🎯", title: "Frequently reported trigger", text: "No triggers recorded yet — add an optional trigger when you log a check-in and patterns will appear here.", evidence: "From manual check-ins with a trigger selected" });
  }
  if (detections.length >= 6) {
    const mid = Math.floor(detections.length / 2);
    const t1 = topOf(detections.slice(0, mid)), t2 = topOf(detections.slice(mid));
    out.push({
      icon: "🔄", title: "Pattern shift",
      text: t1.emotion === t2.emotion
        ? `Your dominant emotion stayed ${EMO_META[t2.emotion].label} across the first and second halves of your history.`
        : `Your dominant emotion shifted from ${EMO_META[t1.emotion].label} (earlier records) to ${EMO_META[t2.emotion].label} (recent records).`,
      evidence: rangeEvidence(detections),
    });
  }
  {
    const byWeekday = {};
    detections.forEach((d) => {
      const wd = new Date(d.ts).getDay();
      if (!byWeekday[wd]) byWeekday[wd] = [];
      byWeekday[wd].push(d);
    });
    const scored = Object.entries(byWeekday).filter(([, l]) => l.length >= 2)
      .map(([wd, l]) => ({ wd: Number(wd), pct: positivePct(l), n: l.length }))
      .sort((a, b) => b.pct - a.pct);
    const dayNames = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
    out.push(scored.length
      ? { icon: "🔮", title: "Pattern forecast (estimate)", text: `Historically, your ${dayNames[scored[0].wd]} tend to be your most positive day (${scored[0].pct}% positive across ${scored[0].n} record(s)). This is a pattern estimate from past records — days vary, so treat it as a hint, not a prediction.`, evidence: "Same-weekday records only · uncertainty stated" }
      : { icon: "🔮", title: "Pattern forecast (estimate)", text: "Not enough history per weekday yet (need 2+ records on the same weekday). Keep checking in and a forecast with honest uncertainty will appear here.", evidence: "Based on same-weekday record counts" });
  }
  if (top) {
    out.push({
      icon: "💡", title: "Reflection suggestion",
      text: ACTIVITY_MAP[top.emotion],
      evidence: "Suggested from your most frequent emotion: " + EMO_META[top.emotion].label,
    });
  }
  return out;
}

let weekTrendChart = null, distDashChart = null;
function renderDashCharts() {
  if (typeof Chart === "undefined") return;
  const counts = emoCounts(detections);
  const dctx = $("distChartDash");
  if (dctx) {
    if (distDashChart) distDashChart.destroy();
    distDashChart = new Chart(dctx, {
      type: "doughnut",
      data: { labels: EMOTIONS.map((e) => EMO_META[e].label), datasets: [{ data: EMOTIONS.map((e) => counts[e]), backgroundColor: EMOTIONS.map((e) => EMO_META[e].color), borderColor: cssVar("--card", "#101827"), borderWidth: 3 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, cutout: "62%" },
    });
    const leg = $("distLegendDash");
    if (leg) leg.innerHTML = EMOTIONS.filter((e) => counts[e] > 0).map((e) => `<span><i style="background:${EMO_META[e].color}"></i>${EMO_META[e].label} · ${counts[e]}</span>`).join("") || "<span>No detections yet</span>";
  }
  const wctx = $("weekTrendDash");
  if (wctx) {
    const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const byDay = {};
    detections.forEach((d) => { const k = keyOf(new Date(d.ts)); byDay[k] = (byDay[k] || 0) + 1; });
    const labels = [], data = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      labels.push(d.toLocaleDateString([], { weekday: "short" }));
      data.push(byDay[keyOf(d)] || 0);
    }
    if (weekTrendChart) weekTrendChart.destroy();
    weekTrendChart = new Chart(wctx, {
      type: "bar",
      data: { labels, datasets: [{ label: "Detections", data, backgroundColor: "#22d3ee", hoverBackgroundColor: "#f472b6", borderRadius: 7 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1, color: cssVar("--muted", "#8ea0bd") }, grid: { color: cssVar("--border", "#22345c") } }, x: { grid: { display: false }, ticks: { color: cssVar("--muted", "#8ea0bd") } } },
        plugins: { legend: { display: false } },
      },
    });
  }
}

function renderDetectionList(ulId, list) {
  const ul = $(ulId);
  if (!ul) return;
  ul.innerHTML = list.length
    ? list.map((d) => `<li><span class="dl-ico">${EMO_META[d.emotion].icon}</span><span class="dl-main"><strong>${EMO_META[d.emotion].label} · ${Math.round(d.confidence * 100)}%</strong><small>${esc(d.detail || d.source)}</small></span><span class="dl-time">${fmtWhen(d.ts)}</span></li>`).join("")
    : '<li><span class="dl-main">No detections yet.</span></li>';
}

function renderLatestResult(detOverride) {
  const empty = $("resultEmpty"), latest = $("resultLatest");
  if (!empty || !latest) return;
  const d = detOverride || detections[detections.length - 1];
  if (!d) { empty.classList.remove("hidden"); latest.classList.add("hidden"); return; }
  empty.classList.add("hidden");
  latest.classList.remove("hidden");
  const meta = EMO_META[d.emotion];
  $("resultEmoji").textContent = meta.icon;
  $("resultEmotion").textContent = meta.label;
  $("resultEmotion").style.color = meta.color;
  $("resultMeta").textContent = d.source + " · " + fmtWhen(d.ts) + " · Confidence " + Math.round(d.confidence * 100) + "%";
  $("resultDetail").textContent = d.detail || "—";
  const sorted = EMOTIONS.slice().sort((a, b) => (d.scores[b] || 0) - (d.scores[a] || 0));
  $("resultProbs").innerHTML = sorted.map((e) =>
    `<div class="prob-row"><span class="pname">${EMO_META[e].icon} ${EMO_META[e].label}</span><div class="prob-track"><i style="width:${((d.scores[e] || 0) * 100).toFixed(1)}%;background:${EMO_META[e].color}"></i></div><span class="prob-val">${Math.round((d.scores[e] || 0) * 100)}%</span></div>`
  ).join("");
  $("correctedNote").textContent = d.correctedEmotion ? "You corrected this result to " + EMO_META[d.correctedEmotion].label + " ✓" : "";
}

function buildCorrectButtons() {
  const row = $("correctRow");
  if (!row || row.children.length) return;
  row.innerHTML = EMOTIONS.map((e) => `<button type="button" class="correct-btn" data-emotion="${e}">${EMO_META[e].icon} ${EMO_META[e].label}</button>`).join("");
  row.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-emotion]");
    if (!btn || !detections.length) return;
    const d = detections[detections.length - 1];
    d.correctedEmotion = btn.dataset.emotion;
    d.emotion = btn.dataset.emotion;
    saveDetections();
    queueSync();
    renderAll();
    showToast("Result corrected to " + EMO_META[btn.dataset.emotion].label + " ✓");
  });
}

/* ---------- Journal ---------- */
let journalEntries = [], editingJournalId = null;
function loadJournal() {
  try { journalEntries = JSON.parse(localStorage.getItem(journalKey())) || []; } catch (e) { journalEntries = []; }
  if (!localStorage.getItem(journalKey())) {
    const now = Date.now();
    journalEntries = [
      { id: "jseed1", ts: now - 86400000, mood: "happy", note: "Sample entry — a calm morning walk helped a lot today." },
      { id: "jseed2", ts: now - 3 * 86400000, mood: "sad", note: "Sample entry — felt low after a long day. Writing it down helped." },
    ];
    saveJournal();
  }
  journalEntries.sort((a, b) => b.ts - a.ts);
}
function saveJournal() { try { localStorage.setItem(journalKey(), JSON.stringify(journalEntries)); } catch (e) {} }
function toLocalInput(ts) {
  const d = new Date(ts), p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
}
function resetJournalForm() {
  editingJournalId = null;
  const when = $("journalWhen");
  if (when) when.value = toLocalInput(Date.now());
  const note = $("journalNote");
  if (note) note.value = "";
  const mood = $("journalMood");
  if (mood) mood.value = "happy";
  const saveBtn = $("journalSaveBtn");
  if (saveBtn) saveBtn.textContent = "Save entry";
  $("journalFormTitle").textContent = "New journal entry";
  $("journalCancelBtn")?.classList.add("hidden");
}
function renderJournal() {
  const ul = $("journalList");
  if (!ul) return;
  const q = (($("journalSearch")?.value) || "").trim().toLowerCase();
  const filter = $("journalFilter")?.value || "all";
  const list = journalEntries
    .filter((e) => (filter === "all" || e.mood === filter) && (!q || (e.note + " " + EMO_META[e.mood].label).toLowerCase().includes(q)))
    .sort((a, b) => b.ts - a.ts);
  ul.innerHTML = list.length
    ? list.map((e) => `<li class="journal-item"><div class="journal-item-head"><span class="dl-ico">${EMO_META[e.mood].icon}</span><strong>${EMO_META[e.mood].label}</strong><time>${fmtWhen(e.ts)}</time><span class="item-actions"><button type="button" class="mini-btn" data-act="edit" data-id="${e.id}">Edit</button><button type="button" class="mini-btn danger" data-act="delete" data-id="${e.id}">Delete</button></span></div><p>${esc(e.note)}</p></li>`).join("")
    : '<li class="empty-note">No journal entries found. Write your first one above.</li>';
}
function saveJournalEntry() {
  const whenVal = $("journalWhen")?.value || "";
  const ts = new Date(whenVal).getTime();
  const mood = $("journalMood")?.value || "neutral";
  const note = ($("journalNote")?.value || "").trim();
  if (!whenVal || isNaN(ts)) { showToast("Please choose a date and time."); return; }
  if (!note) { showToast("Please write a reflection first."); $("journalNote")?.focus(); return; }
  if (editingJournalId) {
    const entry = journalEntries.find((e) => e.id === editingJournalId);
    if (entry) { entry.ts = ts; entry.mood = mood; entry.note = note; }
    showToast("Journal entry updated ✓");
  } else {
    journalEntries.push({ id: "j" + Date.now().toString(36), ts, mood, note });
    showToast("Journal entry saved 📖");
  }
  saveJournal();
  queueSync();
  resetJournalForm();
  renderJournal();
  renderNewPages();
}

/* ---------- Monthly calendar ---------- */
let calCursor = new Date(); calCursor.setDate(1);
let selectedCalKey = dayKey(Date.now());
function renderMonthCalendar() {
  const label = $("calMonthLabel"), grid = $("monthCalendar");
  if (!label || !grid) return;
  label.textContent = calCursor.toLocaleDateString([], { month: "long", year: "numeric" });
  const year = calCursor.getFullYear(), month = calCursor.getMonth();
  const first = new Date(year, month, 1);
  const blanks = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = {};
  detections.forEach((d) => { byDay[keyOf(new Date(d.ts))] = d; });
  const journalDays = new Set(journalEntries.map((e) => keyOf(new Date(e.ts))));
  let html = "";
  for (let i = 0; i < blanks; i++) html += '<span class="mcal-cell blank"></span>';
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    const k = keyOf(d);
    const det = byDay[k];
    const isToday = k === dayKey(Date.now());
    const isSel = k === selectedCalKey;
    const content = det ? EMO_META[det.emotion].icon : day;
    const bg = det ? ` style="background:${EMO_META[det.emotion].color}33"` : "";
    const title = det ? `${esc(EMO_META[det.emotion].label)} · ${Math.round(det.confidence * 100)}%${journalDays.has(k) ? " · journal entry" : ""}` : (journalDays.has(k) ? "Journal entry" : "No check-in");
    html += `<button type="button" class="mcal-cell${det ? " filled" : ""}${isToday ? " today" : ""}${isSel ? " selected" : ""}" data-key="${k}" title="${title}"${bg}>${content}</button>`;
  }
  grid.innerHTML = html;
  renderCalDayDetail();
}
function renderCalDayDetail() {
  const box = $("calDayDetail"), title = $("calDayTitle");
  if (!box) return;
  const [y, m, d] = selectedCalKey.split("-").map(Number);
  const dateObj = new Date(y, m, d);
  if (title) title.textContent = dateObj.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const keyOf = (dt) => `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
  const dets = detections.filter((x) => keyOf(new Date(x.ts)) === selectedCalKey);
  const journals = journalEntries.filter((e) => keyOf(new Date(e.ts)) === selectedCalKey);
  if (!dets.length && !journals.length) {
    box.innerHTML = '<p class="empty-note">Nothing recorded on this day yet.</p>';
    return;
  }
  let html = '<ul class="cal-day-list">';
  dets.forEach((x) => { html += `<li>${EMO_META[x.emotion].icon} <strong>${EMO_META[x.emotion].label}</strong> · ${x.source} · ${Math.round(x.confidence * 100)}% <span style="color:var(--muted)">${fmtTime(x.ts)}${x.detail ? " — " + esc(x.detail) : ""}</span></li>`; });
  journals.forEach((e) => { html += `<li>📖 <strong>Journal</strong> <span style="color:var(--muted)">“${esc(e.note)}”</span></li>`; });
  html += "</ul>";
  box.innerHTML = html;
}

/* ---------- Insights / Recommendations / Achievements ---------- */
function renderInsightsPage() {
  const grid = $("insightsGrid");
  if (!grid) return;
  const items = computeInsights();
  grid.innerHTML = items.length
    ? items.map((i) => `<article class="card insight-card"><div class="ic-title">${i.icon} ${esc(i.title)}</div><p class="ic-text">${esc(i.text)}</p><p class="ic-evidence">${esc(i.evidence)}</p></article>`).join("")
    : '<article class="card"><p class="empty-note">Log a few check-ins first — insights are computed from your real records.</p></article>';
}
function renderRecommendations() {
  const grid = $("recommendationsGrid");
  if (!grid) return;
  const counts = emoCounts(detections);
  const present = EMOTIONS.filter((e) => counts[e] > 0).sort((a, b) => counts[b] - counts[a]);
  const top = topOf(detections);
  if (!present.length) {
    grid.innerHTML = '<article class="card"><p class="empty-note">No records yet — log a check-in and personalized recommendations will appear here.</p></article>';
    return;
  }
  grid.innerHTML = present.slice(0, 4).map((e, idx) =>
    `<article class="card insight-card"><div class="ic-title">${idx === 0 ? "⭐ " : ""}${EMO_META[e].icon} For ${EMO_META[e].label.toLowerCase()} moments</div><p class="ic-text">${esc(ACTIVITY_MAP[e])}</p><p class="ic-evidence">${counts[e]} record(s) in this emotion · ${rangeEvidence(detections.filter((d) => d.emotion === e))}</p></article>`
  ).join("");
}
function renderAchievements() {
  const grid = $("achievementsGrid");
  if (!grid) return;
  const streak = computeStreakDays();
  const weekAgo = Date.now() - 7 * 86400000;
  const manualWeek = detections.filter((d) => d.source === "manual" && d.ts >= weekAgo).length;
  const weekDets = detections.filter((d) => d.ts >= weekAgo);
  const weekActiveDays = new Set(weekDets.map((d) => dayKey(d.ts))).size;
  const bySource = (s) => detections.filter((d) => d.source === s).length;
  const defs = [
    { icon: "🌱", name: "First Check-in", desc: "Log your first daily check-in.", ok: bySource("manual") >= 1, prog: bySource("manual") + " manual check-in(s)" },
    { icon: "🔍", name: "Emotion Explorer", desc: "Try face, text and voice detection.", ok: bySource("face") >= 1 && bySource("text") >= 1 && bySource("voice") >= 1, prog: `face ${bySource("face")} · text ${bySource("text")} · voice ${bySource("voice")}` },
    { icon: "📊", name: "10 Detections", desc: "Record 10 emotions in total.", ok: detections.length >= 10, prog: detections.length + " / 10" },
    { icon: "🏅", name: "50 Detections", desc: "Record 50 emotions in total.", ok: detections.length >= 50, prog: detections.length + " / 50" },
    { icon: "🔥", name: "3-Day Streak", desc: "Check in on 3 consecutive days.", ok: streak >= 3, prog: streak + "-day current streak" },
    { icon: "🌟", name: "7-Day Streak", desc: "Check in on 7 consecutive days.", ok: streak >= 7, prog: streak + "-day current streak" },
    { icon: "📅", name: "Active Week", desc: "Record emotions on 5 different days this week.", ok: weekActiveDays >= 5, prog: weekActiveDays + " / 5 active days" },
    { icon: "🎯", name: "Goal Crusher", desc: "Hit the weekly goal of 5 manual check-ins.", ok: manualWeek >= 5, prog: manualWeek + " / 5 this week" },
    { icon: "💚", name: "Positive Week", desc: "Reach 60%+ positive share with at least 3 records this week.", ok: weekDets.length >= 3 && positivePct(weekDets) >= 60, prog: positivePct(weekDets) + "% positive this week" },
    { icon: "📖", name: "Journal Keeper", desc: "Write a mood journal entry.", ok: journalEntries.length >= 1, prog: journalEntries.length + " entr(ies)" },
    { icon: "🙏", name: "Gratitude Habit", desc: "Add 3 gratitude notes.", ok: gratitudeEntries.length >= 3, prog: gratitudeEntries.length + " / 3" },
    { icon: "🧘", name: "Mindful Minute", desc: "Complete a meditation timer session.", ok: (activityCounts.meditation || 0) >= 1, prog: (activityCounts.meditation || 0) + " session(s)" },
    { icon: "🫧", name: "Deep Breath", desc: "Complete a guided breathing session.", ok: (activityCounts.breathing || 0) >= 1, prog: (activityCounts.breathing || 0) + " session(s)" },
  ];
  grid.innerHTML = defs.map((a) =>
    `<article class="card achievement-card ${a.ok ? "unlocked" : "locked"}"><span class="ach-ico">${a.icon}</span><div><h4>${esc(a.name)}</h4><p>${esc(a.desc)}</p><p class="ach-state" style="color:${a.ok ? "#059669" : "#a8a29e"}">${a.ok ? "Unlocked ✓" : "Locked"} · ${esc(a.prog)}</p></div></article>`
  ).join("");
}

/* ---------- AI Mood Assistant (rule-based, data-aware) ---------- */
let chatHistory = [];
function loadChat() {
  try { chatHistory = JSON.parse(localStorage.getItem(chatKey())) || []; } catch (e) { chatHistory = []; }
}
function saveChat() { try { localStorage.setItem(chatKey(), JSON.stringify(chatHistory.slice(-40))); } catch (e) {} }
function appendChat(role, text, save) {
  const log = $("chatLog");
  const msg = { role, text, ts: Date.now() };
  if (save !== false) { chatHistory.push(msg); saveChat(); queueSync(); }
  if (log) {
    const el = document.createElement("div");
    el.className = "chat-msg " + role;
    el.style.whiteSpace = "pre-line";
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
  }
  return msg;
}
function computeAssistantReply(raw) {
  const t = (" " + raw.toLowerCase() + " ");
  const name = currentUser ? currentUser.name.split(" ")[0] : (($("checkinName")?.value || "").trim().split(" ")[0] || "friend");
  const latest = detections[detections.length - 1];
  const top = topOf(detections);
  const streak = computeStreakDays();
  if (/(breath|breathe|calm down|relax)/.test(t)) {
    return "Let's slow down together, " + name + ". Try this: breathe in for 4… hold for 4… breathe out for 4. Repeat for a minute — there is a guided circle in the Relaxation Studio if you want to follow along.";
  }
  if (/(journal|prompt|write)/.test(t)) {
    return "Here's a gentle prompt for today: “" + JOURNAL_PROMPTS[Math.floor(Math.random() * JOURNAL_PROMPTS.length)] + "” You can save your reflection on the Mood Journal page.";
  }
  if (/(affirm|motivat|encourag|inspire)/.test(t)) {
    return AFFIRMATIONS[Math.floor(Math.random() * AFFIRMATIONS.length)];
  }
  if (/(week|summary|report|progress|pattern)/.test(t)) {
    const weekAgo = Date.now() - 7 * 86400000;
    const week = detections.filter((d) => d.ts >= weekAgo);
    if (!week.length) return "You haven't recorded anything this week yet, " + name + ". A quick check-in on the Emotion Check-in page is a great place to start.";
    const wtop = topOf(week);
    return "This week you recorded " + week.length + " emotion(s). Your most frequent was " + EMO_META[wtop.emotion].label + " (" + wtop.count + "), with a positive share of " + positivePct(week) + "%. Your current streak is " + streak + " day(s). Small, steady check-ins make these summaries richer over time.";
  }
  if (/(stress|stressed|overwhelm|pressure)/.test(t)) {
    return "That sounds really stressful, " + name + ". Let's release some pressure together: unclench your jaw and shoulders, breathe in for 4… hold for 4… out for 4. I can guide you now — tap Start breathing in the Relaxation Studio, or try this: write down the one biggest pressure point and the smallest next step.";
  }
  if (/(sad|down|depress|low|cry)/.test(t)) {
    return "I'm sorry today feels heavy, " + name + ". You don't have to fix everything at once. A short walk, a glass of water, and slow breathing can help a little. " + ACTIVITY_MAP.sad + " I'm here — would a journal prompt help?";
  }
  if (/(angry|furious|frustrat|annoy)/.test(t)) {
    return "It's okay to feel angry — feelings are information, not orders. " + ACTIVITY_MAP.angry;
  }
  if (/(anxious|anxiety|afraid|scared|worried|panic)/.test(t)) {
    return "That uneasy feeling makes sense when things feel uncertain, " + name + ". " + ACTIVITY_MAP.fear + " If it feels overwhelming, consider talking to someone you trust.";
  }
  if (/(happy|great|good|awesome|wonderful)/.test(t)) {
    return "Love to hear that, " + name + "! 🎉 " + ACTIVITY_MAP.happy + " Saving a note in your Mood Journal can help you revisit this feeling later.";
  }
  if (/(tired|sleep|exhaust)/.test(t)) {
    return "You sound tired. A short rest beats pushing through. Try dimming screens, slow breathing, and an early wind-down tonight — your future self will thank you.";
  }
  if (/(thank|thanks)/.test(t)) return "You're very welcome, " + name + ". I'm glad to help. 💛";
  if (/\b(hi|hello|hey)\b/.test(t)) {
    return "Hi, " + name + "! 👋 " + (latest ? "Your latest recorded mood was " + EMO_META[latest.emotion].label + " via " + latest.source + ". " : "") + "How can I support you today — a breathing exercise, a journal prompt, or a look at your week?";
  }
  if (latest) {
    return "I noticed your latest recorded mood was " + EMO_META[latest.emotion].label + " (via " + latest.source + ", " + fmtWhen(latest.ts) + "). " + ACTIVITY_MAP[latest.emotion] + " Want a journal prompt or a breathing exercise?";
  }
  return "I'm here to listen, " + name + ". Tell me how you're feeling, or ask for a breathing exercise, a journal prompt, or a summary of your week. One small check-in can start a clearer pattern.";
}
function sendChat(text) {
  const clean = (text || "").trim();
  if (!clean) return;
  appendChat("user", clean);
  const log = $("chatLog");
  const typing = document.createElement("div");
  typing.className = "chat-msg bot";
  typing.textContent = "…";
  if (log) { log.appendChild(typing); log.scrollTop = log.scrollHeight; }
  setTimeout(() => {
    typing.remove();
    appendChat("bot", computeAssistantReply(clean));
  }, 650);
}

/* ---------- Wellness: affirmations, gratitude, meditation, breathing #2 ---------- */
let gratitudeEntries = [];
function loadGratitude() {
  try { gratitudeEntries = JSON.parse(localStorage.getItem(gratitudeKey())) || []; } catch (e) { gratitudeEntries = []; }
}
function saveGratitude() { try { localStorage.setItem(gratitudeKey(), JSON.stringify(gratitudeEntries)); } catch (e) {} }
function renderGratitude() {
  const ul = $("gratitudeList");
  if (!ul) return;
  ul.innerHTML = gratitudeEntries.length
    ? gratitudeEntries.slice().reverse().map((g) => `<li><span class="dl-ico">🙏</span><span class="dl-main"><strong>${esc(g.text)}</strong><small>${fmtWhen(g.ts)}</small></span><button type="button" class="mini-btn danger" data-grat-del="${g.id}">Delete</button></li>`).join("")
    : '<li><span class="dl-main">No gratitude notes yet — add your first above.</span></li>';
}
let currentAffirmIdx = 0;
function renderAffirmation(idx) {
  const el = $("affirmationText");
  if (!el) return;
  if (typeof idx === "number") currentAffirmIdx = idx;
  else {
    const now = new Date();
    const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
    currentAffirmIdx = dayOfYear % AFFIRMATIONS.length;
  }
  el.textContent = "“" + AFFIRMATIONS[currentAffirmIdx] + "”";
}
let breath2Timer = null, breath2Step = 0;
function toggleBreathing2() {
  const btn = $("breath2Btn"), circle = $("breath2Circle"), txt = $("breath2Text");
  if (!btn || !circle || !txt) return;
  if (breath2Timer) {
    clearTimeout(breath2Timer); breath2Timer = null;
    recordActivity("breathing");
    btn.textContent = "▶ Start breathing";
    txt.textContent = "Ready?";
    circle.classList.remove("expand", "contract");
    return;
  }
  const phases = [{ t: "Breathe in", d: 4000 }, { t: "Hold", d: 4000 }, { t: "Breathe out", d: 4000 }];
  btn.textContent = "⏸ Stop";
  breath2Step = 0;
  const cycle = () => {
    const p = phases[breath2Step % phases.length];
    breath2Step += 1;
    txt.textContent = p.t;
    circle.classList.toggle("expand", p.t === "Breathe in");
    circle.classList.toggle("contract", p.t === "Breathe out");
    breath2Timer = setTimeout(cycle, p.d);
  };
  cycle();
}
let medTimer = null, medEndAt = 0;
function fmtClock(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}
function stopMeditation(finished) {
  if (medTimer) clearInterval(medTimer);
  medTimer = null;
  const btn = $("medStartBtn");
  if (btn) btn.textContent = "▶ Start";
  const disp = $("medDisplay");
  if (disp) disp.textContent = fmtClock(Number($("medMinutes")?.value || 5) * 60);
  if (finished) { recordActivity("meditation"); showToast("Meditation complete 🎉 Well done."); }
}
function toggleMeditation() {
  if (medTimer) { stopMeditation(false); showToast("Meditation stopped."); return; }
  const mins = Number($("medMinutes")?.value || 5);
  medEndAt = Date.now() + mins * 60000;
  const btn = $("medStartBtn");
  if (btn) btn.textContent = "⏸ Stop";
  const disp = $("medDisplay");
  const tick = () => {
    const left = Math.max(0, Math.ceil((medEndAt - Date.now()) / 1000));
    if (disp) disp.textContent = fmtClock(left);
    if (left <= 0) {
      stopMeditation(true);
      try {
        const ac = new AudioContext();
        const osc = ac.createOscillator(), gain = ac.createGain();
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.12, ac.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.6);
        osc.connect(gain); gain.connect(ac.destination);
        osc.start(); osc.stop(ac.currentTime + 0.65);
      } catch (e) {}
    }
  };
  tick();
  medTimer = setInterval(tick, 250);
}

/* ---------- Notifications ---------- */
let notifPrefs = { daily: true, weekly: true, streak: true, journal: true, wellbeing: true };
function loadNotifPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_NOTIF_PREFS));
    if (raw) notifPrefs = { daily: true, weekly: true, streak: true, journal: true, wellbeing: true, ...raw };
  } catch (e) {}
}
function saveNotifPrefs() { try { localStorage.setItem(LS_NOTIF_PREFS, JSON.stringify(notifPrefs)); } catch (e) {} }
function genNotifications() {
  const items = [];
  const todayKey = dayKey(Date.now());
  const manualToday = detections.some((d) => d.source === "manual" && dayKey(d.ts) === todayKey);
  if (notifPrefs.daily && !manualToday) items.push({ icon: "🌸", title: "Time for today's check-in", text: "A quick mood check-in takes about 20 seconds." });
  const streak = computeStreakDays();
  if (notifPrefs.streak && streak >= 2) items.push({ icon: "🔥", title: streak + "-day streak", text: "You're building a steady habit — keep it going." });
  const weekAgo = Date.now() - 7 * 86400000;
  const week = detections.filter((d) => d.ts >= weekAgo);
  if (notifPrefs.weekly && week.length >= 3) items.push({ icon: "📈", title: "Your week so far", text: positivePct(week) + "% positive across " + week.length + " record(s) this week." });
  const manualWeek = detections.filter((d) => d.source === "manual" && d.ts >= weekAgo).length;
  if (manualWeek >= 5) items.push({ icon: "🎯", title: "Weekly goal reached", text: "You hit 5 manual check-ins this week. Amazing consistency!" });
  else if (manualWeek === 4) items.push({ icon: "🎯", title: "Almost there", text: "One more check-in reaches your weekly goal of 5." });
  if (notifPrefs.journal && !journalEntries.some((e) => dayKey(e.ts) === todayKey)) items.push({ icon: "📖", title: "Journal reminder", text: "A few reflective lines can reveal patterns words alone can't." });
  if (notifPrefs.wellbeing && activityLastDay !== todayKey) items.push({ icon: "🧘", title: "Wellbeing moment", text: "Try a 1-minute breathing reset in the Relaxation Studio today." });
  const latest = detections[detections.length - 1];
  if (latest && dayKey(latest.ts) === todayKey) items.push({ icon: EMO_META[latest.emotion].icon, title: "Latest: " + EMO_META[latest.emotion].label, text: "Via " + latest.source + " at " + fmtTime(latest.ts) + (latest.detail ? " — " + latest.detail : "") });
  return items;
}
function renderNotifications() {
  const ul = $("notifList");
  const badge = $("notifBadge");
  const items = genNotifications();
  if (ul) {
    ul.innerHTML = items.length
      ? items.map((n) => `<li><span class="dl-ico">${n.icon}</span><span class="dl-main"><strong>${esc(n.title)}</strong><small>${esc(n.text)}</small></span></li>`).join("")
      : '<li><span class="dl-main">All caught up 🎉 No new updates.</span></li>';
  }
  const readToday = localStorage.getItem(LS_NOTIF_READ) === dayKey(Date.now());
  if (badge) {
    badge.textContent = items.length;
    badge.classList.toggle("hidden", readToday || items.length === 0);
  }
  const topBadge = $("topNotifBadge");
  if (topBadge) {
    topBadge.textContent = items.length;
    topBadge.classList.toggle("hidden", readToday || items.length === 0);
  }
}

/* ---------- Reports ---------- */
function renderReportSummary() {
  const box = $("reportSummary");
  if (!box) return;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const month = detections.filter((d) => d.ts >= monthStart);
  if (!month.length) { box.innerHTML = '<p class="empty-note">No records this month yet.</p>'; return; }
  const counts = emoCounts(month);
  const top = topOf(month);
  box.innerHTML = `<ul class="report-summary-list">
    <li><span>Total records this month</span><strong>${month.length}</strong></li>
    <li><span>Most frequent emotion</span><strong>${EMO_META[top.emotion].icon} ${EMO_META[top.emotion].label} (${top.count})</strong></li>
    <li><span>Positive share</span><strong>${positivePct(month)}%</strong></li>
    ${EMOTIONS.filter((e) => counts[e] > 0).map((e) => `<li><span>${EMO_META[e].icon} ${EMO_META[e].label}</span><strong>${counts[e]}</strong></li>`).join("")}
  </ul>`;
}
function exportAllJSON() {
  const data = { exportedAt: new Date().toISOString(), detections, journalEntries, gratitudeEntries };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "emovision-export.json";
  a.click();
  URL.revokeObjectURL(a.href);
  showToast("Data exported as JSON ⬇");
}
function downloadMonthlyPDF() {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const month = detections.filter((d) => d.ts >= monthStart).slice().reverse();
  const counts = emoCounts(month);
  const top = topOf(month);
  const rows = month.map((d) => `<tr><td>${new Date(d.ts).toLocaleString()}</td><td>${esc(d.source)}</td><td>${EMO_META[d.emotion].label}</td><td>${Math.round(d.confidence * 100)}%</td><td>${esc(d.detail || "")}</td></tr>`).join("");
  const bodyHtml =
    "<h1>🔷 Emotion Visualization Dashboard — Monthly Report</h1>" +
    "<p>" + now.toLocaleDateString([], { month: "long", year: "numeric" }) + " · Generated " + now.toLocaleString() + "</p>" +
    (month.length
    ? "<p><strong>Total records:</strong> " + month.length + " · <strong>Most frequent:</strong> " + (top ? EMO_META[top.emotion].label : "—") + " · <strong>Positive share:</strong> " + positivePct(month) + "%</p>" +
      "<p>" + EMOTIONS.filter((e) => counts[e] > 0).map((e) => EMO_META[e].label + ": " + counts[e]).join(" · ") + "</p>" +
      "<table><thead><tr><th>Time</th><th>Source</th><th>Emotion</th><th>Confidence</th><th>Detail</th></tr></thead><tbody>" + rows + "</tbody></table>"
    : "<p>No records this month yet.</p>") +
    "<p style='margin-top:20px;color:#78716c;font-size:12px'>Emotion estimates are supportive reflections, not psychological diagnoses. Generated by Emotion Visualization Dashboard.</p>";
  openPrintableReport("Emotion Visualization Dashboard — Monthly Report", bodyHtml);
}

/* ---------- Dashboard extras + page renders ---------- */
function renderDashExtras() {
  renderDetectionList("dashRecent", detections.slice(-6).reverse());
  const insights = computeInsights();
  const dashText = $("dashInsight"), dashEv = $("dashInsightEvidence");
  if (dashText) dashText.textContent = insights.length ? insights[0].text : "Log a few check-ins and your weekly insight will appear here — computed from your real records.";
  if (dashEv) dashEv.textContent = insights.length ? "Evidence: " + insights[0].evidence : "";
  const top = topOf(detections);
  const rec = $("dashRecommend");
  if (rec) rec.textContent = top ? ACTIVITY_MAP[top.emotion] : "Start with a quick check-in below, then pick a supportive activity here.";
  const wg = $("wellnessGoalText");
  if (wg) {
    const weekAgo = Date.now() - 7 * 86400000;
    const manualWeek = detections.filter((d) => d.source === "manual" && d.ts >= weekAgo).length;
    wg.textContent = manualWeek + " / 5 manual check-ins this week · 🔥 " + computeStreakDays() + "-day streak · 📖 " + journalEntries.length + " journal entr" + (journalEntries.length === 1 ? "y" : "ies") + " · 🙏 " + gratitudeEntries.length + " gratitude note(s) · 🧘 " + ((activityCounts.meditation || 0) + (activityCounts.breathing || 0) + (activityCounts.calm || 0) + (activityCounts.relaxation || 0)) + " relaxation session(s).";
  }
}
function buildFaceReportMarkdown(sess) {
  const meta = EMO_META[sess.dominant] || EMO_META.neutral;
  const lines = [
    "# Face Emotion Session Report",
    "",
    `- Session ID: ${sess.id}`,
    `- Started: ${new Date(sess.startedAt).toLocaleString()}`,
    `- Ended: ${new Date(sess.endedAt).toLocaleString()}`,
    `- Mode: ${sess.mode === "demo" ? "Demo simulation" : "Live camera"}`,
    `- Duration: ${fmtDur(sess.totalMs)} (${Math.round(sess.totalMs / 1000)}s)`,
    `- Dominant emotion: ${meta.label} (${sess.dominantShare}%)`,
    `- Emotion changes: ${sess.changes}`,
    `- Segments: ${sess.segments.length}`,
    `- Avg movement: ${(sess.avgMovement || 0).toFixed(2)} px/frame`,
    `- Peak movement: ${(sess.peakMovement || 0).toFixed(2)} px/frame`,
    "",
    "| # | Started | Emotion | Duration (s) | Share (%) | Peak confidence (%) | Avg movement (px/frame) |",
    "|---|---|---|---|---|---|---|",
  ];
  sess.segments.forEach((s, i) => {
    const m = EMO_META[s.emotion];
    lines.push(`| ${i + 1} | ${fmtTime(s.startedAt)} | ${m.label} | ${Math.round(s.duration / 1000)} | ${Math.round((s.duration / (sess.totalMs || 1)) * 100)} | ${Math.round((s.peak || 0) * 100)} | ${(s.avgMovement || 0).toFixed(2)} |`);
  });
  lines.push("", "Facial-expression estimates support reflection and are not psychological diagnoses.", "Generated by Emotion Visualization Dashboard.");
  return lines.join("\n");
}
function buildVoiceReportMarkdown(det) {
  const meta = EMO_META[det.emotion] || EMO_META.neutral;
  return [
    "# Voice Emotion Report",
    "",
    `- Time: ${new Date(det.ts).toLocaleString()}`,
    `- Heard emotion: ${meta.label}`,
    `- Confidence: ${Math.round((det.confidence || 0) * 100)}%`,
    `- Detail: ${det.detail || "-"}`,
    `- Method: ${voiceModelActive ? "Pretrained wav2vec2 speech-emotion model (Transformers.js/ONNX)" : "Volume/pitch heuristic fallback"}`,
    `- Source: voice (detection ${det.id})`,
    "",
    "Voice-emotion estimates support reflection and are not psychological diagnoses.",
    "Generated by Emotion Visualization Dashboard.",
  ].join("\n");
}
async function saveReportToServer(kind, filename, content, contentBase64) {
  if (!serverToken || !currentUser) return false;
  const body = contentBase64 ? { kind, filename, contentBase64 } : { kind, filename, content };
  const r = await dbFetch("/api/reports", { method: "POST", body: JSON.stringify(body) });
  if (r.ok && r.data && r.data.ok) {
    showToast("Report saved to server folder: " + (r.data.folder || "reports/"));
    renderServerReports();
    return true;
  }
  return false;
}
async function renderServerReports() {
  const ul = $("serverReportsList");
  if (!ul) return;
  if (!serverToken || !currentUser) {
    ul.innerHTML = '<li><span class="dl-main">Sign in on the Node server to save face/voice reports into the project <code>reports/</code> folder.</span></li>';
    return;
  }
  const r = await dbFetch("/api/reports");
  if (!r.ok || !r.data || !Array.isArray(r.data.reports)) {
    ul.innerHTML = '<li><span class="dl-main">Could not load saved reports (server offline?).</span></li>';
    return;
  }
  ul.innerHTML = r.data.reports.length
    ? r.data.reports.map((rep) => `<li><span class="dl-ico">${rep.kind === "voice-session" ? "🎙️" : "🎬"}</span><span class="dl-main"><strong>${esc(rep.filename)}</strong><small>${new Date(rep.created_at).toLocaleString()} · ${esc(rep.kind)}</small></span><button type="button" class="mini-btn" data-report-dl="${rep.id}">Download</button></li>`).join("")
    : '<li><span class="dl-main">No saved reports yet — stop a camera session or save a voice emotion.</span></li>';
}

async function savePdfBlobToServer(kind, filename, blob) {
  if (!serverToken || !currentUser || !blob) return false;
  try {
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return await saveReportToServer(kind, filename, null, btoa(binary));
  } catch (e) { return false; }
}
function pdfFooterPages(doc, label) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(9);
    doc.setTextColor(130);
    doc.text(`Emotion Visualization Dashboard | ${label} | Page ${i} of ${pages}`, 14, 290);
    doc.setTextColor(0);
  }
}
function downloadBlobFile(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
function downloadFaceSessionPDF(sess) {
  if (!sess) { showToast("No face session yet — start the camera, then stop to create one."); return; }
  if (!window.jspdf) { showToast("PDF library failed to load — check internet connection."); return; }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const meta = EMO_META[sess.dominant] || EMO_META.neutral;
  doc.setFont("helvetica", "bold"); doc.setFontSize(17);
  doc.text("Face Emotion Session Report — Camera", 14, 18);
  doc.setFont("helvetica", "normal"); doc.setFontSize(11);
  let y = 27;
  [
    `Session: ${sess.id}`,
    `Started: ${new Date(sess.startedAt).toLocaleString()}  ·  Ended: ${new Date(sess.endedAt).toLocaleString()}`,
    `Mode: ${sess.mode === "demo" ? "Demo simulation" : "Live camera"}`,
    `Duration: ${fmtDur(sess.totalMs)} (${Math.round(sess.totalMs / 1000)}s)`,
    `Dominant emotion: ${meta.label} (${sess.dominantShare}%)`,
    `Emotion changes: ${sess.changes}  ·  Segments: ${sess.segments.length}`,
    `Avg movement: ${(sess.avgMovement || 0).toFixed(2)} px/frame  ·  Peak movement: ${(sess.peakMovement || 0).toFixed(2)} px/frame`,
  ].forEach((line) => { doc.text(line, 14, y); y += 6; });
  y += 4;
  doc.autoTable({
    startY: y,
    head: [["#", "Started", "Emotion", "Duration", "Share", "Peak confidence", "Avg movement"]],
    body: sess.segments.map((s, i) => [i + 1, fmtTime(s.startedAt), (EMO_META[s.emotion] || {}).label || s.emotion, fmtDur(s.duration), Math.round((s.duration / (sess.totalMs || 1)) * 100) + "%", Math.round((s.peak || 0) * 100) + "%", (s.avgMovement || 0).toFixed(2)]),
  });
  pdfFooterPages(doc, "Face Emotion Report");
  const filename = "face-emotion-report-" + sess.id + ".pdf";
  const blob = doc.output("blob");
  downloadBlobFile(blob, filename);
  showToast("Camera PDF downloaded 📄");
  savePdfBlobToServer("face-session", filename, blob).catch(() => {});
}
function downloadVoicePDF() {
  const list = detections.filter((d) => d.source === "voice").slice().sort((a, b) => a.ts - b.ts);
  if (!list.length) { showToast("No voice emotions captured yet — record with the microphone and tap Save voice emotion."); return; }
  if (!window.jspdf) { showToast("PDF library failed to load — check internet connection."); return; }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const top = topOf(list);
  const meta = EMO_META[top.emotion];
  const pitches = list.map((d) => { const m = String(d.detail || "").match(/pitch (\d+) Hz/); return m ? Number(m[1]) : null; }).filter((v) => v != null);
  const avgPitch = pitches.length ? Math.round(pitches.reduce((a, b) => a + b, 0) / pitches.length) : null;
  const avgConf = Math.round((list.reduce((s, d) => s + (d.confidence || 0), 0) / list.length) * 100);
  doc.setFont("helvetica", "bold"); doc.setFontSize(17);
  doc.text("Voice Emotion Report — Microphone", 14, 18);
  doc.setFont("helvetica", "normal"); doc.setFontSize(11);
  let y = 27;
  [
    `Generated: ${new Date().toLocaleString()}`,
    `Captures: ${list.length}  ·  Period: ${fmtWhen(list[0].ts)} to ${fmtWhen(list[list.length - 1].ts)}`,
    `Dominant emotion: ${meta.label} (${top.count} capture(s))`,
    `Average confidence: ${avgConf}%  ·  Average pitch: ${avgPitch != null ? avgPitch + " Hz" : "—"}`,
    "Method: pretrained wav2vec2 speech-emotion model (Transformers.js/ONNX), heuristic fallback while loading.",
  ].forEach((line) => { doc.text(line, 14, y); y += 6; });
  y += 4;
  doc.autoTable({
    startY: y,
    head: [["Time", "Emotion", "Confidence", "Pitch", "Detail"]],
    body: list.slice(-50).map((d) => {
      const m = String(d.detail || "").match(/pitch (\d+) Hz/);
      return [fmtWhen(d.ts), (EMO_META[d.emotion] || {}).label || d.emotion, Math.round((d.confidence || 0) * 100) + "%", m ? m[1] + " Hz" : "—", String(d.detail || "").slice(0, 60)];
    }),
  });
  pdfFooterPages(doc, "Voice Emotion Report");
  const filename = "voice-emotion-report-" + new Date().toISOString().replace(/[:.]/g, "-") + ".pdf";
  const blob = doc.output("blob");
  downloadBlobFile(blob, filename);
  showToast("Voice PDF downloaded 📄");
  savePdfBlobToServer("voice-session", filename, blob).catch(() => {});
}

function renderNewPages() {
  renderDashCharts();
  renderDashExtras();
  renderLatestResult();
  renderDetectionList("resultsRecent", detections.slice(-8).reverse());
  renderJournal();
  renderMonthCalendar();
  renderInsightsPage();
  renderRecommendations();
  renderAchievements();
  renderNotifications();
  renderReportSummary();
  renderGratitude();
  renderHeatmap();
  renderTriggerAnalysis();
  renderDailyTimeline();
  renderForecastCard();
  renderMonthlyStory();
  renderActivityStats();
  populateTriggerFilter();
  renderEmotionSummary();
  renderEmotionLineChart();
  renderSlotHeatmap();
}
function fillSettings() {
  const nameEl = $("settingsName"), emailEl = $("settingsEmail");
  if (!nameEl || !emailEl) return;
  if (currentUser) {
    nameEl.value = currentUser.name;
    emailEl.value = currentUser.email;
  } else {
    nameEl.value = localStorage.getItem("emoVisionUserName") || "";
    emailEl.value = "";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadJournal();
  loadGratitude();
  loadChat();
  loadNotifPrefs();
  buildCorrectButtons();

  // Theme init (light cream default; dark navy optional)
  const savedTheme = localStorage.getItem(LS_THEME);
  applyTheme(savedTheme === "light" ? "light" : "dark", true);
  $("themeToggleBtn")?.addEventListener("click", toggleTheme);
  $("themeDarkBtn")?.addEventListener("click", () => applyTheme("dark"));
  $("themeLightBtn")?.addEventListener("click", () => applyTheme("light"));

  // Sidebar collapse + mobile drawer
  $("collapseBtn")?.addEventListener("click", () => document.body.classList.toggle("sidebar-collapsed"));
  $("mobileMenuBtn")?.addEventListener("click", () => {
    document.body.classList.toggle("sidebar-open");
    $("sidebarBackdrop")?.classList.toggle("hidden", !document.body.classList.contains("sidebar-open"));
  });
  $("sidebarBackdrop")?.addEventListener("click", () => {
    document.body.classList.remove("sidebar-open");
    $("sidebarBackdrop")?.classList.add("hidden");
  });

  // App topbar: notifications, profile shortcut, and working page search
  $("topNotifBtn")?.addEventListener("click", () => showView("notifications"));
  const closeUserMenu = () => {
    $("topUserMenu")?.classList.add("hidden");
    $("topUserBtn")?.setAttribute("aria-expanded", "false");
  };
  $("topUserBtn")?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (!currentUser && !guestMode) { showAuth("login"); return; }
    const menu = $("topUserMenu");
    if (!menu) return;
    const opening = menu.classList.contains("hidden");
    menu.classList.toggle("hidden", !opening);
    $("topUserBtn")?.setAttribute("aria-expanded", opening ? "true" : "false");
  });
  document.addEventListener("click", (ev) => {
    if (!ev.target.closest(".user-menu-wrap")) closeUserMenu();
  });
  $("topMenuSettings")?.addEventListener("click", () => { closeUserMenu(); showView("settings"); });
  $("topMenuLogin")?.addEventListener("click", () => { closeUserMenu(); showAuth("login"); });
  $("topMenuSignOut")?.addEventListener("click", () => { closeUserMenu(); signOut(); });
  $("settingsSignOutBtn")?.addEventListener("click", () => signOut());
  const searchInput = $("globalSearch"), searchBox = $("searchResults");
  const pageIndex = [
    { view: "dashboard", label: "Dashboard", keys: "home overview stats today" },
    { view: "checkin", label: "Emotion Check-in", keys: "face camera text voice manual mood record analyze" },
    { view: "results", label: "Emotion Results", keys: "latest prediction correct confidence" },
    { view: "journal", label: "Mood Journal", keys: "diary write reflection entries notes" },
    { view: "analytics", label: "Emotion Analytics", keys: "charts trends distribution timeline heatmap triggers" },
    { view: "calendar", label: "Emotion Calendar", keys: "month days history dates" },
    { view: "insights", label: "AI Emotion Insights", keys: "patterns forecast weekly summary ai" },
    { view: "assistant", label: "AI Mood Assistant", keys: "chat chatbot help stressed sad motivation relax" },
    { view: "recommendations", label: "Smart Recommendations", keys: "activities suggestions for you" },
    { view: "wellness", label: "Wellness Center", keys: "gratitude affirmation goals habits calm" },
    { view: "relaxation", label: "Relaxation Studio", keys: "breathing meditation focus sounds rain ocean timer" },
    { view: "achievements", label: "Achievements", keys: "badges streaks milestones gamification" },
    { view: "reports", label: "Reports & Export", keys: "pdf csv download monthly story export" },
    { view: "notifications", label: "Notifications", keys: "reminders alerts preferences" },
    { view: "settings", label: "Profile & Settings", keys: "account theme dark light privacy permissions delete" },
  ];
  const closeSearch = () => searchBox?.classList.add("hidden");
  const runSearch = () => {
    if (!searchInput || !searchBox) return;
    const q = searchInput.value.trim().toLowerCase();
    if (!q) { closeSearch(); return; }
    const hits = pageIndex.filter((p) => (p.label + " " + p.keys).toLowerCase().includes(q)).slice(0, 6);
    searchBox.innerHTML = hits.length
      ? hits.map((h) => `<button type="button" class="search-hit" data-goto="${h.view}">${esc(h.label)}</button>`).join("")
      : '<div class="search-empty">No pages match “' + esc(q) + '”</div>';
    searchBox.classList.remove("hidden");
  };
  searchInput?.addEventListener("input", runSearch);
  searchInput?.addEventListener("focus", runSearch);
  searchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { searchBox?.querySelector("[data-goto]")?.click(); }
    if (e.key === "Escape") { searchInput.value = ""; closeSearch(); searchInput.blur(); }
  });
  searchInput?.addEventListener("blur", () => setTimeout(closeSearch, 180));
  searchBox?.addEventListener("click", (e) => {
    const hit = e.target.closest("[data-goto]");
    if (!hit) return;
    showView(hit.dataset.goto);
    if (searchInput) searchInput.value = "";
    closeSearch();
  });

  // Journal
  resetJournalForm();
  $("journalSaveBtn")?.addEventListener("click", saveJournalEntry);
  $("journalCancelBtn")?.addEventListener("click", resetJournalForm);
  $("journalSearch")?.addEventListener("input", renderJournal);
  $("journalFilter")?.addEventListener("change", renderJournal);
  $("journalList")?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-act]");
    if (!btn) return;
    const id = btn.dataset.id;
    const entry = journalEntries.find((e) => e.id === id);
    if (!entry) return;
    if (btn.dataset.act === "delete") {
      if (!confirm("Delete this journal entry?")) return;
      journalEntries = journalEntries.filter((e) => e.id !== id);
      saveJournal(); queueSync(); renderJournal(); renderMonthCalendar();
      showToast("Journal entry deleted.");
    } else if (btn.dataset.act === "edit") {
      editingJournalId = id;
      $("journalWhen").value = toLocalInput(entry.ts);
      $("journalMood").value = entry.mood;
      $("journalNote").value = entry.note;
      $("journalSaveBtn").textContent = "Update entry";
      $("journalFormTitle").textContent = "Edit journal entry";
      $("journalCancelBtn")?.classList.remove("hidden");
      $("journalNote")?.focus();
    }
  });

  // Monthly calendar
  $("calPrevBtn")?.addEventListener("click", () => { calCursor.setMonth(calCursor.getMonth() - 1); renderMonthCalendar(); });
  $("calNextBtn")?.addEventListener("click", () => { calCursor.setMonth(calCursor.getMonth() + 1); renderMonthCalendar(); });
  $("monthCalendar")?.addEventListener("click", (ev) => {
    const cell = ev.target.closest("[data-key]");
    if (!cell) return;
    selectedCalKey = cell.dataset.key;
    renderMonthCalendar();
  });

  // Assistant
  const chatLog = $("chatLog");
  if (chatLog) {
    chatLog.innerHTML = "";
    if (chatHistory.length) chatHistory.forEach((m) => appendChat(m.role, m.text, false));
    else appendChat("bot", "Hi! I'm your mood assistant. Ask me how your week is going, for a breathing exercise, a journal prompt, or just tell me how you feel.", false);
  }
  $("chatForm")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const input = $("chatInput");
    const text = input ? input.value : "";
    if (!text.trim()) return;
    input.value = "";
    sendChat(text);
  });
  document.querySelectorAll(".chat-chip").forEach((chip) => {
    chip.addEventListener("click", () => sendChat(chip.dataset.prompt || ""));
  });

  // Wellness + relaxation
  renderAffirmation();
  $("newAffirmBtn")?.addEventListener("click", () => {
    let idx = Math.floor(Math.random() * AFFIRMATIONS.length);
    if (idx === currentAffirmIdx) idx = (idx + 1) % AFFIRMATIONS.length;
    renderAffirmation(idx);
  });
  const addGratitude = () => {
    const input = $("gratitudeInput");
    const text = input ? input.value.trim() : "";
    if (!text) { input?.focus(); return; }
    gratitudeEntries.push({ id: "g" + Date.now().toString(36), ts: Date.now(), text });
    saveGratitude();
    queueSync();
    input.value = "";
    renderGratitude();
    renderAchievements();
    showToast("Gratitude note saved 🙏");
  };
  $("gratitudeAddBtn")?.addEventListener("click", addGratitude);
  $("gratitudeInput")?.addEventListener("keydown", (ev) => { if (ev.key === "Enter") addGratitude(); });
  $("gratitudeList")?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-grat-del]");
    if (!btn) return;
    gratitudeEntries = gratitudeEntries.filter((g) => g.id !== btn.dataset.gratDel);
    saveGratitude(); queueSync(); renderGratitude(); renderAchievements();
  });
  $("breath2Btn")?.addEventListener("click", toggleBreathing2);
  $("medStartBtn")?.addEventListener("click", toggleMeditation);
  $("medMinutes")?.addEventListener("change", () => { if (!medTimer) $("medDisplay").textContent = fmtClock(Number($("medMinutes").value || 5) * 60); });
  $("calmModeBtn")?.addEventListener("click", () => {
    if (!breath2Timer) toggleBreathing2();
    $("breath2Circle")?.scrollIntoView({ behavior: "smooth", block: "center" });
    showToast("Calm Mode on 🧘 Follow the breathing circle.");
  });
  $("relaxMusicBtn")?.addEventListener("click", () => window.open("https://open.spotify.com", "_blank"));

  // Reports
  $("exportCsvBtn2")?.addEventListener("click", exportDetectionsCSV);
  $("exportJsonBtnR")?.addEventListener("click", exportAllJSON);
  $("exportJsonBtnS")?.addEventListener("click", exportAllJSON);
  $("pdfBtn")?.addEventListener("click", downloadMonthlyPDF);

  // Notifications
  const bindPref = (id, key) => {
    const el = $(id);
    if (!el) return;
    el.checked = !!notifPrefs[key];
    el.addEventListener("change", () => {
      notifPrefs[key] = el.checked;
      saveNotifPrefs();
      renderNotifications();
      showToast("Notification preferences saved ✓");
    });
  };
  bindPref("notifDaily", "daily");
  bindPref("notifWeekly", "weekly");
  bindPref("notifStreak", "streak");
  $("markReadBtn")?.addEventListener("click", () => {
    try { localStorage.setItem(LS_NOTIF_READ, dayKey(Date.now())); } catch (e) {}
    renderNotifications();
    showToast("All caught up 🎉");
  });

  // Settings
  $("saveProfileBtn")?.addEventListener("click", async () => {
    const name = ($("settingsName")?.value || "").trim();
    const email = (($("settingsEmail")?.value) || "").trim().toLowerCase();
    const msg = $("settingsMsg");
    if (name.length < 2) { if (msg) msg.textContent = "Please enter a name (2+ characters)."; return; }
    if (currentUser && serverToken) {
      const pr = await dbFetch("/api/profile", { method: "PUT", body: JSON.stringify({ name, email }) });
      if (pr.data && pr.data.error) { if (msg) msg.textContent = pr.data.error; return; }
      if (pr.ok && pr.data && pr.data.user) {
        currentUser = pr.data.user;
        try { localStorage.setItem(LS_SESSION, JSON.stringify(currentUser)); } catch (e) {}
      }
    }
    if (currentUser) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { if (msg) msg.textContent = "Please enter a valid email."; return; }
      const users = getUsers();
      const me = users.find((u) => u.email === currentUser.email);
      if (email !== currentUser.email && users.some((u) => u.email === email)) { if (msg) msg.textContent = "That email is already in use."; return; }
      if (me) { me.name = name; me.email = email; saveUsers(users); }
      currentUser = { name, email };
      try { localStorage.setItem(LS_SESSION, JSON.stringify(currentUser)); } catch (e) {}
    }
    try { localStorage.setItem("emoVisionUserName", name); } catch (e) {}
    if ($("checkinName")) $("checkinName").value = name;
    updateCheckinGreet();
    renderAuthState();
    if (msg) msg.textContent = "Profile saved ✓";
    showToast("Profile saved ✓");
  });
  $("deleteAllDataBtn")?.addEventListener("click", () => {
    if (!confirm("Delete all emotion detections? Journal and gratitude entries are kept.")) return;
    detections = [];
    stats = { faceScans: 0, scansDate: dayKey(Date.now()) };
    saveDetections(); saveStats();
    queueSync();
    renderAll();
    showToast("All detections deleted.");
  });
  $("deleteAccountBtn")?.addEventListener("click", async () => {
    if (!confirm("Delete your account and ALL associated data (detections, journal, gratitude)? This cannot be undone.")) return;
    if (serverToken) {
      await dbFetch("/api/account", { method: "DELETE" }).catch(() => {});
      serverToken = "";
      try { localStorage.removeItem("emoVisionServerToken"); } catch (e) {}
    }
    if (currentUser) saveUsers(getUsers().filter((u) => u.email !== currentUser.email));
    detections = []; journalEntries = []; gratitudeEntries = [];
    stats = { faceScans: 0, scansDate: dayKey(Date.now()) };
    saveDetections(); saveStats(); saveJournal(); saveGratitude();
    try {
      localStorage.removeItem("emoVisionUserName");
      localStorage.removeItem(LS_NOTIF_READ);
    } catch (e) {}
    signOut();
    renderAll();
    showToast("Account and data deleted.");
  });

  fillSettings();
  const savedView = localStorage.getItem(LS_VIEW);
  showView(savedView && document.querySelector(`.side-item[data-view-link="${savedView}"]`) ? savedView : "dashboard");
  renderNewPages();
});

/* ================= EMOTIONAI v2 additions ================= */
function journalKey() { return LS_JOURNAL + ":" + storageUserId(); }
function gratitudeKey() { return LS_GRAT + ":" + storageUserId(); }
function chatKey() { return LS_CHAT + ":" + storageUserId(); }

let analyticsFilter = { days: 30, from: null, to: null, emotion: "all", method: "all", trigger: "all" };
function filteredDetections() {
  let list = detections;
  if (analyticsFilter.from && analyticsFilter.to) {
    const f = new Date(analyticsFilter.from + "T00:00:00").getTime();
    const t = new Date(analyticsFilter.to + "T23:59:59").getTime();
    list = list.filter((d) => d.ts >= f && d.ts <= t);
  } else if (analyticsFilter.days > 0) {
    const ago = Date.now() - analyticsFilter.days * 86400000;
    list = list.filter((d) => d.ts >= ago);
  }
  if (analyticsFilter.emotion !== "all") list = list.filter((d) => d.emotion === analyticsFilter.emotion);
  if (analyticsFilter.method !== "all") list = list.filter((d) => d.source === analyticsFilter.method);
  if (analyticsFilter.trigger && analyticsFilter.trigger !== "all") list = list.filter((d) => d.trigger === analyticsFilter.trigger);
  return list;
}
function refreshAnalytics() {
  populateTriggerFilter();
  renderDistChart();
  renderTimeline();
  drawWheel();
  renderLog();
  renderEmotionSummary();
  renderEmotionLineChart();
  renderSlotHeatmap();
  const c = $("filterCount");
  if (c) c.textContent = filteredDetections().length + " record(s) in view";
}

function populateTriggerFilter() {
  const sel = $("analyticsTriggerFilter");
  if (!sel) return;
  const current = analyticsFilter.trigger || "all";
  const triggers = [...new Set(detections.map((d) => d.trigger).filter(Boolean))].sort();
  sel.innerHTML = '<option value="all">All triggers</option>' + triggers.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
  sel.value = triggers.includes(current) ? current : "all";
  analyticsFilter.trigger = sel.value;
}

function renderEmotionSummary() {
  const chips = $("emotionSummaryChips"), text = $("emotionSummaryText");
  if (!chips || !text) return;
  const list = filteredDetections();
  if (!list.length) {
    chips.innerHTML = "";
    text.textContent = "No records match the current filters — widen the range or clear a filter to see your emotion summary.";
    return;
  }
  const sorted = list.slice().sort((a, b) => a.ts - b.ts);
  const top = topOf(list);
  const neg = list.filter((d) => ["sad", "angry", "fear", "disgust"].includes(d.emotion)).length;
  const avgConf = list.reduce((s, d) => s + (d.confidence || 0), 0) / list.length;
  const wdCounts = [0, 0, 0, 0, 0, 0, 0];
  list.forEach((d) => { wdCounts[new Date(d.ts).getDay()] += 1; });
  const dayNames = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
  const peakDay = wdCounts.indexOf(Math.max(...wdCounts));
  const slots = { Morning: 0, Afternoon: 0, Evening: 0, Night: 0 };
  list.forEach((d) => { slots[slotOf(d.ts)] += 1; });
  const peakSlot = Object.entries(slots).sort((a, b) => b[1] - a[1])[0][0];
  const rangeLabel = analyticsFilter.from && analyticsFilter.to
    ? analyticsFilter.from + " to " + analyticsFilter.to
    : analyticsFilter.days > 0 ? "last " + analyticsFilter.days + " days" : "all time";
  const meta = EMO_META[top.emotion];
  chips.innerHTML =
    `<span class="fs-chip">📊 Records <strong>${list.length}</strong></span>` +
    `<span class="fs-chip">🏆 Dominant <strong>${meta.icon} ${meta.label} (${top.count})</strong></span>` +
    `<span class="fs-chip">💚 Positive <strong>${positivePct(list)}%</strong></span>` +
    `<span class="fs-chip">🌧️ Negative <strong>${Math.round((neg / list.length) * 100)}%</strong></span>` +
    `<span class="fs-chip">🎯 Avg confidence <strong>${Math.round(avgConf * 100)}%</strong></span>` +
    `<span class="fs-chip">📅 Most active <strong>${dayNames[peakDay]}</strong></span>` +
    `<span class="fs-chip">🕐 Peak time <strong>${peakSlot}</strong></span>`;
  text.textContent =
    `Between ${fmtWhen(sorted[0].ts)} and ${fmtWhen(sorted[sorted.length - 1].ts)} (${rangeLabel}), you recorded ${list.length} emotion(s). ` +
    `${meta.label} was most frequent (${top.count} record(s), ${Math.round((top.count / list.length) * 100)}%), with a positive share of ${positivePct(list)}%. ` +
    `You are most active on ${dayNames[peakDay]}, mainly in the ${peakSlot.toLowerCase()}. Average detection confidence is ${Math.round(avgConf * 100)}%.`;
}

let emotionLineChartInst = null;
function renderEmotionLineChart() {
  const canvas = $("emotionLineChart");
  if (!canvas || typeof Chart === "undefined") return;
  const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  let start, end;
  if (analyticsFilter.from && analyticsFilter.to) {
    start = new Date(analyticsFilter.from + "T00:00:00");
    end = new Date(analyticsFilter.to + "T23:59:59");
  } else {
    const days = analyticsFilter.days > 0 ? analyticsFilter.days : 30;
    end = new Date();
    start = new Date(end.getTime() - (days - 1) * 86400000);
    start.setHours(0, 0, 0, 0);
  }
  let spanDays = Math.round((end - start) / 86400000) + 1;
  if (spanDays > 92) { start = new Date(end.getTime() - 91 * 86400000); start.setHours(0, 0, 0, 0); spanDays = 92; }
  const labels = [];
  const dayKeys = [];
  for (let i = 0; i < spanDays; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    labels.push(d.toLocaleDateString([], { month: "short", day: "numeric" }));
    dayKeys.push(keyOf(d));
  }
  const byDay = {};
  filteredDetections().forEach((det) => {
    const k = keyOf(new Date(det.ts));
    if (!byDay[k]) byDay[k] = {};
    byDay[k][det.emotion] = (byDay[k][det.emotion] || 0) + 1;
  });
  const wanted = analyticsFilter.emotion && analyticsFilter.emotion !== "all" ? [analyticsFilter.emotion] : EMOTIONS;
  if (emotionLineChartInst) emotionLineChartInst.destroy();
  emotionLineChartInst = new Chart(canvas, {
    type: "line",
    data: {
      labels,
      datasets: wanted.map((e) => ({
        label: EMO_META[e].label,
        data: dayKeys.map((k) => (byDay[k] && byDay[k][e]) || 0),
        borderColor: EMO_META[e].color,
        backgroundColor: EMO_META[e].color,
        borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0.35,
      })),
    },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1, color: cssVar("--muted", "#8ea0bd") }, grid: { color: cssVar("--border", "#22345c") } },
        x: { grid: { display: false }, ticks: { color: cssVar("--muted", "#8ea0bd"), maxTicksLimit: 8 } },
      },
      plugins: { legend: { labels: { color: cssVar("--muted", "#8ea0bd"), boxWidth: 12, usePointStyle: true } } },
    },
  });
}

function renderSlotHeatmap() {
  const box = $("slotHeatmap");
  if (!box) return;
  const slots = ["Morning", "Afternoon", "Evening", "Night"];
  const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const grid = {};
  filteredDetections().forEach((d) => {
    const wd = (new Date(d.ts).getDay() + 6) % 7;
    const k = wd + "|" + slotOf(d.ts);
    if (!grid[k]) grid[k] = [];
    grid[k].push(d);
  });
  let html = '<span></span>' + slots.map((s) => `<span class="slot-head">${s}</span>`).join("");
  dayLabels.forEach((dl, wd) => {
    html += `<span class="slot-label">${dl}</span>`;
    slots.forEach((sl) => {
      const arr = grid[wd + "|" + sl] || [];
      if (!arr.length) {
        html += `<span class="slot-cell" title="${dl} ${sl}: no records">—</span>`;
        return;
      }
      const top = topOf(arr);
      const pct = Math.round((top.count / arr.length) * 100);
      html += `<span class="slot-cell" style="background:${EMO_META[top.emotion].color}${arr.length >= 3 ? "55" : "33"}" title="${dl} ${sl}: ${arr.length} record(s), mostly ${EMO_META[top.emotion].label} (${pct}%)"><span class="slot-emoji">${EMO_META[top.emotion].icon}</span><span>${arr.length}</span></span>`;
    });
  });
  box.innerHTML = html;
}

function renderHeatmap() {
  const box = $("moodHeatmap");
  if (!box) return;
  const keyOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = {};
  detections.forEach((d) => { byDay[keyOf(new Date(d.ts))] = d; });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) - 49);
  let max = 1;
  const cells = [];
  for (let w = 0; w < 8; w++) {
    for (let wd = 0; wd < 7; wd++) {
      const d = new Date(monday); d.setDate(monday.getDate() + w * 7 + wd);
      const det = byDay[keyOf(d)];
      const count = detections.filter((x) => keyOf(new Date(x.ts)) === keyOf(d)).length;
      if (count > max) max = count;
      cells.push({ d, det, count, wd, w });
    }
  }
  let html = "";
  for (let wd = 0; wd < 7; wd++) {
    for (let w = 0; w < 8; w++) {
      const c = cells[w * 7 + wd];
      const alpha = c.count ? 0.18 + 0.62 * (c.count / max) : 0.06;
      const bg = c.det ? EMO_META[c.det.emotion].color : "#7c3aed";
      const hexA = Math.round(alpha * 255).toString(16).padStart(2, "0");
      const title = c.d.toLocaleDateString([], { month: "short", day: "numeric" }) + ": " + c.count + " record(s)" + (c.det ? " · latest " + EMO_META[c.det.emotion].label : "");
      html += `<div class="heatmap-cell" title="${esc(title)}" style="background:${bg}${hexA}">${c.det ? `<span class="hm-emoji">${EMO_META[c.det.emotion].icon}</span>` : ""}</div>`;
    }
  }
  box.innerHTML = html;
}

function renderTriggerAnalysis() {
  const box = $("triggerAnalysis");
  if (!box) return;
  const counts = {};
  detections.forEach((d) => { if (d.trigger) counts[d.trigger] = (counts[d.trigger] || 0) + 1; });
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    box.innerHTML = '<p class="empty-note">No triggers recorded yet — add one when you log a check-in.</p>';
    return;
  }
  const max = entries[0][1];
  box.innerHTML = entries.map(([trig, count]) => {
    const inTrig = detections.filter((d) => d.trigger === trig);
    const top = topOf(inTrig);
    return `<div class="trigger-row"><span>${esc(trig)}</span><div class="trigger-track"><i style="width:${Math.round((count / max) * 100)}%"></i></div><span>${top ? EMO_META[top.emotion].icon + " " + EMO_META[top.emotion].label : ""} · ${count}</span></div>`;
  }).join("") + `<p class="fine-print">Based only on triggers you explicitly recorded (manual check-ins).</p>`;
}

function slotOf(ts) {
  const h = new Date(ts).getHours();
  if (h < 12) return "Morning";
  if (h < 18) return "Afternoon";
  if (h < 22) return "Evening";
  return "Night";
}
function renderDailyTimeline() {
  const ul = $("dailyTimeline");
  if (!ul) return;
  const todayKey = dayKey(Date.now());
  const todays = detections.filter((d) => dayKey(d.ts) === todayKey).sort((a, b) => a.ts - b.ts);
  if (!todays.length) {
    ul.innerHTML = '<li><span class="dl-main">Nothing recorded today yet — your morning/afternoon/evening/night moods will appear here.</span></li>';
    return;
  }
  let html = "", lastSlot = "";
  todays.forEach((d) => {
    const slot = slotOf(d.ts);
    if (slot !== lastSlot) { html += `<li class="timeline-slot">${slot}</li>`; lastSlot = slot; }
    html += `<li class="clickable" data-timeline-id="${d.id}"><span class="dl-ico">${EMO_META[d.emotion].icon}</span><span class="dl-main"><strong>${EMO_META[d.emotion].label} · ${Math.round(d.confidence * 100)}%</strong><small>${esc(d.detail || d.source)}</small></span><span class="dl-time">${fmtTime(d.ts)}</span></li>`;
  });
  ul.innerHTML = html;
}

function renderForecastCard() {
  const textEl = $("forecastText"), evEl = $("forecastEvidence");
  if (!textEl) return;
  const byWeekday = {};
  detections.forEach((d) => {
    const wd = new Date(d.ts).getDay();
    if (!byWeekday[wd]) byWeekday[wd] = [];
    byWeekday[wd].push(d);
  });
  const scored = Object.entries(byWeekday).filter(([, l]) => l.length >= 2)
    .map(([wd, l]) => ({ wd: Number(wd), pct: positivePct(l), n: l.length, top: topOf(l) }))
    .sort((a, b) => b.pct - a.pct);
  const dayNames = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
  if (scored.length && scored[0].n >= 3) {
    textEl.textContent = `Based on your history, ${dayNames[scored[0].wd]} tend to be your most positive day (${scored[0].pct}% positive across ${scored[0].n} record(s), most often ${EMO_META[scored[0].top.emotion].label}). Plan something restorative for your lowest-pattern weekday: ${dayNames[scored[scored.length - 1].wd]}.`;
    if (evEl) evEl.textContent = "Estimate from same-weekday history only — future moods vary and cannot be predicted. Data: " + detections.length + " record(s) total.";
  } else {
    textEl.textContent = "Not enough history per weekday yet (need 2+ records on the same weekday). Keep checking in for a week or two and a pattern-based estimate — with its uncertainty — will appear here.";
    if (evEl) evEl.textContent = detections.length + " record(s) so far · more records needed for a reliable pattern";
  }
}

let activityCounts = {}, activityLastDay = "";
function loadActivities() {
  try {
    const raw = JSON.parse(localStorage.getItem("emoVisionActivitiesV1"));
    if (raw && raw.counts) { activityCounts = raw.counts; activityLastDay = raw.lastDay || ""; }
  } catch (e) {}
}
function saveActivities() {
  try { localStorage.setItem("emoVisionActivitiesV1", JSON.stringify({ counts: activityCounts, lastDay: activityLastDay })); } catch (e) {}
}
function recordActivity(type) {
  activityCounts[type] = (activityCounts[type] || 0) + 1;
  activityLastDay = dayKey(Date.now());
  saveActivities();
  queueSync();
  renderActivityStats();
}
function renderActivityStats() {
  const wg = $("wellnessGoalText");
  if (!wg) return;
  const weekAgo = Date.now() - 7 * 86400000;
  const manualWeek = detections.filter((d) => d.source === "manual" && d.ts >= weekAgo).length;
  const relaxTotal = (activityCounts.breathing || 0) + (activityCounts.meditation || 0) + (activityCounts.calm || 0) + (activityCounts.relaxation || 0) + (activityCounts.focus || 0);
  wg.textContent = manualWeek + " / 5 manual check-ins this week · 🔥 " + computeStreakDays() + "-day streak · 📖 " + journalEntries.length + " journal entr" + (journalEntries.length === 1 ? "y" : "ies") + " · 🙏 " + gratitudeEntries.length + " gratitude note(s) · 🧘 " + relaxTotal + " relaxation session(s) completed.";
}

function renderMonthlyStory() {
  const box = $("monthlyStory");
  if (!box) return;
  const now = new Date();
  const monthStart = new Date(now.getMonth ? now.getFullYear() : now.getFullYear(), now.getMonth(), 1).getTime();
  const month = detections.filter((d) => d.ts >= monthStart);
  if (!month.length) { box.innerHTML = '<p class="empty-note">Your monthly story will appear after your first record this month.</p>'; return; }
  const top = topOf(month);
  const weeks = [];
  for (let w = 3; w >= 0; w--) {
    const s = monthStart + (3 - w) * 7 * 86400000;
    const slice = month.filter((d) => d.ts >= s && d.ts < s + 7 * 86400000);
    weeks.push({ n: slice.length, pct: positivePct(slice) });
  }
  const monthJournal = journalEntries.filter((e) => e.ts >= monthStart).sort((a, b) => b.ts - a.ts).slice(0, 2);
  const counts = emoCounts(month);
  box.innerHTML =
    `<p style="line-height:1.65;margin-bottom:12px">This month you recorded <strong>${month.length}</strong> emotion(s). Your most recorded emotion was <strong>${EMO_META[top.emotion].icon} ${EMO_META[top.emotion].label}</strong> (${top.count}), with a positive share of <strong>${positivePct(month)}%</strong>.</p>` +
    `<ul class="report-summary-list">${weeks.map((wk, i) => `<li><span>Week ${i + 1} highlight</span><strong>${wk.n} record(s) · ${wk.pct}% positive</strong></li>`).join("")}</ul>` +
    (monthJournal.length ? `<p style="margin-top:12px;line-height:1.6"><strong>Journal highlights:</strong><br>` + monthJournal.map((e) => "“" + esc(e.note.slice(0, 120)) + "”").join("<br>") + "</p>" : "") +
    `<p class="fine-print">Distribution: ${EMOTIONS.filter((e) => counts[e] > 0).map((e) => EMO_META[e].label + " " + counts[e]).join(" · ")} · Activities completed: breathing ${activityCounts.breathing || 0}, meditation ${activityCounts.meditation || 0}, calm ${activityCounts.calm || 0}, relaxation ${activityCounts.relaxation || 0}</p>`;
}

/* ---------- Quick Calm Mode ---------- */
let calmTimer = null, calmStep = 0;
const CALM_MESSAGES = [
  "You are safe here. Let’s slow down together.",
  "Nothing to fix right now — just breathe.",
  "This feeling will pass, one breath at a time.",
  "You have handled hard moments before. Be gentle with yourself.",
];
function openCalmMode() {
  const overlay = $("calmOverlay");
  if (!overlay) return;
  overlay.classList.remove("hidden");
  recordActivity("calm");
  closeCalmCycle();
  calmStep = 0;
  const phases = [
    { t: "Breathe in…", c: "expand" },
    { t: "Hold…", c: "" },
    { t: "Breathe out…", c: "contract" },
  ];
  const cycle = () => {
    const p = phases[calmStep % phases.length];
    const msg = CALM_MESSAGES[Math.floor(calmStep / phases.length) % CALM_MESSAGES.length];
    const txt = $("calmText"), circle = $("calmCircle"), msgEl = $("calmMsg");
    if (txt) txt.textContent = p.t;
    if (circle) { circle.classList.remove("expand", "contract"); if (p.c) circle.classList.add(p.c); }
    if (msgEl) msgEl.textContent = msg;
    calmStep += 1;
    calmTimer = setTimeout(cycle, 4000);
  };
  cycle();
  showToast("Calm Mode on 🧘");
}
function closeCalmCycle() {
  if (calmTimer) clearTimeout(calmTimer);
  calmTimer = null;
}
function closeCalmMode() {
  closeCalmCycle();
  $("calmOverlay")?.classList.add("hidden");
}

/* ---------- Relaxation soundscape (original synthesized audio) ---------- */
let soundCtx = null, soundNodes = [], soundChirpTimer = null, soundStartedAt = 0, soundTick = null, currentSound = null;
function stopSound(record) {
  if (soundChirpTimer) clearTimeout(soundChirpTimer);
  soundChirpTimer = null;
  if (soundTick) clearInterval(soundTick);
  soundTick = null;
  soundNodes.forEach((n) => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) {} });
  soundNodes = [];
  if (soundCtx) { soundCtx.close().catch(() => {}); soundCtx = null; }
  document.querySelectorAll(".sound-btn").forEach((b) => b.classList.remove("playing"));
  const elapsed = soundStartedAt ? Math.round((Date.now() - soundStartedAt) / 1000) : 0;
  if (record && elapsed >= 10) recordActivity("relaxation");
  currentSound = null;
  soundStartedAt = 0;
  const disp = $("relaxSessionTime");
  if (disp) disp.textContent = elapsed ? fmtClock(elapsed) : "00:00";
}
function startSound(type) {
  if (currentSound === type) { stopSound(true); return; }
  stopSound(false);
  try {
    soundCtx = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = soundCtx;
    const len = 2 * ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type === "rain" ? "lowpass" : "bandpass";
    filter.frequency.value = type === "rain" ? 900 : type === "ocean" ? 420 : 1400;
    const gain = ctx.createGain();
    gain.gain.value = type === "nature" ? 0.035 : 0.07;
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    src.start();
    soundNodes = [src, filter, gain];
    if (type === "ocean") {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.12;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.03;
      lfo.connect(lfoGain); lfoGain.connect(gain.gain);
      lfo.start();
      soundNodes.push(lfo);
    }
    if (type === "nature") {
      const chirp = () => {
        if (currentSound !== "nature") return;
        try {
          const osc = ctx.createOscillator(), g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(1800 + Math.random() * 900, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(2200 + Math.random() * 800, ctx.currentTime + 0.12);
          g.gain.setValueAtTime(0.028, ctx.currentTime);
          g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
          osc.connect(g); g.connect(ctx.destination);
          osc.start(); osc.stop(ctx.currentTime + 0.25);
        } catch (e) {}
        soundChirpTimer = setTimeout(chirp, 1500 + Math.random() * 3000);
      };
      soundChirpTimer = setTimeout(chirp, 900);
    }
    currentSound = type;
    soundStartedAt = Date.now();
    document.querySelectorAll(`.sound-btn[data-sound="${type}"]`).forEach((b) => b.classList.add("playing"));
    soundTick = setInterval(() => {
      const disp = $("relaxSessionTime");
      if (disp) disp.textContent = fmtClock(Math.round((Date.now() - soundStartedAt) / 1000));
    }, 500);
    showToast("Playing " + type + " sounds 🎧");
  } catch (e) {
    showToast("Audio playback is not available in this browser.");
  }
}

/* ---------- Focus timer ---------- */
let focusTimer = null, focusEndAt = 0;
function stopFocus(finished) {
  if (focusTimer) clearInterval(focusTimer);
  focusTimer = null;
  const btn = $("focusStartBtn");
  if (btn) btn.textContent = "▶ Start";
  const disp = $("focusDisplay");
  if (disp) disp.textContent = fmtClock(Number($("focusMinutes")?.value || 25) * 60);
  if (finished) { recordActivity("focus"); showToast("Focus session complete 🎯"); }
}
function toggleFocus() {
  if (focusTimer) { stopFocus(false); showToast("Focus timer stopped."); return; }
  const mins = Number($("focusMinutes")?.value || 25);
  focusEndAt = Date.now() + mins * 60000;
  const btn = $("focusStartBtn");
  if (btn) btn.textContent = "⏸ Stop";
  const disp = $("focusDisplay");
  const tick = () => {
    const left = Math.max(0, Math.ceil((focusEndAt - Date.now()) / 1000));
    if (disp) disp.textContent = fmtClock(left);
    if (left <= 0) stopFocus(true);
  };
  tick();
  focusTimer = setInterval(tick, 250);
}

/* ---------- Permissions helpers ---------- */
async function refreshPermissions() {
  const setStatus = async (id, queryName, label) => {
    const el = $(id);
    if (!el) return;
    try {
      const st = await navigator.permissions.query({ name: queryName });
      el.textContent = st.state === "granted" ? "Granted ✓" : st.state === "denied" ? "Blocked" : "Not requested yet";
    } catch (e) { el.textContent = "Unknown"; }
  };
  if (navigator.permissions) {
    setStatus("camPermStatus", "camera", "Camera");
    setStatus("micPermStatus", "microphone", "Microphone");
  }
}
async function requestPermission(kind) {
  try {
    const stream = await navigator.mediaDevices.getUserMedia(kind === "video" ? { video: true } : { audio: true });
    stream.getTracks().forEach((t) => t.stop());
    showToast((kind === "video" ? "Camera" : "Microphone") + " permission granted ✓");
  } catch (e) {
    showToast("Permission denied — allow it in your browser address bar, then try again.");
  }
  refreshPermissions();
}

document.addEventListener("DOMContentLoaded", () => {
  loadActivities();

  // Analytics filters
  document.querySelectorAll(".range-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".range-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      const r = pill.dataset.range;
      $("customRange")?.classList.toggle("hidden", r !== "custom");
      if (r === "custom") {
        analyticsFilter.from = $("rangeFrom")?.value || null;
        analyticsFilter.to = $("rangeTo")?.value || null;
        analyticsFilter.days = 0;
      } else {
        analyticsFilter.days = Number(r);
        analyticsFilter.from = null; analyticsFilter.to = null;
      }
      refreshAnalytics();
    });
  });
  $("rangeFrom")?.addEventListener("change", () => { analyticsFilter.from = $("rangeFrom").value || null; refreshAnalytics(); });
  $("rangeTo")?.addEventListener("change", () => { analyticsFilter.to = $("rangeTo").value || null; refreshAnalytics(); });
  $("analyticsEmotionFilter")?.addEventListener("change", (e) => { analyticsFilter.emotion = e.target.value; refreshAnalytics(); });
  $("analyticsMethodFilter")?.addEventListener("change", (e) => { analyticsFilter.method = e.target.value; refreshAnalytics(); });
  $("analyticsTriggerFilter")?.addEventListener("change", (e) => { analyticsFilter.trigger = e.target.value; refreshAnalytics(); });

  // Daily timeline click -> results spotlight
  $("dailyTimeline")?.addEventListener("click", (ev) => {
    const item = ev.target.closest("[data-timeline-id]");
    if (!item) return;
    const det = detections.find((d) => d.id === item.dataset.timelineId);
    if (det) { renderLatestResult(det); showView("results"); }
  });

  // Log row delete (individual records)
  $("logBody")?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-del-det]");
    if (!btn) return;
    if (!confirm("Delete this record?")) return;
    detections = detections.filter((d) => d.id !== btn.dataset.delDet);
    saveDetections();
    queueSync();
    renderAll();
    showToast("Record deleted.");
  });

  // Calm mode
  $("calmExitBtn")?.addEventListener("click", closeCalmMode);

  // Relaxation sounds + focus
  document.querySelectorAll(".sound-btn").forEach((b) => b.addEventListener("click", () => startSound(b.dataset.sound)));
  $("soundStopBtn")?.addEventListener("click", () => stopSound(true));
  $("focusStartBtn")?.addEventListener("click", toggleFocus);
  $("focusMinutes")?.addEventListener("change", () => { if (!focusTimer) $("focusDisplay").textContent = fmtClock(Number($("focusMinutes").value || 25) * 60); });

  // Reflection prompt
  const nextReflection = () => {
    const el = $("reflectionPrompt");
    if (el) el.textContent = "“" + JOURNAL_PROMPTS[Math.floor(Math.random() * JOURNAL_PROMPTS.length)] + "”";
  };
  nextReflection();
  $("newReflectionBtn")?.addEventListener("click", nextReflection);

  // Reports range export + monthly story PDF
  $("exportCsvRangeBtn")?.addEventListener("click", () => {
    const f = $("reportFrom")?.value, t = $("reportTo")?.value;
    const from = f ? new Date(f + "T00:00:00").getTime() : 0;
    const to = t ? new Date(t + "T23:59:59").getTime() : Date.now();
    const list = detections.filter((d) => d.ts >= from && d.ts <= to);
    if (!list.length) { showToast("No records in that range."); return; }
    const escCsv = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [["Time", "Source", "Emotion", "Confidence", "Detail"]];
    list.forEach((d) => rows.push([new Date(d.ts).toLocaleString(), d.source, EMO_META[d.emotion].label, Math.round(d.confidence * 100) + "%", d.detail || ""]));
    const blob = new Blob([rows.map((r) => r.map(escCsv).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "emotions-range.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    showToast("Range CSV exported ⬇");
  });
  $("storyPdfBtn")?.addEventListener("click", downloadMonthlyPDF);
  $("facePdfDownloadBtn")?.addEventListener("click", () => downloadFaceSessionPDF(selectedFaceSession()));
  $("voicePdfBtn")?.addEventListener("click", downloadVoicePDF);
  $("refreshReportsBtn")?.addEventListener("click", () => renderServerReports());
  $("serverReportsList")?.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("[data-report-dl]");
    if (!btn || !serverToken) return;
    try {
      const res = await fetch("/api/reports/" + btn.dataset.reportDl + "/download", { headers: { Authorization: "Bearer " + serverToken } });
      if (!res.ok) throw new Error("download failed");
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "report-" + btn.dataset.reportDl + ".md";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { showToast("Report download failed (server offline?)."); }
  });

  // Extra notification prefs
  const bindPref2 = (id, key) => {
    const el = $(id);
    if (!el) return;
    el.checked = !!notifPrefs[key];
    el.addEventListener("change", () => {
      notifPrefs[key] = el.checked;
      saveNotifPrefs();
      renderNotifications();
      showToast("Notification preferences saved ✓");
    });
  };
  bindPref2("notifJournal", "journal");
  bindPref2("notifWellbeing", "wellbeing");

  // Permissions (settings)
  $("camPermBtn")?.addEventListener("click", () => requestPermission("video"));
  $("micPermBtn")?.addEventListener("click", () => requestPermission("audio"));
  refreshPermissions();

  refreshAnalytics();
  renderActivityStats();
});

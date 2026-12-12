const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { config, root } = require("./lib/config");
const { ensureDirs, withDb, id, publicMaterial, cleanupExpired } = require("./lib/store");
const auth = require("./lib/auth");
const ai = require("./ai");
const jobs = require("./lib/jobs");
const video = require("./lib/video");

ensureDirs();
cleanupExpired();

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".zip": "application/zip"
};

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > (limit || 2_000_000)) {
        reject(new Error("Слишком большой запрос."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function guestId(req, res) {
  const cookies = auth.parseCookies(req);
  if (cookies.nedelya_guest) return cookies.nedelya_guest;
  const value = crypto.randomBytes(12).toString("hex");
  const current = res.getHeader("Set-Cookie");
  const cookie = `nedelya_guest=${value}; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 60 * 60}`;
  if (!current) res.setHeader("Set-Cookie", cookie);
  else res.setHeader("Set-Cookie", [].concat(current, cookie));
  return value;
}

function owner(req, res) {
  const session = auth.currentUser(req);
  return {
    user: session?.user || null,
    guestId: guestId(req, res)
  };
}

async function createWeekPayment(req, res, mode) {
  if (!config.paymentsEnabled) {
    sendJson(res, 400, {
      message: mode === "renew"
        ? "Автопродление выключено. Сначала включите PAYMENTS_ENABLED и ENABLE_RENEWALS после настройки ЮKassa."
        : "Оплата выключена. Заполните ЮKassa и поставьте PAYMENTS_ENABLED=true."
    });
    return;
  }
  if (mode === "renew" && !config.renewalsEnabled) {
    sendJson(res, 400, { message: "Еженедельное продление выключено по умолчанию (ENABLE_RENEWALS=false)." });
    return;
  }
  const shopId = String(config.yookassa.shopId || "").trim();
  const secretKey = String(config.yookassa.secretKey || "").trim();
  const sum = String(config.yookassa.sum || "500.00").replace(",", ".");
  if (!shopId || !secretKey) {
    sendJson(res, 400, { message: "В настройках ЮKassa нужны shopId и secretKey." });
    return;
  }
  const session = auth.currentUser(req);
  const paymentId = id("pay");
  const response = await fetch("https://api.yookassa.ru/v3/payments", {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(shopId + ":" + secretKey).toString("base64"),
      "Idempotence-Key": paymentId,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount: { value: Number(sum).toFixed(2), currency: "RUB" },
      confirmation: {
        type: "redirect",
        return_url: config.publicBaseUrl + "/tarif.html?paid=1"
      },
      capture: true,
      description: config.yookassa.title + (mode === "renew" ? " (продление)" : ""),
      metadata: {
        paymentId,
        mode,
        userId: session?.user?.id || ""
      }
    })
  });
  const data = await response.json();
  const url = data.confirmation && data.confirmation.confirmation_url;
  if (!response.ok || !url) {
    sendJson(res, 502, { message: "ЮKassa не создала платёж. Проверьте магазин и ключ." });
    return;
  }
  withDb((db) => {
    db.payments.push({
      id: paymentId,
      providerId: data.id,
      userId: session?.user?.id || null,
      mode,
      status: "pending",
      amount: Number(sum).toFixed(2),
      createdAt: new Date().toISOString()
    });
  });
  sendJson(res, 200, { url });
}

const supportChatHits = new Map();

function allowSupportChat(key) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const limit = 30;
  const row = supportChatHits.get(key) || { count: 0, start: now };
  if (now - row.start > windowMs) {
    row.count = 0;
    row.start = now;
  }
  row.count += 1;
  supportChatHits.set(key, row);
  return row.count <= limit;
}

async function handleApi(req, res, urlPath) {
  const me = owner(req, res);

  if (req.method === "POST" && urlPath === "/api/support/chat") {
    if (!allowSupportChat(me.user?.id || me.guestId || req.socket.remoteAddress || "anon")) {
      return sendJson(res, 429, { message: "Слишком много сообщений. Подождите немного или напишите Элине напрямую." });
    }
    let body;
    try {
      body = JSON.parse((await readBody(req, 100_000)).toString("utf8") || "{}");
    } catch (error) {
      return sendJson(res, 400, { message: "Не удалось прочитать сообщение." });
    }
    try {
      const result = await ai.supportChat({
        message: body.message,
        history: body.history || []
      });
      return sendJson(res, 200, result);
    } catch (error) {
      console.error("[support-chat]", error);
      return sendJson(res, 400, { message: error.message || "Не удалось получить ответ." });
    }
  }

  if (req.method === "POST" && urlPath === "/api/auth/request-code") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    const result = await auth.requestCode(body.email);
    return sendJson(res, result.ok ? 200 : 400, result);
  }

  if (req.method === "POST" && urlPath === "/api/auth/verify") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    const result = auth.verifyCode(body.email, body.code);
    if (!result.ok) return sendJson(res, 400, result);
    auth.setSessionCookie(res, result.token);
    return sendJson(res, 200, { ok: true, user: result.user });
  }

  if (req.method === "POST" && urlPath === "/api/auth/logout") {
    const token = auth.parseCookies(req).nedelya_session;
    auth.logout(token);
    auth.clearSessionCookie(res);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && urlPath === "/api/me") {
    const session = auth.currentUser(req);
    const listed = jobs.listJobs(me);
    const user = session?.user || null;
    return sendJson(res, 200, {
      user: user
        ? {
            id: user.id,
            email: user.email,
            name: user.name || "",
            createdAt: user.createdAt || null,
            renew: !!user.renew
          }
        : null,
      quota: user
        ? {
            freeUsed: user.freeUsed || 0,
            freeLimit: config.limits.freeMaterials,
            weekRemaining: user.weekRemaining || 0,
            pack: user.pack || "none"
          }
        : { freeUsed: 0, freeLimit: 3, weekRemaining: 0, pack: "none" },
      materials: listed.materials
    });
  }

  if (req.method === "POST" && urlPath === "/api/me") {
    const session = auth.currentUser(req);
    if (!session?.user) return sendJson(res, 401, { message: "Войдите в аккаунт." });
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    const name = String(body.name || "").trim().slice(0, 80);
    const updated = withDb((db) => {
      const user = db.users.find((item) => item.id === session.user.id);
      if (!user) return null;
      user.name = name;
      return {
        id: user.id,
        email: user.email,
        name: user.name || "",
        createdAt: user.createdAt || null,
        renew: !!user.renew
      };
    });
    if (!updated) return sendJson(res, 404, { message: "Пользователь не найден." });
    return sendJson(res, 200, { ok: true, user: updated });
  }

  if (req.method === "POST" && urlPath === "/api/strategy") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    try {
      const strategy = await ai.generateStrategy(body);
      return sendJson(res, 200, { strategy });
    } catch (error) {
      return sendJson(res, 400, { message: error.message });
    }
  }

  if (req.method === "POST" && urlPath === "/api/plan") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    try {
      const result = await ai.generateContentPlan({
        brief: body.brief,
        strategy: body.strategy,
        limit: body.free === false ? 7 : 3
      });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendJson(res, 400, { message: error.message });
    }
  }

  if (req.method === "POST" && urlPath === "/api/materials/generate") {
    const body = JSON.parse((await readBody(req, 40_000_000)).toString("utf8") || "{}");
    try {
      const created = jobs.enqueueMaterials({
        userId: me.user?.id || null,
        guestId: me.guestId,
        brief: body.brief,
        strategy: body.strategy,
        plan: body.plan,
        files: body.files
      });
      jobs.processQueue();
      return sendJson(res, 200, created);
    } catch (error) {
      return sendJson(res, 400, { message: error.message });
    }
  }

  if (req.method === "GET" && urlPath === "/api/jobs") {
    return sendJson(res, 200, jobs.listJobs(me));
  }

  if (req.method === "GET" && urlPath === "/api/videos/formats") {
    return sendJson(res, 200, {
      formats: video.listPublicFormats(),
      videoProviderReady: video.isVideoProviderReady(),
      maxSeconds: config.video.maxSeconds
    });
  }

  if (req.method === "POST" && urlPath === "/api/videos/estimate") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    return sendJson(res, 200, video.estimateCostUsd(body.format, body.durationSec));
  }

  if (req.method === "GET" && urlPath === "/api/videos") {
    return sendJson(res, 200, { jobs: video.listVideoJobs(me) });
  }

  if (req.method === "POST" && urlPath === "/api/videos/clips") {
    try {
      const rawName = req.headers["x-filename"] || "";
      let filename = "clip.mp4";
      try {
        filename = decodeURIComponent(String(rawName)) || filename;
      } catch (error) {
        filename = String(rawName || filename);
      }
      const saved = await video.saveUploadStream(req, {
        filename,
        mimeType: req.headers["content-type"] || "",
        limitBytes: video.MAX_CLIP_BYTES
      });
      return sendJson(res, 200, {
        clipId: saved.clipId,
        name: saved.name,
        size: saved.size
      });
    } catch (error) {
      console.error("[video-upload]", error);
      return sendJson(res, 400, { message: error.message || "Не удалось загрузить видеокусок." });
    }
  }

  if (req.method === "POST" && urlPath === "/api/videos") {
    let body;
    try {
      body = JSON.parse((await readBody(req, 20_000_000)).toString("utf8") || "{}");
    } catch (error) {
      return sendJson(res, 400, {
        message: "Не удалось принять видео. Попробуйте MP4/MOV и отправьте снова."
      });
    }
    try {
      const created = video.enqueueVideoJob({
        userId: me.user?.id || null,
        guestId: me.guestId,
        materialId: body.materialId || null,
        format: body.format,
        topic: body.topic || "",
        idea: body.idea || "",
        editNotes: body.editNotes || "",
        palette: body.palette || { mode: "auto" },
        thesis: body.thesis || "",
        cta: body.cta || "",
        brief: body.brief || null,
        durationSec: body.durationSec,
        clips: body.clips || [],
        images: body.images || []
      });
      return sendJson(res, 200, { job: created });
    } catch (error) {
      console.error("[video]", error);
      return sendJson(res, 400, { message: error.message || "Не удалось создать видеозадачу." });
    }
  }

  const videoMatch = urlPath.match(/^\/api\/videos\/([^/]+)(?:\/(cancel|subtitles|rebuild))?$/);
  if (videoMatch) {
    const videoId = decodeURIComponent(videoMatch[1]);
    const action = videoMatch[2] || "";
    if (req.method === "GET" && !action) {
      const job = video.getVideoJob(videoId, me);
      if (!job) return sendJson(res, 404, { message: "Задача не найдена." });
      return sendJson(res, 200, { job });
    }
    if (req.method === "POST" && action === "cancel") {
      try {
        return sendJson(res, 200, { job: video.cancelVideoJob(videoId, me) });
      } catch (error) {
        return sendJson(res, 400, { message: error.message });
      }
    }
    if (req.method === "POST" && action === "subtitles") {
      const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
      try {
        return sendJson(res, 200, { job: video.updateSubtitles(videoId, me, body.segments || []) });
      } catch (error) {
        return sendJson(res, 400, { message: error.message });
      }
    }
    if (req.method === "POST" && action === "rebuild") {
      try {
        const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
        const job = await video.rebuildTalkingHead(videoId, me, {
          editNotes: body.editNotes,
          palette: body.palette,
          retranscribe: body.retranscribe === true
        });
        return sendJson(res, 200, { job });
      } catch (error) {
        return sendJson(res, 400, { message: error.message });
      }
    }
  }

  if (req.method === "POST" && urlPath === "/api/materials/image") {
    const body = JSON.parse((await readBody(req, 12_000_000)).toString("utf8") || "{}");
    const mode = body.mode || (body.imageBase64 ? "upload" : "regenerate");
    try {
      if (mode === "regenerate-slide") {
        const material = await jobs.applySlideImage({
          materialId: body.materialId,
          owner: me,
          slideIndex: Number(body.slideIndex ?? 0),
          slideText: body.slideText || "",
          note: body.note || "",
          imageBase64: body.imageBase64 || "",
          mimeType: body.mimeType || "image/png"
        });
        return sendJson(res, 200, { material });
      }
      const material = await jobs.applyMaterialImage({
        materialId: body.materialId,
        owner: me,
        imageBase64: body.imageBase64 || "",
        mimeType: body.mimeType || "image/png",
        note: body.note || "",
        mode
      });
      return sendJson(res, 200, { material });
    } catch (error) {
      return sendJson(res, 400, { message: error.message });
    }
  }

  if (req.method === "POST" && urlPath === "/api/transcribe") {
    const body = JSON.parse((await readBody(req, 30_000_000)).toString("utf8") || "{}");
    const audioBase64 = String(body.audioBase64 || "").trim();
    if (!audioBase64) return sendJson(res, 400, { message: "Аудиозапись не дошла до сервера." });
    const mimeType = String(body.mimeType || "audio/webm");
    const ext = mimeType.includes("mp4") ? "mp4" : mimeType.includes("mpeg") ? "mp3" : "webm";
    const tmp = path.join(config.dataPath, "tmp", "voice_" + Date.now() + "." + ext);
    fs.writeFileSync(tmp, Buffer.from(audioBase64, "base64"));
    try {
      const result = await ai.transcribeAudio({ filePath: tmp, mimeType });
      return sendJson(res, 200, result);
    } catch (error) {
      return sendJson(res, 400, { message: error.message });
    } finally {
      try { fs.unlinkSync(tmp); } catch (error) { /* ignore */ }
    }
  }

  if (req.method === "POST" && urlPath === "/api/reviews") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    withDb((db) => {
      db.reviews.push({
        id: id("rev"),
        userId: me.user?.id || null,
        guestId: me.guestId,
        score: body.score || "",
        comment: String(body.comment || "").slice(0, 1000),
        createdAt: new Date().toISOString()
      });
    });
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "POST" && urlPath === "/api/payments/week") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    return createWeekPayment(req, res, body.mode === "renew" ? "renew" : "once");
  }

  if (req.method === "POST" && urlPath === "/api/sbp") {
    return createWeekPayment(req, res, "once");
  }

  if (req.method === "POST" && urlPath === "/api/payments/webhook") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    const object = body.object || {};
    if (object.status === "succeeded") {
      withDb((db) => {
        const payment = db.payments.find((item) => item.providerId === object.id || item.id === object.metadata?.paymentId);
        if (!payment || payment.status === "succeeded") return;
        payment.status = "succeeded";
        if (payment.userId) {
          const user = db.users.find((item) => item.id === payment.userId);
          if (user) {
            user.weekRemaining = (user.weekRemaining || 0) + config.limits.weekMaterials;
            user.pack = "week";
            if (payment.mode === "renew") user.renew = true;
          }
        }
      });
    }
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && urlPath === "/api/export/zip") {
    const listed = jobs.listJobs(me);
    const lines = ["Комплект материалов «Неделя»", ""];
    listed.materials.forEach((material, index) => {
      lines.push(`${index + 1}. ${material.topic || material.format}`);
      lines.push(material.caption || material.text || "");
      lines.push(`Файл: ${material.videoUrl || material.imageUrl || "нет"}`);
      lines.push("");
    });
    res.writeHead(200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"nedelya-komplekt.txt\""
    });
    res.end(lines.join("\n"));
    return;
  }

  sendJson(res, 404, { message: "Маршрут не найден." });
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    if (
      urlPath === "/ai.local.json" ||
      urlPath === "/yookassa.local.json" ||
      urlPath.startsWith("/data/") ||
      urlPath.startsWith("/docs/") ||
      urlPath.startsWith("/scripts/") ||
      urlPath.startsWith("/ai/") ||
      urlPath.startsWith("/lib/") ||
      urlPath.startsWith("/config/") ||
      urlPath === "/.env" ||
      urlPath === "/package.json" ||
      urlPath === "/package-lock.json"
    ) {
      res.writeHead(404);
      return res.end("not found");
    }
    if (urlPath.startsWith("/api/")) {
      return await handleApi(req, res, urlPath);
    }
    if (urlPath.startsWith("/media/")) {
      const rel = decodeURIComponent(urlPath.slice("/media/".length)).replace(/^\/+/, "");
      if (!rel || rel.includes("..")) {
        res.writeHead(404);
        return res.end("not found");
      }
      const file = path.resolve(config.storagePath, rel);
      if (!file.startsWith(path.resolve(config.storagePath)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        return res.end("not found");
      }
      res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
      return fs.createReadStream(file).pipe(res);
    }
    const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
    const file = path.join(root, rel);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end("not found");
    }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  } catch (error) {
    sendJson(res, 500, { message: error.message || "Ошибка сервера." });
  }
});

server.requestTimeout = 30 * 60 * 1000;
server.headersTimeout = 31 * 60 * 1000;
server.timeout = 30 * 60 * 1000;

server.listen(config.port, "127.0.0.1", () => {
  console.log(`Неделя: ${config.publicBaseUrl}`);
});

module.exports = server;

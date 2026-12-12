const fs = require("fs");
const path = require("path");
const { config } = require("../config");
const { id } = require("../store");

const MAX_CLIP_BYTES = 500 * 1024 * 1024;

function videoRoot(jobId) {
  const dir = path.join(config.storagePath, "videos", jobId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function uploadsRoot() {
  const dir = path.join(config.storagePath, "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function publicUrl(absPath) {
  const rel = path.relative(config.storagePath, absPath).replace(/\\/g, "/");
  return `/media/${rel}`;
}

function saveBuffer(jobId, buffer, filename) {
  const dir = videoRoot(jobId);
  const safe = String(filename || id("file")).replace(/[^\w.\-]+/g, "_");
  const abs = path.join(dir, safe);
  fs.writeFileSync(abs, buffer);
  return { path: abs, url: publicUrl(abs) };
}

function saveBase64(jobId, base64, filename) {
  return saveBuffer(jobId, Buffer.from(base64, "base64"), filename);
}

function extensionFromMime(mime) {
  const type = String(mime || "").toLowerCase();
  if (type.includes("png")) return "png";
  if (type.includes("jpeg") || type.includes("jpg")) return "jpg";
  if (type.includes("webp")) return "webp";
  if (type.includes("webm")) return "webm";
  if (type.includes("quicktime") || type.includes("mov")) return "mov";
  if (type.includes("3gpp")) return "3gp";
  if (type.includes("mp4") || type.includes("m4v")) return "mp4";
  return "bin";
}

function extensionFromName(name) {
  const ext = path.extname(String(name || "")).toLowerCase();
  if ([".mp4", ".mov", ".webm", ".m4v", ".3gp"].includes(ext)) return ext.slice(1);
  return "";
}

function saveDataUrl(jobId, dataUrl, filename) {
  // data:video/mp4;codecs=avc1...;base64,XXXX  — codecs ломали старый regex
  const match = String(dataUrl || "").match(/^data:([^,]*?);base64,(.+)$/s);
  if (!match) throw new Error("Некорректный data URL файла. Попробуйте MP4 или MOV.");
  const mime = match[1].split(";")[0].trim();
  const ext = extensionFromMime(mime);
  return saveBase64(jobId, match[2], filename || `${id("asset")}.${ext}`);
}

function copyIntoJob(jobId, sourcePath, filename) {
  const dir = videoRoot(jobId);
  const safe = String(filename || path.basename(sourcePath)).replace(/[^\w.\-]+/g, "_");
  const abs = path.join(dir, safe);
  fs.copyFileSync(sourcePath, abs);
  return { path: abs, url: publicUrl(abs) };
}

function saveUploadStream(req, { filename, mimeType, limitBytes = MAX_CLIP_BYTES } = {}) {
  return new Promise((resolve, reject) => {
    const clipId = id("clip");
    const ext = extensionFromName(filename) || extensionFromMime(mimeType) || "mp4";
    const abs = path.join(uploadsRoot(), `${clipId}.${ext}`);
    const ws = fs.createWriteStream(abs);
    let size = 0;
    let settled = false;

    const fail = (error) => {
      if (settled) return;
      settled = true;
      try { req.destroy(); } catch (e) { /* ignore */ }
      try { ws.destroy(); } catch (e) { /* ignore */ }
      fs.unlink(abs, () => {});
      reject(error instanceof Error ? error : new Error(String(error)));
    };

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        fail(new Error("Файл слишком большой для загрузки."));
      }
    });
    req.on("error", fail);
    ws.on("error", fail);
    ws.on("finish", () => {
      if (settled) return;
      settled = true;
      if (!size) {
        fs.unlink(abs, () => {});
        reject(new Error("Пустой файл."));
        return;
      }
      resolve({
        clipId,
        path: abs,
        name: filename || `clip.${ext}`,
        size,
        mimeType: mimeType || ""
      });
    });
    req.pipe(ws);
  });
}

function takeUpload(clipId) {
  const safe = String(clipId || "").replace(/[^\w\-]+/g, "");
  if (!safe) return null;
  const dir = uploadsRoot();
  const found = fs.readdirSync(dir).find((name) => name.startsWith(safe + "."));
  if (!found) return null;
  const abs = path.join(dir, found);
  if (!fs.existsSync(abs)) return null;
  return { clipId: safe, path: abs, name: found };
}

function consumeUploadIntoJob(jobId, clipId, filename) {
  const staged = takeUpload(clipId);
  if (!staged) throw new Error("Загруженный кусок не найден. Выберите файлы ещё раз.");
  const saved = copyIntoJob(jobId, staged.path, filename || staged.name);
  try { fs.unlinkSync(staged.path); } catch (error) { /* ignore */ }
  return saved;
}

module.exports = {
  videoRoot,
  publicUrl,
  saveBuffer,
  saveBase64,
  saveDataUrl,
  copyIntoJob,
  saveUploadStream,
  takeUpload,
  consumeUploadIntoJob,
  MAX_CLIP_BYTES
};

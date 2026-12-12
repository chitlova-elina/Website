const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { config } = require("./config");

function ensureDirs() {
  [config.dataPath, config.storagePath, path.join(config.dataPath, "tmp")].forEach((dir) => {
    fs.mkdirSync(dir, { recursive: true });
  });
}

ensureDirs();

const dbPath = path.join(config.dataPath, "store.json");

function blankDb() {
  return {
    users: [],
    sessions: [],
    challenges: [],
    projects: [],
    jobs: [],
    materials: [],
    videoJobs: [],
    payments: [],
    reviews: [],
    usage: []
  };
}

function readDb() {
  try {
    return { ...blankDb(), ...JSON.parse(fs.readFileSync(dbPath, "utf8")) };
  } catch (error) {
    return blankDb();
  }
}

function writeDb(db) {
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), "utf8");
}

function id(prefix) {
  return prefix + "_" + crypto.randomBytes(8).toString("hex");
}

function withDb(mutator) {
  const db = readDb();
  const result = mutator(db);
  writeDb(db);
  return result;
}

function findUserByEmail(email) {
  const db = readDb();
  return db.users.find((user) => user.email === String(email || "").trim().toLowerCase()) || null;
}

function getSession(token) {
  if (!token) return null;
  const db = readDb();
  const session = db.sessions.find((item) => item.token === token && new Date(item.expiresAt) > new Date());
  if (!session) return null;
  const user = db.users.find((item) => item.id === session.userId);
  return user ? { session, user } : null;
}

function normalizeMaterialShape(material) {
  if (!material) return null;
  const format = material.format || "post";
  const slides = format === "carousel"
    ? (Array.isArray(material.slides) ? material.slides : [])
    : [];
  return { ...material, format, slides };
}

function publicMaterial(material) {
  if (!material) return null;
  const normalized = normalizeMaterialShape(material);
  const expired = normalized.expiresAt && new Date(normalized.expiresAt) <= new Date();
  return {
    id: normalized.id,
    topic: normalized.topic,
    format: normalized.format,
    text: expired ? "" : normalized.text,
    caption: expired ? "" : normalized.caption,
    imageUrl: expired ? "" : normalized.imageUrl,
    videoUrl: expired ? "" : normalized.videoUrl,
    slides: expired ? [] : (normalized.format === "carousel" ? (normalized.slides || []) : []),
    downloadUrl: expired ? "" : normalized.downloadUrl,
    imageError: expired ? "" : (normalized.imageError || ""),
    imageNote: expired ? "" : (normalized.imageNote || ""),
    expiresAt: normalized.expiresAt,
    readyAt: normalized.readyAt,
    status: expired ? "expired" : normalized.status,
    demo: !!normalized.demo,
    expired
  };
}

function cleanupExpired() {
  withDb((db) => {
    const now = Date.now();
    db.materials.forEach((material) => {
      if (!material.expiresAt || new Date(material.expiresAt).getTime() > now) return;
      ["imagePath", "videoPath", "zipPath"].forEach((key) => {
        if (material[key] && fs.existsSync(material[key])) {
          try { fs.unlinkSync(material[key]); } catch (error) { /* ignore */ }
        }
      });
      (material.slidePaths || []).forEach((file) => {
        if (fs.existsSync(file)) {
          try { fs.unlinkSync(file); } catch (error) { /* ignore */ }
        }
      });
      material.text = "";
      material.caption = "";
      material.imageUrl = "";
      material.videoUrl = "";
      material.slides = [];
      material.slidePaths = [];
      material.downloadUrl = "";
      material.imagePath = "";
      material.videoPath = "";
      material.status = "expired";
    });
  });
}

setInterval(cleanupExpired, 60 * 1000).unref?.();

module.exports = {
  ensureDirs,
  readDb,
  writeDb,
  withDb,
  id,
  findUserByEmail,
  getSession,
  normalizeMaterialShape,
  publicMaterial,
  cleanupExpired
};

#!/usr/bin/env node
/**
 * Create: ферма с PNG + рисованной графикой + SFX + реальным B-roll (библиотека).
 */
const fs = require("fs");
const path = require("path");
const { root } = require("../lib/config");
const video = require("../lib/video");
const { run, ffmpegPath } = require("../lib/render");

const FARM_CLIP = path.join(root, "data/media/videos/vjob_a95984cd1d3bb18f/clip_0.MOV");
const OUT_DIR = path.join(root, "data/media/videos/vjob_turing_farm");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitJob(jobId, guestId, timeoutMs = 15 * 60 * 1000) {
  const started = Date.now();
  let last = "";
  while (Date.now() - started < timeoutMs) {
    const job = video.getVideoJob(jobId, { guestId });
    if (!job) throw new Error("job lost");
    const line = `${job.status} ${job.progress}% ${job.stage || ""}`;
    if (line !== last) {
      console.log("[job]", line);
      last = line;
    }
    if (job.status === "completed") return job;
    if (job.status === "failed") throw new Error(job.error || "failed");
    await sleep(2000);
  }
  throw new Error("timeout");
}

function mediaAbs(url) {
  if (!url) return null;
  const clean = String(url).replace(/^\//, "").split("?")[0];
  if (clean.startsWith("media/")) return path.join(root, "data", clean);
  return path.join(root, clean);
}

async function grab(mp4, stamps, prefix) {
  const dir = path.join(OUT_DIR, "frames");
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const stamp of stamps) {
    const out = path.join(dir, `${prefix}_${String(stamp).replace(".", "p")}.jpg`);
    await run(ffmpegPath(), [
      "-y", "-ss", String(stamp), "-i", mp4, "-frames:v", "1", "-q:v", "2", out
    ], 60000);
    files.push(out);
  }
  return files;
}

async function main() {
  if (!fs.existsSync(FARM_CLIP)) throw new Error(`Нет клипа: ${FARM_CLIP}`);
  delete process.env.BROLL_FIXTURE;
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const guestId = `guest_turing_${Date.now().toString(36)}`;
  const job = video.enqueueVideoJob({
    guestId,
    format: "talking_head",
    topic: "Репортаж с фермы",
    idea: "На ферму привезли новых коров; показать как всё работает",
    editNotes: "палитра кобальт; с графикой, звуками и видеоперебивкой",
    palette: { mode: "cobalt" },
    durationSec: 15,
    clips: [{ path: FARM_CLIP, name: "clip_0.MOV" }]
  });

  const done = await waitJob(job.id, guestId);
  const url = done.resultUrl || done.previewUrl;
  const mp4 = mediaAbs(url);
  const copy = path.join(OUT_DIR, "farm_turing_create.mp4");
  if (mp4 && fs.existsSync(mp4)) fs.copyFileSync(mp4, copy);

  const t = done.timings || {};
  const stamps = [
    Math.max(0.5, (t.mixPngDrawnSec || 4.5) - 0.2),
    Number(t.mixPngDrawnSec || 4.8),
    Number(t.syncSfxSec || t.mixPngDrawnSec || 4.8),
    Number(t.brollStartSec || 9.0),
    Number(t.brollStartSec || 9.0) + 1.0,
    Number(t.lookStart || 12)
  ].map((x) => Number(x.toFixed(2)));

  const frames = mp4 ? await grab(mp4, stamps, "f") : [];

  const report = {
    ok: true,
    jobId: done.id,
    resultUrl: url,
    downloadPath: copy,
    publicPage: "http://127.0.0.1:8756" + (url || ""),
    timecodes: {
      pngPlusDrawn: Number((t.mixPngDrawnSec || 0).toFixed(2)),
      syncSfx: Number((t.syncSfxSec || t.mixPngDrawnSec || 0).toFixed(2)),
      brollStart: Number((t.brollStartSec || 0).toFixed(2)),
      returnSpeaker: done.broll?.returnToSpeakerMs != null
        ? Number((done.broll.returnToSpeakerMs / 1000).toFixed(2))
        : null
    },
    sentenceActions: done.sentenceActions || [],
    sfxEvents: done.sfxEvents || [],
    broll: done.broll
      ? {
        status: done.broll.status,
        sourceKind: done.broll.sourceKind,
        libraryId: done.broll.libraryId,
        license: done.broll.license,
        startMs: done.broll.startMs,
        endMs: done.broll.endMs,
        returnToSpeakerMs: done.broll.returnToSpeakerMs,
        subject: done.broll.subject,
        visibleAction: done.broll.visibleAction
      }
      : null,
    preferences: {
      graphics: done.preferences?.graphics,
      sfx: done.preferences?.sfx,
      broll: done.preferences?.broll
    },
    frames,
    subtitles: (done.subtitleSegments || []).map((s) => ({
      start: Number(s.start).toFixed(2),
      end: Number(s.end).toFixed(2),
      text: s.text
    }))
  };

  fs.writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, message: String(error.message || error).slice(0, 500) }, null, 2));
  process.exitCode = 1;
});

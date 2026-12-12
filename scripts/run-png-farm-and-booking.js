#!/usr/bin/env node
/**
 * 1) Ферма: приложенные barn.png/cow.png поверх сырого клипа через Create.
 * 2) Вторая тема: автогенерация прозрачных PNG + анимация + скачиваемый MP4.
 */
const fs = require("fs");
const path = require("path");
const { root } = require("../lib/config");
const video = require("../lib/video");
const { run, ffmpegPath, asciiWorkDir } = require("../lib/render");
const ai = require("../ai");

const FARM_CLIP = path.join(root, "data/media/videos/vjob_a95984cd1d3bb18f/clip_0.MOV");
const OUT_DIR = path.join(root, "data/media/videos/vjob_png_acceptance");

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
  throw new Error("timeout waiting job");
}

function mediaAbs(url) {
  if (!url) return null;
  const clean = String(url).replace(/^\//, "").split("?")[0];
  // /media/... → data/media/...
  if (clean.startsWith("media/")) return path.join(root, "data", clean);
  return path.join(root, clean);
}

async function grabFrames(mp4Path, stamps, prefix) {
  const dir = path.join(OUT_DIR, "frames");
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const stamp of stamps) {
    const out = path.join(dir, `${prefix}_${String(stamp).replace(".", "p")}.jpg`);
    await run(ffmpegPath(), [
      "-y", "-ss", String(stamp), "-i", mp4Path, "-frames:v", "1", "-q:v", "2", out
    ], 60000);
    files.push(out);
  }
  return files;
}

async function makeBookingSourceClip() {
  const work = asciiWorkDir("booking_src");
  const frame = path.join(work, "frame.jpg");
  const audio = path.join(work, "voice.mp3");
  const out = path.join(root, "data/media/fixtures/booking_talk.mp4");
  fs.mkdirSync(path.dirname(out), { recursive: true });

  await run(ffmpegPath(), [
    "-y", "-ss", "2.5", "-i", FARM_CLIP, "-frames:v", "1", frame
  ], 60000);

  const script =
    "Клиент оставляет заявку, выбирает время и получает подтверждение записи.";
  let usedTts = false;
  try {
    const { config } = require("../lib/config");
    if (config.ai.openaiKey) {
      const response = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.ai.openaiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "tts-1",
          voice: "nova",
          input: script
        })
      });
      if (response.ok) {
        fs.writeFileSync(audio, Buffer.from(await response.arrayBuffer()));
        usedTts = true;
      } else {
        console.warn("[tts]", response.status, await response.text().then((t) => t.slice(0, 200)));
      }
    }
  } catch (error) {
    console.warn("[tts]", error.message || error);
  }

  if (!usedTts) {
    await run(ffmpegPath(), [
      "-y", "-f", "lavfi", "-i", "sine=f=440:d=8", "-c:a", "libmp3lame", audio
    ], 30000);
  }

  await run(ffmpegPath(), [
    "-y",
    "-loop", "1",
    "-i", frame,
    "-i", audio,
    "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30",
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-shortest",
    "-movflags", "+faststart",
    out
  ], 120000);

  try { fs.rmSync(work, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  return { path: out, script, usedTts };
}

async function main() {
  if (!fs.existsSync(FARM_CLIP)) throw new Error(`Нет клипа: ${FARM_CLIP}`);
  delete process.env.BROLL_FIXTURE;
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const guestId = `guest_png_${Date.now().toString(36)}`;
  console.log(JSON.stringify({ step: "farm_enqueue", guestId }, null, 2));

  const farmJob = video.enqueueVideoJob({
    guestId,
    format: "talking_head",
    topic: "Репортаж с фермы",
    idea: "На ферму привезли новых коров",
    editNotes: "без B-roll; без видеоперебивок; предметные PNG амбар и корова поверх спикера",
    palette: { mode: "cobalt" },
    durationSec: 15,
    clips: [{ path: FARM_CLIP, name: "clip_0.MOV" }]
  });

  const farmDone = await waitJob(farmJob.id, guestId);
  const farmUrl = farmDone.resultUrl || farmDone.previewUrl;
  const farmMp4 = mediaAbs(farmUrl);
  const farmFrames = farmMp4
    ? await grabFrames(farmMp4, [2.0, 5.2, 7.5, 11.0], "farm")
    : [];

  const farmReport = {
    ok: true,
    kind: "farm",
    jobId: farmDone.id,
    resultUrl: farmUrl,
    downloadPath: farmMp4,
    publicPage: "http://127.0.0.1:8756" + (farmUrl || ""),
    objectPlan: farmDone.objectPlan || null,
    pngAssets: farmDone.pngAssets || [],
    pngLayers: farmDone.pngLayers || [],
    frames: farmFrames,
    subtitles: (farmDone.subtitleSegments || []).map((s) => ({
      start: Number(s.start).toFixed(2),
      end: Number(s.end).toFixed(2),
      text: s.text
    }))
  };
  console.log(JSON.stringify(farmReport, null, 2));

  console.log(JSON.stringify({ step: "booking_source" }, null, 2));
  const bookingSrc = await makeBookingSourceClip();

  const bookingJob = video.enqueueVideoJob({
    guestId,
    format: "talking_head",
    topic: "Запись клиента",
    idea: bookingSrc.script,
    editNotes: "без B-roll; предметные PNG заявки, календаря и подтверждения",
    palette: { mode: "cobalt" },
    durationSec: 12,
    clips: [{ path: bookingSrc.path, name: "booking_talk.mp4" }]
  });

  const bookingDone = await waitJob(bookingJob.id, guestId);
  const bookingUrl = bookingDone.resultUrl || bookingDone.previewUrl;
  const bookingMp4 = mediaAbs(bookingUrl);
  const bookingFrames = bookingMp4
    ? await grabFrames(bookingMp4, [1.0, 2.5, 4.5, 6.5], "booking")
    : [];

  // Скопировать MP4 в acceptance folder для удобной отдачи
  const farmCopy = path.join(OUT_DIR, "farm_png.mp4");
  const bookingCopy = path.join(OUT_DIR, "booking_png.mp4");
  if (farmMp4 && fs.existsSync(farmMp4)) fs.copyFileSync(farmMp4, farmCopy);
  if (bookingMp4 && fs.existsSync(bookingMp4)) fs.copyFileSync(bookingMp4, bookingCopy);

  const bookingReport = {
    ok: true,
    kind: "booking",
    jobId: bookingDone.id,
    resultUrl: bookingUrl,
    downloadPath: bookingMp4,
    acceptanceCopy: bookingCopy,
    publicPage: "http://127.0.0.1:8756" + (bookingUrl || ""),
    objectPlan: bookingDone.objectPlan || null,
    pngAssets: bookingDone.pngAssets || [],
    pngLayers: bookingDone.pngLayers || [],
    frames: bookingFrames,
    script: bookingSrc.script,
    usedTts: bookingSrc.usedTts,
    subtitles: (bookingDone.subtitleSegments || []).map((s) => ({
      start: Number(s.start).toFixed(2),
      end: Number(s.end).toFixed(2),
      text: s.text
    }))
  };
  console.log(JSON.stringify(bookingReport, null, 2));

  const report = { farm: farmReport, booking: bookingReport, farmCopy, bookingCopy };
  fs.writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify({ ok: true, reportPath: path.join(OUT_DIR, "report.json") }, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, message: String(error.message || error).slice(0, 500) }, null, 2));
  process.exitCode = 1;
});

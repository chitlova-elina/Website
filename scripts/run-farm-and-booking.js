#!/usr/bin/env node
/**
 * 1) Фермерский рилс через enqueueVideoJob (как кнопка «Создать»), без B-roll.
 * 2) Ролик на тему записи клиента с анимацией по правилам ч.2.
 */
const fs = require("fs");
const path = require("path");
const { root } = require("../lib/config");
const video = require("../lib/video");
const assets = require("../lib/video/assets");
const { produceTalkingHead } = require("../lib/video/talkingHead");
const ai = require("../ai");
const { run, ffmpegPath, asciiWorkDir } = require("../lib/render");

const FARM_CLIP = path.join(root, "data/media/videos/vjob_a95984cd1d3bb18f/clip_0.MOV");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitJob(jobId, guestId, timeoutMs = 12 * 60 * 1000) {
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

async function makeBookingSourceClip() {
  const work = asciiWorkDir("booking_src");
  const frame = path.join(work, "frame.jpg");
  const audio = path.join(work, "voice.mp3");
  const out = path.join(root, "data/media/fixtures/booking_talk.mp4");
  fs.mkdirSync(path.dirname(out), { recursive: true });

  // Кадр со спикером как фон
  await run(ffmpegPath(), [
    "-y", "-ss", "2.5", "-i", FARM_CLIP, "-frames:v", "1", frame
  ], 60000);

  const script =
    "Клиент оставляет заявку, выбирает время и получает подтверждение записи.";
  let usedTts = false;
  try {
    if (ai.generateSpeech || ai.tts) {
      /* optional */
    }
    // OpenAI TTS через fetch, если есть ключ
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
    // Запас: тишина + длинные субтитры из ручных фраз не сработают без STT —
    // используем короткое beep и всё равно отдадим ручной план через editNotes.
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

  // Сбрасываем fixture B-roll на время приёмки
  delete process.env.BROLL_FIXTURE;

  const guestId = `guest_scene_${Date.now().toString(36)}`;
  console.log(JSON.stringify({ step: "farm_enqueue", guestId }, null, 2));

  const farmJob = video.enqueueVideoJob({
    guestId,
    format: "talking_head",
    topic: "Репортаж с фермы",
    idea: "На ферму привезли новых коров",
    editNotes: "без B-roll; без видеоперебивок; анимированная сцена амбар и корова поверх спикера",
    palette: { mode: "cobalt" },
    durationSec: 15,
    clips: [{ path: FARM_CLIP, name: "clip_0.MOV" }]
  });

  const farmDone = await waitJob(farmJob.id, guestId);
  const farmUrl = farmDone.resultUrl || farmDone.previewUrl;
  const farmReport = {
    ok: true,
    kind: "farm",
    jobId: farmDone.id,
    resultUrl: farmUrl,
    downloadPath: farmUrl ? path.join(root, String(farmUrl).replace(/^\//, "").split("?")[0]) : null,
    animatedScene: farmDone.animatedScene || null,
    subtitles: (farmDone.subtitleSegments || []).map((s) => ({
      start: Number(s.start).toFixed(2),
      end: Number(s.end).toFixed(2),
      text: s.text
    })),
    publicPage: "http://127.0.0.1:8756" + (farmUrl || "")
  };
  console.log(JSON.stringify(farmReport, null, 2));

  console.log(JSON.stringify({ step: "booking_source" }, null, 2));
  const bookingSrc = await makeBookingSourceClip();

  const bookingJob = video.enqueueVideoJob({
    guestId,
    format: "talking_head",
    topic: "Запись клиента",
    idea: bookingSrc.script,
    editNotes: "без B-roll; графика процесса заявки, времени и подтверждения",
    palette: { mode: "cobalt" },
    durationSec: 12,
    clips: [{ path: bookingSrc.path, name: "booking_talk.mp4" }]
  });

  const bookingDone = await waitJob(bookingJob.id, guestId);
  const bookingUrl = bookingDone.resultUrl || bookingDone.previewUrl;
  const bookingReport = {
    ok: true,
    kind: "booking",
    jobId: bookingDone.id,
    resultUrl: bookingUrl,
    downloadPath: bookingUrl ? path.join(root, String(bookingUrl).replace(/^\//, "").split("?")[0]) : null,
    animatedScene: bookingDone.animatedScene || null,
    script: bookingSrc.script,
    usedTts: bookingSrc.usedTts,
    subtitles: (bookingDone.subtitleSegments || []).map((s) => ({
      start: Number(s.start).toFixed(2),
      end: Number(s.end).toFixed(2),
      text: s.text
    })),
    publicPage: "http://127.0.0.1:8756" + (bookingUrl || "")
  };
  console.log(JSON.stringify(bookingReport, null, 2));

  fs.writeFileSync(
    path.join(root, "data/media/videos/vjob_smoke_fixture/scene_acceptance.json"),
    JSON.stringify({ farm: farmReport, booking: bookingReport }, null, 2),
    "utf8"
  );
}

main().catch((error) => {
  console.error(JSON.stringify({ ok: false, message: String(error.message || error).slice(0, 500) }, null, 2));
  process.exitCode = 1;
});

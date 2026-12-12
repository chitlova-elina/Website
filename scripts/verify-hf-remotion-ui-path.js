#!/usr/bin/env node
/**
 * Тот же путь, что кнопки «Создать» / «Переделать»: enqueue → produce → rebuild(palette).
 */
const fs = require("fs");
const path = require("path");
const { root } = require("../lib/config");
const video = require("../lib/video");
const { run, ffmpegPath } = require("../lib/render");

const FARM_CLIP = path.join(root, "data/media/videos/vjob_a95984cd1d3bb18f/clip_0.MOV");
const OUT_DIR = path.join(root, "data/media/videos/vjob_hf_remotion_verify");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitJob(jobId, guestId, timeoutMs = 20 * 60 * 1000) {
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
    await run(
      ffmpegPath(),
      ["-y", "-ss", String(stamp), "-i", mp4, "-frames:v", "1", "-q:v", "2", out],
      60000
    );
    files.push(out);
  }
  return files;
}

async function main() {
  if (!fs.existsSync(FARM_CLIP)) throw new Error(`Нет клипа: ${FARM_CLIP}`);
  delete process.env.BROLL_FIXTURE;
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const guestId = `guest_hfrm_${Date.now().toString(36)}`;
  console.log("[create] enqueue talking_head cobalt");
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
  const createMp4 = mediaAbs(done.resultUrl || done.previewUrl);
  const createCopy = path.join(OUT_DIR, "create_cobalt.mp4");
  if (createMp4 && fs.existsSync(createMp4)) fs.copyFileSync(createMp4, createCopy);

  const reportPath = path.join(root, "data/media/videos", job.id, "engine_report.json");
  const report = fs.existsSync(reportPath)
    ? JSON.parse(fs.readFileSync(reportPath, "utf8"))
    : { hyperframes: done.hyperframes, remotion: done.remotion, engine: done.engine };

  console.log("[create] engine", report.engine || done.engine?.engine);
  console.log("[create] HF sceneId", report.hyperframes?.sceneId || done.hyperframes?.sceneId);
  console.log("[create] HF frames", report.hyperframes?.frameRange || done.hyperframes?.frameRange);
  console.log("[create] Remotion exportId", report.remotion?.exportId || done.remotion?.exportId);

  const gStart = Number(done.timings?.graphicsStartAbs ?? report.timings?.graphicsStartAbs ?? 4.2);
  const createFrames = await grab(
    createCopy,
    [gStart + 0.3, gStart + 1.2, gStart + 2.2, gStart + 3.5],
    "create"
  );

  // Уровень звука около первого SFX (~графика)
  const sfxAt = Number((done.sfxEvents || [])[0]?.atSec ?? gStart + 0.2);
  const volLog = path.join(OUT_DIR, "create_vol.txt");
  await run(
    ffmpegPath(),
    [
      "-y",
      "-ss",
      String(Math.max(0, sfxAt - 0.05)),
      "-t",
      "0.35",
      "-i",
      createCopy,
      "-af",
      "volumedetect",
      "-f",
      "null",
      "-"
    ],
    60000
  ).catch(() => null);
  fs.writeFileSync(
    volLog,
    JSON.stringify({ sfxAt, sfxEvents: done.sfxEvents || [] }, null, 2),
    "utf8"
  );

  console.log("[remake] warm palette");
  const remade = await video.rebuildTalkingHead(
    job.id,
    { guestId },
    {
      editNotes: "палитра тёплый; с графикой, звуками и видеоперебивкой",
      palette: { mode: "warm" },
      retranscribe: false
    }
  );
  if (remade.status === "failed") throw new Error(remade.error || "remake failed");

  const remakeMp4 = mediaAbs(remade.resultUrl || remade.previewUrl);
  const remakeCopy = path.join(OUT_DIR, "remake_warm.mp4");
  if (remakeMp4 && fs.existsSync(remakeMp4)) fs.copyFileSync(remakeMp4, remakeCopy);

  const report2Path = path.join(root, "data/media/videos", job.id, "engine_report.json");
  const report2 = fs.existsSync(report2Path)
    ? JSON.parse(fs.readFileSync(report2Path, "utf8"))
    : {};

  const gStart2 = Number(remade.timings?.graphicsStartAbs ?? report2.timings?.graphicsStartAbs ?? gStart);
  const remakeFrames = await grab(
    remakeCopy,
    [gStart2 + 0.3, gStart2 + 1.2, gStart2 + 2.2],
    "remake"
  );

  const summary = {
    jobId: job.id,
    createUrl: done.resultUrl,
    remakeUrl: remade.resultUrl,
    createMp4: createCopy,
    remakeMp4: remakeCopy,
    create: {
      engine: report.engine || done.engine,
      hyperframes: report.hyperframes || done.hyperframes,
      remotion: report.remotion || done.remotion,
      palette: done.preferences?.palette || done.palette,
      sfxEvents: done.sfxEvents,
      frames: createFrames
    },
    remake: {
      engine: report2.engine || remade.engine,
      hyperframes: report2.hyperframes || remade.hyperframes,
      remotion: report2.remotion || remade.remotion,
      palette: remade.preferences?.palette || remade.palette,
      frames: remakeFrames
    }
  };
  fs.writeFileSync(path.join(OUT_DIR, "summary.json"), JSON.stringify(summary, null, 2), "utf8");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => {
  console.error("FAIL", String(e && e.stack || e).slice(0, 800));
  process.exit(1);
});

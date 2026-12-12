#!/usr/bin/env node
/**
 * Прямой путь Create/Переделать (produceTalkingHead), без гонки store.json с сервером.
 */
const fs = require("fs");
const path = require("path");
const { root } = require("../lib/config");
const { id } = require("../lib/store");
const assets = require("../lib/video/assets");
const { produceTalkingHead } = require("../lib/video/talkingHead");
const { run, ffmpegPath } = require("../lib/render");

const FARM_CLIP = path.join(root, "data/media/videos/vjob_a95984cd1d3bb18f/clip_0.MOV");
const OUT_DIR = path.join(root, "data/media/videos/vjob_hf_remotion_verify");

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
  fs.mkdirSync(path.join(OUT_DIR, "frames"), { recursive: true });

  const jobId = id("vjob");
  const saved = assets.copyIntoJob(jobId, FARM_CLIP, "clip_0.MOV");
  const createOut = path.join(assets.videoRoot(jobId), `final_create_${Date.now()}.mp4`);

  console.log("[create]", jobId);
  const created = await produceTalkingHead({
    clips: [saved.path],
    outputPath: createOut,
    editNotes: "палитра кобальт; с графикой, звуками и видеоперебивкой",
    title: "Репортаж с фермы",
    idea: "На ферму привезли новых коров; показать как всё работает",
    palette: { mode: "cobalt" },
    jobId,
    onProgress: ({ progress, stage }) => console.log("[create]", progress, stage)
  });

  const createCopy = path.join(OUT_DIR, "create_cobalt.mp4");
  fs.copyFileSync(created.outputPath, createCopy);
  fs.copyFileSync(created.outputPath, path.join(assets.videoRoot(jobId), "final.mp4"));

  const reportPath = path.join(assets.videoRoot(jobId), "engine_report.json");
  const report = fs.existsSync(reportPath)
    ? JSON.parse(fs.readFileSync(reportPath, "utf8"))
    : created.engine || {};

  const gStart = Number(created.timings?.graphicsStartAbs ?? 4.2);
  const createFrames = await grab(createCopy, [gStart + 0.35, gStart + 1.3, gStart + 2.4], "create");

  console.log("[remake] warm");
  const remakeOut = path.join(assets.videoRoot(jobId), `final_remake_${Date.now()}.mp4`);
  const remade = await produceTalkingHead({
    clips: [saved.path],
    outputPath: remakeOut,
    editNotes: "палитра тёплый; с графикой, звуками и видеоперебивкой",
    title: "Репортаж с фермы",
    idea: "На ферму привезли новых коров; показать как всё работает",
    phrases: created.subtitleSegments,
    words: created.words,
    mode: "overlays",
    remake: true,
    previousPreferences: created.preferences,
    palette: { mode: "warm" },
    jobId,
    onProgress: ({ progress, stage }) => console.log("[remake]", progress, stage)
  });

  const remakeCopy = path.join(OUT_DIR, "remake_warm.mp4");
  fs.copyFileSync(remade.outputPath, remakeCopy);
  const report2 = fs.existsSync(reportPath)
    ? JSON.parse(fs.readFileSync(reportPath, "utf8"))
    : remade.engine || {};
  const gStart2 = Number(remade.timings?.graphicsStartAbs ?? gStart);
  const remakeFrames = await grab(remakeCopy, [gStart2 + 0.35, gStart2 + 1.3, gStart2 + 2.4], "remake");

  const summary = {
    jobId,
    createUrl: `/media/videos/${jobId}/${path.basename(created.outputPath)}`,
    remakeUrl: `/media/videos/${jobId}/${path.basename(remade.outputPath)}`,
    createMp4: createCopy,
    remakeMp4: remakeCopy,
    create: {
      engine: report.engine || created.engine?.engine,
      sceneId: report.hyperframes?.sceneId || created.hyperframes?.sceneId,
      frameRange: report.hyperframes?.frameRange || created.hyperframes?.frameRange,
      exportId: report.remotion?.exportId || created.remotion?.exportId,
      palette: created.preferences?.palette || created.preferences,
      sfxEvents: created.sfxEvents,
      frames: createFrames.map((f) => path.relative(root, f))
    },
    remake: {
      engine: report2.engine || remade.engine?.engine,
      sceneId: report2.hyperframes?.sceneId || remade.hyperframes?.sceneId,
      frameRange: report2.hyperframes?.frameRange || remade.hyperframes?.frameRange,
      exportId: report2.remotion?.exportId || remade.remotion?.exportId,
      palette: remade.preferences?.palette || remade.preferences,
      frames: remakeFrames.map((f) => path.relative(root, f))
    }
  };
  fs.writeFileSync(path.join(OUT_DIR, "summary.json"), JSON.stringify(summary, null, 2), "utf8");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((e) => {
  console.error("FAIL", String(e && e.stack || e).slice(0, 1000));
  process.exit(1);
});

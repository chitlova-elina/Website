const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { config, root } = require("../config");
const { ffmpegPath, ffprobePath, run, asciiWorkDir, probeDurationSec } = require("../render");
const assets = require("./assets");

function farmFixturePaths() {
  const dir = path.join(root, "assets", "png-examples", "farm");
  return {
    barn: path.join(dir, "barn.png"),
    cow: path.join(dir, "cow.png")
  };
}

function hasFarmFixtures() {
  const f = farmFixturePaths();
  return fs.existsSync(f.barn) && fs.existsSync(f.cow);
}

function probePngInfo(filePath) {
  return new Promise((resolve) => {
    const child = spawn(ffprobePath(), [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=width,height,pix_fmt",
      "-of", "json",
      filePath
    ], { windowsHide: true });
    let out = "";
    child.stdout.on("data", (c) => { out += c.toString(); });
    child.on("error", () => resolve(null));
    child.on("close", () => {
      try {
        const parsed = JSON.parse(out);
        const stream = parsed.streams?.[0];
        resolve(stream ? {
          width: Number(stream.width) || 0,
          height: Number(stream.height) || 0,
          pixFmt: String(stream.pix_fmt || ""),
          hasAlpha: /a/i.test(String(stream.pix_fmt || ""))
        } : null);
      } catch (error) {
        resolve(null);
      }
    });
  });
}

async function validatePngAsset(filePath, { minSubjectWidth = 200 } = {}) {
  if (!fs.existsSync(filePath)) {
    return { ok: false, reason: "Файл PNG не найден." };
  }
  const info = await probePngInfo(filePath);
  if (!info) return { ok: false, reason: "Не удалось прочитать PNG." };
  if (!info.hasAlpha) return { ok: false, reason: "Нет альфа-канала (нужен прозрачный фон)." };
  if (info.width < minSubjectWidth) {
    return { ok: false, reason: `Слишком узкий исходник (${info.width}px).` };
  }
  return { ok: true, info };
}

/**
 * Слои:
 * {
 *   id, path, startSec, endSec,
 *   fadeInSec, fadeOutSec,
 *   x, y,           // финальная позиция (левый верх)
 *   xFrom, yFrom,   // старт движения (опционально)
 *   moveSec,        // длительность движения с startSec
 *   width
 * }
 */
async function overlayPngLayers({
  baseVideo,
  outputPath,
  layers,
  onProgress
}) {
  const list = (layers || []).filter((layer) => layer?.path && fs.existsSync(layer.path));
  if (!list.length) {
    fs.copyFileSync(baseVideo, outputPath);
    return { outputPath, layers: [] };
  }

  const work = asciiWorkDir("png_ov");
  try {
    const localBase = path.join(work, "base.mp4");
    fs.copyFileSync(baseVideo, localBase);
    const baseDuration = Math.max(1, await probeDurationSec(localBase) || 20);
    const inputs = ["-y", "-i", localBase];
    const prepared = [];

    for (let i = 0; i < list.length; i += 1) {
      const layer = list[i];
      const localPng = path.join(work, `layer_${i}.png`);
      fs.copyFileSync(layer.path, localPng);
      const check = await validatePngAsset(localPng, { minSubjectWidth: 120 });
      if (!check.ok) {
        console.warn("[pngLayers]", layer.id || i, check.reason);
        continue;
      }
      // loop + duration: иначе fade/overlay на одном кадре PNG не работают
      inputs.push("-loop", "1", "-t", String(baseDuration + 1), "-i", localPng);
      prepared.push({ ...layer, inputIndex: prepared.length + 1, localPng, info: check.info });
    }
    if (!prepared.length) {
      fs.copyFileSync(baseVideo, outputPath);
      return { outputPath, layers: [], skipped: true };
    }

    if (typeof onProgress === "function") {
      onProgress({ progress: 88, stage: "Анимируем PNG-слои" });
    }

    const filters = [];
    let lastLabel = "[0:v]";
    prepared.forEach((layer, index) => {
      const start = Number(layer.startSec) || 0;
      const end = Math.max(start + 0.4, Number(layer.endSec) || start + 2);
      const fadeIn = Math.max(0.05, Number(layer.fadeInSec) || 0.35);
      const fadeOut = Math.max(0.05, Number(layer.fadeOutSec) || 0.25);
      const outStart = Math.max(start, end - fadeOut);
      const width = Math.round(Number(layer.width) || 400);
      const xTo = Math.round(Number(layer.x) || 80);
      const yTo = Math.round(Number(layer.y) || 1200);
      const xFrom = Math.round(layer.xFrom != null ? layer.xFrom : xTo);
      const yFrom = Math.round(layer.yFrom != null ? layer.yFrom : yTo + 18);
      const moveSec = Math.max(0.05, Number(layer.moveSec) || fadeIn);
      const inLabel = `[${layer.inputIndex}:v]`;
      const scaled = `[p${index}]`;
      const outV = `[v${index}]`;
      const useShadow = layer.shadow !== false;

      filters.push(
        `${inLabel}scale=${width}:-1:flags=lanczos,format=rgba,` +
        `fade=t=in:st=${start.toFixed(3)}:d=${fadeIn.toFixed(3)}:alpha=1,` +
        `fade=t=out:st=${outStart.toFixed(3)}:d=${fadeOut.toFixed(3)}:alpha=1${scaled}`
      );

      // движение: прогресс 0..1 за moveSec от start
      const prog = `min(1\\,max(0\\,(t-${start.toFixed(3)})/${moveSec.toFixed(3)}))`;
      const xExpr = xFrom === xTo
        ? String(xTo)
        : `${xFrom}+(${xTo - xFrom})*${prog}`;
      const yExpr = yFrom === yTo
        ? String(yTo)
        : `${yFrom}+(${yTo - yFrom})*${prog}`;
      const enable = `enable='between(t,${start.toFixed(3)},${end.toFixed(3)})'`;

      if (useShadow) {
        const sh = `[ps${index}]`;
        const mid = `[vm${index}]`;
        // Мягкая тень под предметом — объём как в образце
        filters.push(
          `${scaled}split[pm${index}][pb${index}];` +
          `[pb${index}]colorchannelmixer=aa=0.32,boxblur=10:10${sh}`
        );
        filters.push(
          `${lastLabel}${sh}overlay=x='${xExpr}+6':y='${yExpr}+10':${enable}:format=auto${mid}`
        );
        filters.push(
          `${mid}[pm${index}]overlay=x='${xExpr}':y='${yExpr}':${enable}:format=auto${outV}`
        );
      } else {
        filters.push(
          `${lastLabel}${scaled}overlay=x='${xExpr}':y='${yExpr}':${enable}:format=auto${outV}`
        );
      }
      lastLabel = outV;
    });

    const args = [
      ...inputs,
      "-filter_complex", filters.join(";"),
      "-map", lastLabel,
      "-map", "0:a?",
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-shortest",
      "-movflags", "+faststart",
      path.join(work, "with_png.mp4")
    ];
    await run(ffmpegPath(), args, config.limits.renderTimeoutMs);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.copyFileSync(path.join(work, "with_png.mp4"), outputPath);
    const durationSec = await probeDurationSec(outputPath);
    return {
      outputPath,
      durationSec,
      layers: prepared.map((layer) => ({
        id: layer.id,
        path: layer.path,
        startSec: layer.startSec,
        endSec: layer.endSec,
        width: layer.width,
        x: layer.x,
        y: layer.y
      }))
    };
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  }
}

function buildFarmPngLayersFromWords(words, durationMs, assetPaths) {
  const find = (re) => (words || []).find((w) => re.test(String(w.text || "").replace(/[.,!?…]/g, "")));
  const farm = find(/ферм/i);
  const got = find(/получил/i);
  const cows = find(/коров/i);
  const show = find(/покаж|хочу/i);

  const barnStart = (farm?.startMs ?? 3000) / 1000;
  const cowStart = Math.max(barnStart + 0.8, (got?.startMs ?? cows?.startMs ?? 5500) / 1000);
  const holdEnd = Math.max(cowStart + 1.4, ((cows?.endMs || (cowStart * 1000)) + 500) / 1000);
  const fadeStart = Math.max(holdEnd, (show?.startMs ?? holdEnd * 1000) / 1000);
  const fadeEnd = Math.min((durationMs || 14700) / 1000, fadeStart + 0.3);

  // Группа слева над субтитрами: амбар 400px, корова 240px
  const barnW = 400;
  const cowW = 240;
  const barnX = 70;
  const barnY = 1180;
  const cowY = barnY + 210;
  const cowXTo = barnX + 40;
  const cowXFrom = -cowW - 20;

  return [
    {
      id: "barn",
      path: assetPaths.barn,
      startSec: barnStart,
      endSec: fadeEnd,
      fadeInSec: 0.35,
      fadeOutSec: 0.25,
      x: barnX,
      y: barnY,
      yFrom: barnY + 16,
      moveSec: 0.35,
      width: barnW
    },
    {
      id: "cow",
      path: assetPaths.cow,
      startSec: cowStart,
      endSec: fadeEnd,
      fadeInSec: 0.25,
      fadeOutSec: 0.25,
      x: cowXTo,
      y: cowY,
      xFrom: cowXFrom,
      yFrom: cowY,
      moveSec: 0.75,
      width: cowW
    }
  ];
}

function copyFarmFixturesToJob(jobId) {
  const fixtures = farmFixturePaths();
  const barn = assets.copyIntoJob(jobId, fixtures.barn, "obj_barn.png");
  const cow = assets.copyIntoJob(jobId, fixtures.cow, "obj_cow.png");
  return { barn: barn.path, cow: cow.path, barnUrl: barn.url, cowUrl: cow.url };
}

module.exports = {
  farmFixturePaths,
  hasFarmFixtures,
  validatePngAsset,
  overlayPngLayers,
  buildFarmPngLayersFromWords,
  copyFarmFixturesToJob
};

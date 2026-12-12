const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { config, root } = require("./config");

function asciiWorkDir(prefix) {
  // FFmpeg на Windows ломается на кириллических путях проекта
  const dir = path.join(os.tmpdir(), "nedelya_" + (prefix || "work") + "_" + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function ffmpegPath() {
  try {
    return require("ffmpeg-static");
  } catch (error) {
    return "ffmpeg";
  }
}

function ffprobePath() {
  try {
    return require("ffprobe-static").path;
  } catch (error) {
    return "ffprobe";
  }
}

function probeDurationSec(filePath) {
  return new Promise((resolve) => {
    const bin = ffprobePath();
    const child = spawn(bin, [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      filePath
    ], { windowsHide: true });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk.toString(); });
    child.on("error", () => resolve(0));
    child.on("close", () => {
      const value = Number(String(out).trim());
      resolve(Number.isFinite(value) && value > 0 ? value : 0);
    });
  });
}

function run(cmd, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Сборка видео превысила время ожидания."));
    }, timeoutMs || config.limits.renderTimeoutMs);
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error((stderr || "FFmpeg завершился с ошибкой.").slice(-800)));
    });
  });
}

function safeDrawText(title) {
  return String(title || "")
    .replace(/\\/g, "/")
    .replace(/:/g, "\\:")
    .replace(/'/g, "")
    .replace(/%/g, "")
    .slice(0, 60);
}

function resolveFontFile() {
  const candidates = [
    process.env.FFMPEG_FONT_FILE,
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/tahoma.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf"
  ].filter(Boolean);
  for (const file of candidates) {
    if (fs.existsSync(file)) return file.replace(/\\/g, "/");
  }
  return "";
}

function drawTextFilter({ text, fontsize = 48, y = "(h-text_h)/2", box = true }) {
  const clean = safeDrawText(text);
  if (!clean) return null;
  const font = resolveFontFile();
  const fontPart = font ? `:fontfile='${font.replace(/:/g, "\\:")}'` : "";
  const boxPart = box
    ? `:box=1:boxcolor=black@0.45:boxborderw=16`
    : "";
  return `drawtext=text='${clean}'${fontPart}:fontcolor=white:fontsize=${fontsize}${boxPart}:x=(w-text_w)/2:y=${y}`;
}

async function renderPhotoReel({ photos, title, outputPath }) {
  const bin = ffmpegPath();
  if (!bin) throw new Error("FFmpeg не найден. Установите зависимость ffmpeg-static.");
  const list = (photos || []).filter((file) => fs.existsSync(file)).slice(0, 10);
  if (!list.length) {
    return renderColorTitleReel({ title, outputPath });
  }

  const work = asciiWorkDir("reel");
  const segments = [];
  try {
    for (let index = 0; index < list.length; index += 1) {
      const localIn = path.join(work, `src_${index}${path.extname(list[index]) || ".jpg"}`);
      fs.copyFileSync(list[index], localIn);
      const segment = path.join(work, `seg_${index}.mp4`);
      const vf = [
        "scale=1080:1920:force_original_aspect_ratio=decrease",
        "pad=1080:1920:(ow-iw)/2:(oh-ih)/2",
        "format=yuv420p",
        drawTextFilter({ text: title, fontsize: 42, y: "h-180" })
      ].filter(Boolean).join(",");
      try {
        await run(bin, [
          "-y",
          "-loop", "1",
          "-framerate", "30",
          "-t", "2.5",
          "-i", localIn,
          "-vf", vf,
          "-r", "30",
          "-c:v", "libx264",
          "-pix_fmt", "yuv420p",
          "-an",
          segment
        ], 20000);
        segments.push(segment);
      } catch (error) {
        // битый файл пропускаем
      }
    }
    if (!segments.length) {
      return renderColorTitleReel({ title, outputPath });
    }
    const localOut = path.join(work, "final.mp4");
    await concatSegments(segments, localOut, work);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.copyFileSync(localOut, outputPath);
    return { outputPath, engine: "ffmpeg-static" };
  } finally {
    try {
      fs.rmSync(work, { recursive: true, force: true });
    } catch (error) {
      /* ignore */
    }
  }
}

async function renderColorTitleReel({ title, outputPath }) {
  const bin = ffmpegPath();
  const vf = drawTextFilter({ text: title || "Рилс", fontsize: 52, y: "(h-text_h)/2", box: false }) || "null";
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  await run(bin, [
    "-y",
    "-f", "lavfi",
    "-i", "color=c=0x1f4d3a:s=1080x1920:d=3:r=30",
    "-vf", vf,
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-an",
    outputPath
  ], 60000);
  return { outputPath, engine: "ffmpeg-static" };
}

async function renderTalkingOrDemo({ videoPath, title, outputPath }) {
  const bin = ffmpegPath();
  if (!fs.existsSync(videoPath)) throw new Error("Исходное видео не найдено.");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const vf = [
    "scale=1080:1920:force_original_aspect_ratio=increase",
    "crop=1080:1920",
    drawTextFilter({ text: title, fontsize: 48, y: "140" })
  ].filter(Boolean).join(",");
  await run(bin, [
    "-y",
    "-i", videoPath,
    "-vf", vf,
    "-t", "30",
    "-r", "30",
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-movflags", "+faststart",
    outputPath
  ], config.limits.renderTimeoutMs);
  return { outputPath, engine: "ffmpeg-static" };
}

async function renderInfographicReel({ scenes, outputPath }) {
  const bin = ffmpegPath();
  const work = asciiWorkDir("info");
  const finalLocal = path.join(work, "final.mp4");
  const segments = [];
  try {
    for (let index = 0; index < (scenes || []).length; index += 1) {
      const scene = scenes[index];
      const segment = path.join(work, `seg_${index}.mp4`);
      const duration = Math.min(8, Math.max(2, Number(scene.durationSec) || 3.5));
      const overlay = drawTextFilter({
        text: scene.onScreenText || scene.title || "",
        fontsize: 52,
        y: "h-220",
        box: true
      });
      if (scene.imagePath && fs.existsSync(scene.imagePath)) {
        const vf = [
          "scale=1080:1920:force_original_aspect_ratio=decrease",
          "pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x12201a",
          "format=yuv420p",
          "zoompan=z='min(zoom+0.0015,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=" + Math.round(duration * 30) + ":s=1080x1920:fps=30",
          overlay
        ].filter(Boolean).join(",");
        await run(bin, [
          "-y", "-loop", "1", "-framerate", "30", "-t", String(duration),
          "-i", scene.imagePath,
          "-vf", vf, "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", segment
        ], 60000);
      } else {
        await run(bin, [
          "-y",
          "-f", "lavfi",
          "-i", `color=c=0x1f4d3a:s=1080x1920:d=${duration}:r=30`,
          "-vf", overlay || "null",
          "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", segment
        ], 60000);
      }
      segments.push(segment);
    }
    if (!segments.length) return renderColorTitleReel({ title: "Инфографика", outputPath });
    await concatSegments(segments, finalLocal, work);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.copyFileSync(finalLocal, outputPath);
    return { outputPath, engine: "ffmpeg-static" };
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  }
}

async function concatSegments(segments, outputPath, workDir) {
  const bin = ffmpegPath();
  const listFile = path.join(workDir || path.dirname(outputPath), "list_" + Date.now() + ".txt");
  fs.writeFileSync(
    listFile,
    segments.map((file) => `file '${String(file).replace(/\\/g, "/")}'`).join("\n"),
    "utf8"
  );
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  await run(bin, [
    "-y", "-f", "concat", "-safe", "0", "-i", listFile,
    "-c", "copy", "-movflags", "+faststart", outputPath
  ], 60000);
  try { fs.unlinkSync(listFile); } catch (error) { /* ignore */ }
  return { outputPath, engine: "ffmpeg-static" };
}

async function concatSegmentsReencode(segments, outputPath, workDir) {
  const bin = ffmpegPath();
  const listFile = path.join(workDir || path.dirname(outputPath), "list_re_" + Date.now() + ".txt");
  fs.writeFileSync(
    listFile,
    segments.map((file) => `file '${String(file).replace(/\\/g, "/")}'`).join("\n"),
    "utf8"
  );
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  // Перекодируем склейку, чтобы шкала A/V была непрерывной и совпадала с STT
  await run(bin, [
    "-y", "-f", "concat", "-safe", "0", "-i", listFile,
    "-c:v", "libx264", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-ar", "44100", "-ac", "2",
    "-movflags", "+faststart",
    outputPath
  ], config.limits.renderTimeoutMs);
  try { fs.unlinkSync(listFile); } catch (error) { /* ignore */ }
  return { outputPath, engine: "ffmpeg-static" };
}

function escapeAss(text) {
  return String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\n/g, "\\N");
}

function toAssTime(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const cs = Math.floor((total - Math.floor(total)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

const PROJECT_FONTS_DIR = path.join(root, "assets", "fonts");

let cachedAssFontsDir = "";

/**
 * ASCII fontsdir для libass/FFmpeg (кириллические пути проекта ломают фильтр).
 * Syne — бренд (латиница); Bahnschrift — геометрический гротеск с кириллицей.
 */
function getAssFontsDir() {
  if (cachedAssFontsDir && fs.existsSync(cachedAssFontsDir)) return cachedAssFontsDir;
  const dest = path.join(os.tmpdir(), "nedelya_ass_fonts");
  fs.mkdirSync(dest, { recursive: true });
  const sources = [
    path.join(PROJECT_FONTS_DIR, "Manrope-Variable.ttf"),
    path.join(PROJECT_FONTS_DIR, "Manrope-SemiBold.ttf"),
    path.join(PROJECT_FONTS_DIR, "Bahnschrift.ttf"),
    path.join(PROJECT_FONTS_DIR, "Syne-Variable.ttf"),
    "C:/Windows/Fonts/bahnschrift.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arialbd.ttf"
  ];
  sources.forEach((src) => {
    if (!fs.existsSync(src)) return;
    const target = path.join(dest, path.basename(src));
    try {
      if (!fs.existsSync(target) || fs.statSync(target).size !== fs.statSync(src).size) {
        fs.copyFileSync(src, target);
      }
    } catch (error) {
      /* ignore copy races */
    }
  });
  cachedAssFontsDir = dest;
  return dest;
}

function resolveAssFont() {
  const dir = getAssFontsDir();
  // Manrope SemiBold / Variable — по ТЗ субтитров; имя семейства в TTF обычно Manrope
  if (fs.existsSync(path.join(dir, "Manrope-Variable.ttf")) || fs.existsSync(path.join(dir, "Manrope-SemiBold.ttf"))) {
    return "Manrope";
  }
  if (fs.existsSync(path.join(dir, "Bahnschrift.ttf")) || fs.existsSync(path.join(dir, "bahnschrift.ttf"))) {
    return "Bahnschrift";
  }
  if (fs.existsSync(path.join(dir, "Syne-Variable.ttf"))) return "Syne";
  if (fs.existsSync(path.join(dir, "segoeuib.ttf"))) return "Segoe UI";
  return "Arial";
}

function assFilter(assPath) {
  const escAss = String(assPath).replace(/\\/g, "/").replace(/:/g, "\\:");
  const fontsDir = getAssFontsDir().replace(/\\/g, "/").replace(/:/g, "\\:");
  return `ass='${escAss}':fontsdir='${fontsDir}'`;
}

function hexToAssColour(hex, alpha = "00") {
  const raw = String(hex || "#FFFFFF").replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return `&H${alpha}FFFFFF`;
  const r = raw.slice(0, 2);
  const g = raw.slice(2, 4);
  const b = raw.slice(4, 6);
  return `&H${alpha}${b}${g}${r}`.toUpperCase();
}

function punchAssLine(text, { energetic = true, textColor = "#FFFFFF", accentColor = "#80B7FF" } = {}) {
  const clean = escapeAss(String(text || "").trim());
  if (!clean) return "";
  const words = clean.split(/\s+/);
  const main = hexToAssColour(textColor);
  const accent = hexToAssColour(accentColor);
  if (words.length <= 1) {
    return `{\\fad(80,80)\\b1\\c${main}}${clean}`;
  }
  const head = words[0];
  const rest = words.slice(1).join(" ");
  if (energetic) {
    return `{\\fad(90,90)\\b1}{\\c${accent}}${head}{\\c${main}} ${rest}`;
  }
  return `{\\fad(90,90)\\b1\\c${main}}${clean}`;
}

function writeAssSubtitles(segments, assPath, {
  style = "punch",
  title = "",
  position = "below_face",
  palette = null
} = {}) {
  const font = resolveAssFont();
  const big = style === "calm" ? 58 : 72;
  const marginV = position === "top" ? 120 : (style === "calm" ? 180 : 240);
  const align = position === "top" ? 8 : 2;
  const textCol = hexToAssColour(palette?.text || "#FFFFFF");
  const backCol = hexToAssColour(palette?.bg || "#171A20", "96");
  const lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Caption,${font},${big},${textCol},&H000000FF,&H0012201A,${backCol},-1,0,0,0,100,100,0,0,3,6,0,${align},48,48,${marginV},1`,
    `Style: Title,${font},48,${textCol},&H000000FF,&H0012201A,&HAA000000,-1,0,0,0,100,100,0,0,3,4,0,8,60,60,120,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"
  ];
  const titleText = escapeAss(String(title || "").trim().slice(0, 60));
  if (titleText) {
    lines.push(`Dialogue: 1,${toAssTime(0)},${toAssTime(2.2)},Title,,0,0,0,,{\\fad(120,200)}${titleText}`);
  }
  (segments || []).forEach((item) => {
    const styled = punchAssLine(item.text, {
      energetic: style !== "calm",
      textColor: palette?.text || "#FFFFFF",
      accentColor: palette?.accent || "#80B7FF"
    });
    if (!styled) return;
    const start = Number(item.start) || 0;
    const end = Math.max(start + 0.35, Number(item.end) || start + 1.2);
    lines.push(`Dialogue: 0,${toAssTime(start)},${toAssTime(end)},Caption,,0,0,0,,${styled}`);
  });
  fs.writeFileSync(assPath, lines.join("\n"), "utf8");
  return assPath;
}

async function normalizeTalkingClip(bin, inputPath, outputPath, { maxSeconds = 90 } = {}) {
  const vf = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30";
  // v2.1: эталон ~48.6 с; не зажимать незаметно до 30
  const limit = String(Math.max(3, Math.min(180, Number(maxSeconds) || 90)));
  try {
    await run(bin, [
      "-y", "-i", inputPath,
      "-vf", vf,
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-ar", "44100", "-ac", "2",
      "-t", limit,
      outputPath
    ], config.limits.renderTimeoutMs);
  } catch (error) {
    await run(bin, [
      "-y", "-i", inputPath,
      "-vf", vf,
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-an",
      "-t", limit,
      outputPath
    ], config.limits.renderTimeoutMs);
  }
}

function subtitleStyleFromNotes(editNotes) {
  const text = String(editNotes || "").toLowerCase();
  if (/спокой|мягк|лайт|minimal|минимал/.test(text)) return "calm";
  return "punch";
}

async function renderTalkingHeadReel({ clips, subtitles, outputPath, onProgress, editNotes = "", title = "" }) {
  const bin = ffmpegPath();
  const list = (clips || []).filter((file) => fs.existsSync(file));
  if (!list.length) throw new Error("Нет видеокусков для говорящей головы.");
  const work = asciiWorkDir("talk");
  const localInputs = [];
  const report = (progress, stage) => {
    if (typeof onProgress === "function") onProgress({ progress, stage });
  };
  try {
    // Копируем исходники в ASCII tmp — иначе FFmpeg падает на путях с кириллицей
    for (let index = 0; index < list.length; index += 1) {
      const localIn = path.join(work, `src_${index}${path.extname(list[index]) || ".mp4"}`);
      fs.copyFileSync(list[index], localIn);
      localInputs.push(localIn);
    }
    const style = subtitleStyleFromNotes(editNotes);
    const normalized = [];
    for (let index = 0; index < localInputs.length; index += 1) {
      report(
        58 + Math.round((index / Math.max(localInputs.length, 1)) * 20),
        `Подготовка куска ${index + 1} из ${localInputs.length}`
      );
      const out = path.join(work, `clip_${index}.mp4`);
      const duration = await probeDurationSec(localInputs[index]);
      await normalizeTalkingClip(bin, localInputs[index], out, {
        maxSeconds: Math.min(180, duration || 90)
      });
      normalized.push(out);
    }
    report(82, "Склеиваем куски");
    const joined = path.join(work, "joined.mp4");
    await concatSegments(normalized, joined, work);
    const localOut = path.join(work, "final.mp4");
    if (subtitles && subtitles.length) {
      report(90, "Накладываем субтитры");
      const assPath = path.join(work, "subs.ass");
      writeAssSubtitles(subtitles, assPath, { style, title });
      try {
        await run(bin, [
          "-y", "-i", joined,
          "-vf", assFilter(assPath),
          "-c:v", "libx264", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-ar", "44100", "-ac", "2",
          "-movflags", "+faststart",
          localOut
        ], config.limits.renderTimeoutMs);
      } catch (error) {
        // fallback без ASS, если фильтр недоступен
        fs.copyFileSync(joined, localOut);
      }
    } else {
      fs.copyFileSync(joined, localOut);
    }
    report(96, "Сохраняем ролик");
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.copyFileSync(localOut, outputPath);
    return { outputPath, engine: "ffmpeg-static" };
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  }
}

async function concatVideoFiles(files, outputPath) {
  const work = asciiWorkDir("concat");
  try {
    return await concatSegments(files, outputPath, work);
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  }
}

async function extractAudioForStt(inputPath, outputPath, { maxSeconds = 90 } = {}) {
  const bin = ffmpegPath();
  // Лёгкий mono mp3 — Whisper не принимает огромные MOV целиком
  await run(bin, [
    "-y",
    "-i", inputPath,
    "-vn",
    "-ac", "1",
    "-ar", "16000",
    "-t", String(Math.max(5, Math.min(180, Number(maxSeconds) || 90))),
    "-b:a", "48k",
    outputPath
  ], 120000);
  return outputPath;
}

module.exports = {
  asciiWorkDir,
  run,
  normalizeTalkingClip,
  concatSegments,
  concatSegmentsReencode,
  subtitleStyleFromNotes,
  renderPhotoReel,
  renderTalkingOrDemo,
  renderColorTitleReel,
  renderInfographicReel,
  renderTalkingHeadReel,
  concatVideoFiles,
  extractAudioForStt,
  writeAssSubtitles,
  probeDurationSec,
  ffmpegPath,
  ffprobePath,
  resolveAssFont,
  getAssFontsDir,
  assFilter
};

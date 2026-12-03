const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { config } = require("./config");

function ffmpegPath() {
  try {
    return require("ffmpeg-static");
  } catch (error) {
    return "ffmpeg";
  }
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

async function renderPhotoReel({ photos, title, outputPath }) {
  const bin = ffmpegPath();
  if (!bin) throw new Error("FFmpeg не найден. Установите зависимость ffmpeg-static.");
  const list = (photos || []).filter((file) => fs.existsSync(file)).slice(0, 10);
  if (!list.length) {
    return renderColorTitleReel({ title, outputPath });
  }

  const work = path.join(config.dataPath, "tmp", "reel_" + Date.now());
  fs.mkdirSync(work, { recursive: true });
  const segments = [];
  try {
    for (let index = 0; index < list.length; index += 1) {
      const segment = path.join(work, `seg_${index}.mp4`);
      const text = safeDrawText(title);
      const vf = [
        "scale=1080:1920:force_original_aspect_ratio=decrease",
        "pad=1080:1920:(ow-iw)/2:(oh-ih)/2",
        "format=yuv420p",
        text ? `drawtext=text='${text}':fontcolor=white:fontsize=40:box=1:boxcolor=black@0.45:boxborderw=14:x=(w-text_w)/2:y=h-160` : null
      ].filter(Boolean).join(",");
      try {
        await run(bin, [
          "-y",
          "-loop", "1",
          "-framerate", "30",
          "-t", "2.5",
          "-i", list[index],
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
    const listFile = path.join(work, "list.txt");
    fs.writeFileSync(
      listFile,
      segments.map((file) => `file '${file.replace(/\\/g, "/")}'`).join("\n"),
      "utf8"
    );
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    await run(bin, [
      "-y",
      "-f", "concat",
      "-safe", "0",
      "-i", listFile,
      "-c", "copy",
      "-movflags", "+faststart",
      outputPath
    ], 30000);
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
  const text = safeDrawText(title || "Рилс");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  await run(bin, [
    "-y",
    "-f", "lavfi",
    "-i", "color=c=0x1d4ed8:s=1080x1920:d=3:r=30",
    "-vf", `drawtext=text='${text}':fontcolor=white:fontsize=48:x=(w-text_w)/2:y=(h-text_h)/2`,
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
  const text = safeDrawText(title);
  const vf = [
    "scale=1080:1920:force_original_aspect_ratio=increase",
    "crop=1080:1920",
    text ? `drawtext=text='${text}':fontcolor=white:fontsize=48:box=1:boxcolor=black@0.45:boxborderw=18:x=(w-text_w)/2:y=120` : null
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

module.exports = {
  renderPhotoReel,
  renderTalkingOrDemo,
  renderColorTitleReel,
  ffmpegPath
};

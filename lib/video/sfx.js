const fs = require("fs");
const path = require("path");
const { root, config } = require("../config");
const { run, ffmpegPath, asciiWorkDir, probeDurationSec } = require("../render");

const SFX_DIR = path.join(root, "assets", "sfx");

const SFX_FILES = {
  "soft-pop": path.join(SFX_DIR, "soft-pop.wav"),
  "soft-swish": path.join(SFX_DIR, "soft-swish.wav"),
  "pencil-trace": path.join(SFX_DIR, "pencil-trace.wav"),
  confirm: path.join(SFX_DIR, "confirm.wav"),
  "chat-tap": path.join(SFX_DIR, "chat-tap.wav")
};

function resolveSfxPath(id) {
  const key = String(id || "").toLowerCase();
  const file = SFX_FILES[key];
  if (file && fs.existsSync(file)) return file;
  const direct = path.join(SFX_DIR, `${key}.wav`);
  return fs.existsSync(direct) ? direct : null;
}

/**
 * events: [{ id, sfx, atSec, volume }]
 * Смешивает короткие WAV с голосом. Голос остаётся основной дорожкой.
 */
async function mixSfxOntoVideo({ videoPath, outputPath, events, onProgress }) {
  const list = (events || [])
    .map((ev) => ({
      ...ev,
      path: resolveSfxPath(ev.sfx || ev.id),
      atSec: Math.max(0, Number(ev.atSec) || 0),
      // Тише голоса: по умолчанию ~12%, потолок 22%
      volume: Math.max(0.04, Math.min(0.22, Number(ev.volume) || 0.12))
    }))
    .filter((ev) => ev.path);

  if (!list.length) {
    if (videoPath !== outputPath) fs.copyFileSync(videoPath, outputPath);
    return { outputPath, events: [], mixed: false };
  }

  if (typeof onProgress === "function") {
    onProgress({ progress: 92, stage: `Сводим SFX (${list.length})` });
  }

  const work = asciiWorkDir("sfx_mix");
  try {
    const localIn = path.join(work, "in.mp4");
    fs.copyFileSync(videoPath, localIn);
    const inputs = ["-y", "-i", localIn];
    const filters = [];
    const mixLabels = ["[0:a]"];

    // Голос чуть выше, эффекты уже ослаблены
    filters.push("[0:a]volume=1.08[voice]");
    mixLabels[0] = "[voice]";

    list.forEach((ev, index) => {
      const localWav = path.join(work, `sfx_${index}.wav`);
      fs.copyFileSync(ev.path, localWav);
      inputs.push("-i", localWav);
      const delayMs = Math.round(ev.atSec * 1000);
      const label = `a${index}`;
      filters.push(
        `[${index + 1}:a]adelay=${delayMs}|${delayMs},volume=${ev.volume.toFixed(2)}[${label}]`
      );
      mixLabels.push(`[${label}]`);
    });

    filters.push(
      `${mixLabels.join("")}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0[aout]`
    );

    const localOut = path.join(work, "out.mp4");
    await run(ffmpegPath(), [
      ...inputs,
      "-filter_complex", filters.join(";"),
      "-map", "0:v",
      "-map", "[aout]",
      "-c:v", "copy",
      "-c:a", "aac",
      "-ar", "44100",
      "-ac", "2",
      "-movflags", "+faststart",
      "-shortest",
      localOut
    ], config.limits.renderTimeoutMs);

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.copyFileSync(localOut, outputPath);
    const durationSec = await probeDurationSec(outputPath);
    return {
      outputPath,
      durationSec,
      mixed: true,
      events: list.map((ev) => ({
        id: ev.id,
        sfx: ev.sfx || ev.id,
        atSec: Number(ev.atSec.toFixed(3)),
        volume: ev.volume,
        path: ev.path
      }))
    };
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  }
}

module.exports = {
  SFX_FILES,
  resolveSfxPath,
  mixSfxOntoVideo
};

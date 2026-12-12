const fs = require("fs");
const path = require("path");
const assets = require("../assets");
const { planMontageV2 } = require("../montage/planV2");
const { hasFarmFixtures, copyFarmFixturesToJob } = require("../pngLayers");
const { renderSemanticV2Scene } = require("./hyperframes");
const { renderTalkingHeadWithRemotion } = require("./remotion");
const { resolveSfxPath } = require("../sfx");

const FPS = 30;

function secToFrame(sec) {
  return Math.max(0, Math.round(Number(sec) * FPS));
}

function buildCaptions(phrases) {
  return (phrases || []).map((p) => ({
    startMs: p.startMs ?? Math.round((p.start || 0) * 1000),
    endMs: p.endMs ?? Math.round((p.end || 0) * 1000),
    text: String(p.text || "").slice(0, 180)
  }));
}

function buildSfxFromPlan(sentencePlan) {
  return (sentencePlan?.sfxEvents || [])
    .map((ev) => {
      const src = resolveSfxPath(ev.sfx);
      if (!src) return null;
      return {
        src,
        fromFrame: secToFrame(ev.atSec),
        volume: Math.max(0.05, Math.min(0.18, Number(ev.volume) || 0.12))
      };
    })
    .filter(Boolean);
}

/**
 * Штатный путь Create/Переделать: план v2.1 → HyperFrames semantic-v2 → Remotion.
 */
async function renderWithHyperFramesAndRemotion({
  jobId,
  joinedPath,
  outputPath,
  words,
  phrases,
  durationMs,
  prefs,
  title = "",
  idea = "",
  broll = null,
  onProgress
}) {
  if (prefs?.graphics?.enabled === false) {
    return { skipped: true, reason: "graphics_disabled" };
  }

  const sentencePlan = planMontageV2({
    words,
    phrases,
    durationMs,
    prefs,
    topic: title,
    idea
  });

  const timings = sentencePlan?.timings || {};
  const durationSec = (durationMs || 15000) / 1000;

  const graphicsStartAbs = Math.max(0, Number(timings.graphicsStart ?? timings.greetSec ?? 0.2) - 0.05);
  const graphicsEndAbs = Math.min(
    durationSec - 0.05,
    Number(timings.graphicsEnd ?? timings.pleaseSec ?? durationSec - 1) + 0.2
  );
  const endSec = Math.max(4, graphicsEndAbs - graphicsStartAbs);

  const shift = (abs) => Math.max(0, Number(abs) - graphicsStartAbs);
  const shiftKeys = [
    "greetSec", "leadSec", "reportSec", "farmSec", "gotSec", "todaySec",
    "neuSec", "cowsSec", "wantSec", "showSec", "tellSec", "workSec",
    "lookSec", "pleaseSec", "brollStartSec", "brollEndSec", "pipSec", "pipCollapseSec"
  ];
  const shiftedTimings = {};
  shiftKeys.forEach((key) => {
    if (timings[key] == null) return;
    shiftedTimings[key] = shift(timings[key]);
  });
  shiftedTimings.graphicsEnd = endSec;
  shiftedTimings.endSec = endSec;

  const shiftedScenes = (sentencePlan?.hfScenes || []).map((scene) => ({
    ...scene,
    atSec: shift(scene.atSec),
    endSec: shift(scene.endSec ?? (Number(scene.atSec) + 1.2)),
    content: scene.content
      ? {
          ...scene.content,
          collapseAt: scene.content.collapseAt != null ? shift(scene.content.collapseAt) : undefined,
          calloutAt: scene.content.calloutAt != null ? shift(scene.content.calloutAt) : undefined,
          labelAt: scene.content.labelAt != null ? shift(scene.content.labelAt) : undefined,
          gatherAt: scene.content.gatherAt != null ? shift(scene.content.gatherAt) : undefined
        }
      : scene.content,
    actions: (scene.actions || []).map((a) => ({
      ...a,
      atSec: a.atSec != null ? shift(a.atSec) : undefined
    }))
  }));

  const localPlan = {
    ...sentencePlan,
    timings: { ...timings, ...shiftedTimings },
    hfScenes: shiftedScenes,
    events: (sentencePlan?.events || []).map((e) => ({
      ...e,
      atSec: shift(e.atSec),
      endSec: shift(e.endSec ?? (Number(e.atSec) + 1.2)),
      actions: (e.actions || []).map((a) => ({
        ...a,
        atSec: a.atSec != null ? shift(a.atSec) : undefined
      }))
    }))
  };

  const hfVars = {
    ...(sentencePlan?.hfVars || {}),
    ...shiftedTimings,
    endSec
  };

  if (hasFarmFixtures() && jobId) {
    try { copyFarmFixturesToJob(jobId); } catch (e) { /* ignore */ }
  }

  const workDir = path.join(assets.videoRoot(jobId || "hf_tmp"), `engine_${Date.now().toString(36)}`);
  const framesDir = path.join(workDir, "hf_frames");
  fs.mkdirSync(framesDir, { recursive: true });

  const scene = await renderSemanticV2Scene({
    outputDir: framesDir,
    palette: prefs?.palette || null,
    plan: localPlan,
    hfVars,
    endSec,
    onProgress
  });

  const showStartAbs = Number(timings.showSec ?? timings.brollStartSec ?? 8.6);
  const lookStartAbs = Number(timings.lookSec ?? timings.lookStart ?? timings.pleaseSec ?? durationSec - 2);
  const pleaseAbs = Number(timings.pleaseSec ?? lookStartAbs + 0.8);
  const brollStartAbs = broll?.startMs != null
    ? broll.startMs / 1000
    : Number(timings.brollStartSec ?? (timings.showSec != null ? showStartAbs : -1));
  const brollEndAbs = broll?.endMs != null
    ? broll.endMs / 1000
    : Number(timings.brollEndSec ?? (brollStartAbs >= 0 ? Math.min(lookStartAbs, showStartAbs + 2.9) : -1));

  const hasBroll = broll?.status === "ready" && broll.path && brollStartAbs >= 0;
  const durationInFrames = Math.max(30, Math.round(durationSec * FPS));
  const graphicsFromFrame = secToFrame(graphicsStartAbs);

  const props = {
    baseVideo: joinedPath,
    durationInFrames,
    graphicsDir: framesDir,
    graphicsFrameCount: scene.frameCount,
    graphicsFromFrame,
    brollVideo: hasBroll ? broll.path : "",
    brollFromFrame: hasBroll ? secToFrame(brollStartAbs) : 0,
    brollDurationInFrames: hasBroll ? Math.max(1, secToFrame(brollEndAbs - brollStartAbs)) : 1,
    pipVideo: hasBroll ? broll.path : "",
    pipFromFrame: hasBroll ? secToFrame(lookStartAbs) : 0,
    pipDurationInFrames: hasBroll
      ? Math.max(1, secToFrame(Math.max(0.4, pleaseAbs - lookStartAbs + 0.15)))
      : 1,
    pipStartSeconds: hasBroll ? Math.max(0, brollEndAbs - brollStartAbs - 0.8) : 0,
    captions: prefs?.captions?.enabled === false ? [] : buildCaptions(phrases),
    sfx: prefs?.sfx?.enabled === false ? [] : buildSfxFromPlan(sentencePlan),
    palette: {
      accent: prefs?.palette?.accent || "#80B7FF",
      text: prefs?.palette?.text || "#FFFFFF",
      bg: prefs?.palette?.bg || "#10285E"
    }
  };

  const remotionOut = path.join(workDir, "remotion_final.mp4");
  const rendered = await renderTalkingHeadWithRemotion({
    outputPath: remotionOut,
    props,
    onProgress
  });

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.copyFileSync(remotionOut, outputPath);

  const report = {
    engine: "hyperframes+remotion",
    montageVersion: "2.1",
    hyperframes: {
      sceneId: scene.sceneId,
      compositionId: scene.compositionId,
      frameRange: scene.frameRange,
      frameCount: scene.frameCount,
      fps: scene.fps,
      framesDir,
      palette: scene.palette,
      variables: scene.variables,
      story: scene.story
    },
    remotion: {
      exportId: rendered.exportId,
      compositionId: rendered.compositionId,
      outputPath
    },
    phrasePlan: sentencePlan?.phrasePlan || [],
    events: sentencePlan?.events || [],
    semanticAnalysis: sentencePlan?.semanticAnalysis || null,
    sentenceActions: sentencePlan?.sentenceReport || [],
    coverageGaps: sentencePlan?.coverageGaps || [],
    timings: {
      ...timings,
      graphicsStartAbs,
      graphicsEndAbs,
      graphicsFromFrame,
      graphicsFrameCount: scene.frameCount,
      brollStartAbs: hasBroll ? brollStartAbs : null,
      brollEndAbs: hasBroll ? brollEndAbs : null,
      pipFrom: hasBroll ? lookStartAbs : null
    },
    workDir
  };
  fs.writeFileSync(path.join(workDir, "engine_report.json"), JSON.stringify(report, null, 2), "utf8");
  if (jobId) {
    try {
      fs.writeFileSync(
        path.join(assets.videoRoot(jobId), "engine_report.json"),
        JSON.stringify(report, null, 2),
        "utf8"
      );
      fs.writeFileSync(
        path.join(assets.videoRoot(jobId), "montage_plan_v2.json"),
        JSON.stringify({
          version: "2.1",
          semanticAnalysis: sentencePlan?.semanticAnalysis,
          phrasePlan: sentencePlan?.phrasePlan,
          events: sentencePlan?.events,
          coverageGaps: sentencePlan?.coverageGaps
        }, null, 2),
        "utf8"
      );
    } catch (e) { /* ignore */ }
  }
  return report;
}

module.exports = {
  renderWithHyperFramesAndRemotion,
  FPS
};

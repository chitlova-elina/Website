const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { root } = require("../../config");

const HF_FARM_PROJECT = path.join(root, "video", "hyperframes", "farm-mark");
const HF_V2_PROJECT = path.join(root, "video", "hyperframes", "semantic-v2");
const HF_BIN = path.join(root, "node_modules", "hyperframes", "bin", "hyperframes.mjs");

function runHf(args, { cwd, timeoutMs = 12 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [HF_BIN, ...args], {
      cwd,
      windowsHide: true,
      env: { ...process.env, HYPERFRAMES_SKIP_SKILLS: "1" }
    });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("HyperFrames: превышено время рендера."));
    }, timeoutMs);
    child.stdout.on("data", (c) => { out += c.toString(); });
    child.stderr.on("data", (c) => { err += c.toString(); });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`HyperFrames exit ${code}: ${(err || out).slice(-800)}`));
        return;
      }
      resolve({ out, err });
    });
  });
}

function countPngFrames(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir).filter((name) => /^frame_\d+\.png$/i.test(name)).length;
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (name === "node_modules" || name === ".hyperframes") continue;
    const from = path.join(src, name);
    const to = path.join(dest, name);
    const stat = fs.statSync(from);
    if (stat.isDirectory()) copyDirRecursive(from, to);
    else fs.copyFileSync(from, to);
  }
}

/**
 * Рендер semantic-v2: план v2.1 внедряется в HTML, затем PNG-sequence.
 */
async function renderSemanticV2Scene({
  outputDir,
  palette,
  plan,
  hfVars = {},
  endSec = 13.4,
  sceneId = null,
  onProgress
}) {
  fs.mkdirSync(outputDir, { recursive: true });
  for (const name of fs.readdirSync(outputDir)) {
    if (/^frame_\d+\.png$/i.test(name)) fs.unlinkSync(path.join(outputDir, name));
  }

  const id = sceneId || `hf_v2_${Date.now().toString(36)}`;
  // Проект нельзя класть внутрь outputDir: HyperFrames делает rename выходной папки.
  const workProject = path.join(path.dirname(outputDir), `hf_project_${id}`);
  if (fs.existsSync(workProject)) {
    fs.rmSync(workProject, { recursive: true, force: true });
  }
  copyDirRecursive(HF_V2_PROJECT, workProject);

  const accent = palette?.accent || "#FF997F";
  const panel = palette?.bg || palette?.panel || "#10285E";
  const ink = palette?.text || "#FFFFFF";
  const duration = Math.max(
    4,
    Number(hfVars.endSec ?? plan?.timings?.graphicsEnd ?? endSec) || 13.4
  );

  const planPayload = {
    version: plan?.version || "2.1",
    story: plan?.story || "generic",
    timings: {
      ...(plan?.timings || {}),
      ...hfVars,
      graphicsEnd: duration,
      endSec: duration
    },
    hfScenes: plan?.hfScenes || [],
    phrasePlan: plan?.phrasePlan || [],
    events: plan?.events || []
  };

  const indexPath = path.join(workProject, "index.html");
  let html = fs.readFileSync(indexPath, "utf8");
  const planJson = JSON.stringify(planPayload).replace(/</g, "\\u003c");
  if (!html.includes("/*__PLAN__*/")) {
    throw new Error("semantic-v2: в index.html нет маркера /*__PLAN__*/");
  }
  html = html.replace("/*__PLAN__*/null", planJson);
  // duration attribute + variable default
  html = html.replace(
    /data-duration="[^"]*"/,
    `data-duration="${duration}"`
  );
  fs.writeFileSync(indexPath, html, "utf8");

  const varsPath = path.join(outputDir, "variables.json");
  const variables = {
    accent,
    panel,
    ink,
    endSec: duration,
    ...(hfVars || {})
  };
  fs.writeFileSync(varsPath, JSON.stringify(variables, null, 2), "utf8");
  fs.writeFileSync(path.join(outputDir, "montage_plan.json"), JSON.stringify(planPayload, null, 2), "utf8");

  if (typeof onProgress === "function") {
    onProgress({ progress: 70, stage: `HyperFrames v2 · сцена ${id}` });
  }

  await runHf([
    "render",
    "--format", "png-sequence",
    "--fps", "30",
    "--output", outputDir,
    "--variables-file", varsPath,
    "--quiet"
  ], { cwd: workProject });

  const frameCount = countPngFrames(outputDir);
  if (frameCount < 20) {
    throw new Error("HyperFrames v2 вернула слишком мало кадров.");
  }

  const meta = {
    sceneId: id,
    compositionId: "semantic-v2",
    project: workProject,
    outputDir,
    frameCount,
    fps: 30,
    durationSec: duration,
    frameRange: [1, frameCount],
    sampleFrame: path.join(outputDir, "frame_000001.png"),
    palette: { accent, panel, ink },
    variablesFile: varsPath,
    variables,
    montageVersion: "2.1",
    story: planPayload.story
  };
  fs.writeFileSync(path.join(outputDir, "scene.json"), JSON.stringify(meta, null, 2), "utf8");
  return meta;
}

/**
 * Legacy farm-mark (оставлен для сравнения / отката).
 */
async function renderFarmMarkScene({
  outputDir,
  palette,
  hfVars = {},
  endSec = 13.4,
  sceneId = null,
  onProgress
}) {
  fs.mkdirSync(outputDir, { recursive: true });
  for (const name of fs.readdirSync(outputDir)) {
    if (/^frame_\d+\.png$/i.test(name)) fs.unlinkSync(path.join(outputDir, name));
  }

  const id = sceneId || `hf_farm_${Date.now().toString(36)}`;
  const varsPath = path.join(outputDir, "variables.json");
  const accent = palette?.accent || "#FF997F";
  const panel = palette?.bg || palette?.panel || "#10285E";
  const ink = palette?.text || "#FFFFFF";
  const duration = Math.max(4, Number(hfVars.endSec ?? endSec) || 13.4);

  const variables = {
    accent,
    panel,
    ink,
    greetSec: Number(hfVars.greetSec ?? 0.55),
    leadSec: Number(hfVars.leadSec ?? 1.8),
    reportSec: Number(hfVars.reportSec ?? 3.3),
    farmSec: Number(hfVars.farmSec ?? 4.2),
    gotSec: Number(hfVars.gotSec ?? 5.3),
    todaySec: Number(hfVars.todaySec ?? 5.9),
    neuSec: Number(hfVars.neuSec ?? 6.85),
    cowsSec: Number(hfVars.cowsSec ?? 7.15),
    wantSec: Number(hfVars.wantSec ?? 7.9),
    showSec: Number(hfVars.showSec ?? 8.6),
    tellSec: Number(hfVars.tellSec ?? 9.65),
    workSec: Number(hfVars.workSec ?? 10.4),
    lookSec: Number(hfVars.lookSec ?? 11.7),
    pleaseSec: Number(hfVars.pleaseSec ?? 12.5),
    endSec: duration
  };
  fs.writeFileSync(varsPath, JSON.stringify(variables, null, 2), "utf8");

  if (typeof onProgress === "function") {
    onProgress({ progress: 70, stage: `HyperFrames · сцена ${id}` });
  }

  await runHf([
    "render",
    "--format", "png-sequence",
    "--fps", "30",
    "--output", outputDir,
    "--variables-file", varsPath,
    "--quiet"
  ], { cwd: HF_FARM_PROJECT });

  const frameCount = countPngFrames(outputDir);
  if (frameCount < 20) {
    throw new Error("HyperFrames вернула слишком мало кадров.");
  }

  const meta = {
    sceneId: id,
    compositionId: "farm-mark",
    project: HF_FARM_PROJECT,
    outputDir,
    frameCount,
    fps: 30,
    durationSec: duration,
    frameRange: [1, frameCount],
    sampleFrame: path.join(outputDir, "frame_000001.png"),
    palette: { accent, panel, ink },
    variablesFile: varsPath,
    variables
  };
  fs.writeFileSync(path.join(outputDir, "scene.json"), JSON.stringify(meta, null, 2), "utf8");
  return meta;
}

module.exports = {
  HF_PROJECT: HF_V2_PROJECT,
  HF_FARM_PROJECT,
  HF_V2_PROJECT,
  renderSemanticV2Scene,
  renderFarmMarkScene,
  countPngFrames
};

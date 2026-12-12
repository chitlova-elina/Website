#!/usr/bin/env node
/**
 * Локальная приёмка монтажного скилла без платной генерации Runway.
 * B-roll = готовый локальный MP4/MOV (как будто уже скачан из Runway).
 *
 *   set BROLL_FIXTURE=path\to\ready.mp4
 *   node scripts/smoke-montage-fixture.js
 */
const fs = require("fs");
const path = require("path");
const { root } = require("../lib/config");
const { assertTalkingHeadSkillPresent } = require("../lib/video/skill");
const { produceTalkingHead } = require("../lib/video/talkingHead");
const { probeDurationSec } = require("../lib/render");

async function main() {
  const skill = assertTalkingHeadSkillPresent();
  const jobDir = path.join(root, "data", "media", "videos", "vjob_a95984cd1d3bb18f");
  const talkClip = path.join(jobDir, "clip_0.MOV");
  const fixtureDefault = path.join(root, "data", "media", "fixtures", "broll_action.mp4");
  const fixtureEnv = process.env.BROLL_FIXTURE || "";
  const fixtureCandidate = fixtureEnv
    ? (path.isAbsolute(fixtureEnv) ? fixtureEnv : path.join(root, fixtureEnv))
    : fixtureDefault;
  const fixture = fs.existsSync(fixtureCandidate) ? fixtureCandidate : fixtureDefault;

  if (!fs.existsSync(talkClip)) throw new Error(`Нет клипа спикера: ${talkClip}`);
  if (!fs.existsSync(fixture)) throw new Error(`Нет fixture B-roll: ${fixture}`);

  process.env.BROLL_FIXTURE = fixture;

  const outDir = path.join(root, "data", "media", "videos", "vjob_smoke_fixture");
  fs.mkdirSync(outDir, { recursive: true });
  const outputPath = path.join(outDir, `final_smoke_${Date.now()}.mp4`);

  console.log(JSON.stringify({
    stage: "start",
    skillVersion: skill.version,
    talkClip,
    brollFixture: fixture,
    paidRunway: false
  }, null, 2));

  const produced = await produceTalkingHead({
    clips: [talkClip],
    outputPath,
    editNotes: "спокойно, крупные субтитры",
    title: "Smoke fixture B-roll",
    phrases: null,
    mode: "full",
    remake: false,
    previousPreferences: null,
    palette: { mode: "cobalt" },
    jobId: "vjob_smoke_fixture",
    onProgress: ({ progress, stage }) => {
      console.log(`[${String(progress).padStart(3, " ")}%] ${stage}`);
    }
  });

  const duration = await probeDurationSec(produced.outputPath);
  const report = {
    ok: true,
    outputPath: produced.outputPath,
    durationSec: duration,
    skillVersion: produced.skillVersion,
    montageVersion: produced.montageVersion,
    planSource: produced.skillPlan?.source || null,
    planNotes: produced.skillPlan?.notes || "",
    subtitleCount: (produced.subtitleSegments || []).length,
    graphicCount: (produced.graphicEvents || []).length,
    graphics: produced.graphicEvents || [],
    captions: produced.preferences?.captions || null,
    broll: produced.broll
      ? {
          status: produced.broll.status,
          sourceKind: produced.broll.sourceKind,
          taskId: produced.broll.taskId,
          startMs: produced.broll.startMs,
          endMs: produced.broll.endMs,
          subject: produced.broll.subject || ""
        }
      : null,
    palette: produced.preferences?.palette || null,
    publicHint: "/media/videos/vjob_smoke_fixture/" + path.basename(produced.outputPath)
  };
  fs.writeFileSync(
    path.join(outDir, "last_smoke_plan.json"),
    JSON.stringify({ ...report, skillPlan: produced.skillPlan || null }, null, 2),
    "utf8"
  );
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    message: String(error.message || error).slice(0, 500)
  }, null, 2));
  process.exitCode = 1;
});

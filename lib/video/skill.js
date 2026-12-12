const fs = require("fs");
const path = require("path");
const { root } = require("../config");

const SKILL_REL = path.join("skills", "edit-talking-head-reels", "SKILL.md");
const SKILL_PATH = path.join(root, SKILL_REL);

let cached = null;

function getTalkingHeadSkillPath() {
  return SKILL_PATH;
}

function loadTalkingHeadSkill() {
  if (!fs.existsSync(SKILL_PATH)) {
    const error = new Error(
      `Монтажный скилл не найден: ${SKILL_REL}. Положите SKILL.md в skills/edit-talking-head-reels/.`
    );
    error.code = "SKILL_MISSING";
    throw error;
  }
  const stat = fs.statSync(SKILL_PATH);
  if (cached && cached.mtimeMs === stat.mtimeMs) return cached;
  const text = fs.readFileSync(SKILL_PATH, "utf8");
  if (!String(text).trim()) {
    const error = new Error(`Монтажный скилл пуст: ${SKILL_REL}`);
    error.code = "SKILL_EMPTY";
    throw error;
  }
  const hash = require("crypto").createHash("sha1").update(text).digest("hex").slice(0, 12);
  cached = { text, path: SKILL_PATH, version: hash, relative: SKILL_REL, mtimeMs: stat.mtimeMs };
  return cached;
}

function assertTalkingHeadSkillPresent() {
  return loadTalkingHeadSkill();
}

module.exports = {
  SKILL_REL,
  getTalkingHeadSkillPath,
  loadTalkingHeadSkill,
  assertTalkingHeadSkillPresent
};

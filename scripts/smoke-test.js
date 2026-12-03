const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { renderPhotoReel, ffmpegPath } = require("../lib/render");
const { config } = require("../lib/config");

function run(bin, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true });
    let err = "";
    child.stderr.on("data", (d) => { err += d.toString(); });
    child.on("close", (code) => code === 0 ? resolve() : reject(new Error(err.slice(-300))));
  });
}

async function main() {
  const base = "http://127.0.0.1:8756";
  const home = await fetch(base + "/");
  if (!home.ok) throw new Error("home failed");

  const strategy = await fetch(base + "/api/strategy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brief: { name: "Лампа", niche: "бьюти", offer: "стрижка", audience: "рядом" }
    })
  }).then((r) => r.json());
  if (!strategy.strategy?.business) throw new Error("strategy failed: " + JSON.stringify(strategy));

  const plan = await fetch(base + "/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brief: { name: "Лампа" }, strategy: strategy.strategy, free: true })
  }).then((r) => r.json());
  if (!plan.plan?.length) throw new Error("plan failed");

  const auth = await fetch(base + "/api/auth/request-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "test@example.com" })
  }).then((r) => r.json());
  if (!auth.ok || !auth.devCode) throw new Error("auth code failed");

  const photo = path.join(config.dataPath, "tmp", "smoke.png");
  fs.mkdirSync(path.dirname(photo), { recursive: true });
  await run(ffmpegPath(), [
    "-y",
    "-f", "lavfi",
    "-i", "color=c=0x334155:s=640x800:d=1",
    "-frames:v", "1",
    photo
  ]);
  const out = path.join(config.storagePath, "smoke-reel.mp4");
  await renderPhotoReel({ photos: [photo, photo], title: "Тест", outputPath: out });
  if (!fs.existsSync(out) || fs.statSync(out).size < 1000) throw new Error("mp4 not created");

  const gen = await fetch(base + "/api/materials/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brief: { name: "Лампа", niche: "бьюти", offer: "стрижка" },
      strategy: strategy.strategy,
      plan: [
        { topic: "Пост", format: "post", thesis: "Факт", cta: "Написать" },
        { topic: "Карусель", format: "carousel", thesis: "Шаги", cta: "Сохранить" },
        { topic: "Рилс", format: "reel", thesis: "Показать", cta: "Связаться", reelType: "photos" }
      ],
      files: []
    })
  }).then((r) => r.json());
  if (!gen.jobs?.length) throw new Error("generate failed " + JSON.stringify(gen));

  console.log("SMOKE_OK", {
    strategyDemo: !!strategy.strategy.demo,
    planCount: plan.plan.length,
    mp4Bytes: fs.statSync(out).size,
    jobs: gen.jobs.length,
    authDev: true
  });
}

main().catch((error) => {
  console.error("SMOKE_FAIL", error);
  process.exit(1);
});

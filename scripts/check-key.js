const fs = require("fs");
const raw = fs.readFileSync("ai.local.json", "utf8");
console.log("bytes", Buffer.byteLength(raw));
try {
  const j = JSON.parse(raw);
  const k = String(j.apiKey || "").trim();
  console.log("empty", k.length === 0);
  console.log("len", k.length);
  console.log("looksLikeKey", /^sk-/.test(k));
  console.log("keys", Object.keys(j).join(","));
} catch (error) {
  console.log("parseError", error.message);
}

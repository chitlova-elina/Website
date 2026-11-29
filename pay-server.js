const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = __dirname;
const port = 8756;
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8"
};

function readKeys() {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, "yookassa.local.json"), "utf8"));
  } catch (error) {
    return {};
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function createSbp(res) {
  const keys = readKeys();
  const shopId = String(keys.shopId || "").trim();
  const secretKey = String(keys.secretKey || "").trim();
  const sum = String(keys.sum || "").trim().replace(",", ".");
  const title = String(keys.title || "Ведение соцсетей, 1 месяц");
  if (!shopId || !secretKey || !/^\d+(\.\d{1,2})?$/.test(sum)) {
    sendJson(res, 400, {
      message: "В yookassa.local.json нужны shopId, secretKey и сумма месяца. Их берут в кабинете ЮKassa."
    });
    return;
  }
  const value = Number(sum).toFixed(2);
  const response = await fetch("https://api.yookassa.ru/v3/payments", {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(shopId + ":" + secretKey).toString("base64"),
      "Idempotence-Key": crypto.randomUUID(),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount: { value, currency: "RUB" },
      payment_method_data: { type: "sbp" },
      confirmation: {
        type: "redirect",
        return_url: "http://127.0.0.1:" + port + "/tarif.html"
      },
      capture: true,
      description: title
    })
  });
  const data = await response.json();
  const url = data.confirmation && data.confirmation.confirmation_url;
  if (!response.ok || !url) {
    sendJson(res, 502, {
      message: "ЮKassa не открыла СБП. Проверьте номер магазина, секретный ключ и что способ СБП включён в магазине."
    });
    return;
  }
  sendJson(res, 200, { url });
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  if (req.method === "POST" && urlPath === "/api/sbp") {
    createSbp(res).catch(() => {
      sendJson(res, 502, { message: "Не удалось связаться с ЮKassa." });
    });
    return;
  }
  if (urlPath === "/yookassa.local.json") {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const file = path.join(root, rel);
  if (!file.startsWith(root)) {
    res.writeHead(403);
    res.end();
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

server.listen(port, "127.0.0.1");

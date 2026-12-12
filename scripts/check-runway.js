#!/usr/bin/env node
/**
 * Диагностика Runway без платных задач генерации.
 * Ключ читается так же, как у обработчика монтажа:
 *   .env  или  ai.local.json
 * Переменные: RUNWAYML_API_SECRET (предпочтительно) или RUNWAY_API_KEY
 */
const { config } = require("../lib/config");
const runway = require("../lib/video/runway");

async function main() {
  const key = config.video.runwayApiKey;
  if (!key) {
    console.log(JSON.stringify({
      ok: false,
      code: "NO_KEY",
      message: "Ключ не найден. Вставьте RUNWAYML_API_SECRET в файл .env или runwayApiKey в ai.local.json, затем перезапустите сервер."
    }, null, 2));
    process.exitCode = 2;
    return;
  }
  try {
    const result = await runway.checkOrganizationAccess();
    const balance = result.creditBalance ?? result.organization?.creditBalance ?? null;
    const noCredits = balance === 0 || balance === "0";
    console.log(JSON.stringify({
      ok: !noCredits,
      code: noCredits ? "NO_CREDITS" : "OK",
      message: noCredits
        ? "Ключ принят, но creditBalance = 0. Пополните баланс Runway, иначе B-roll не сгенерируется."
        : "Подключение к Runway успешно. Платные задачи не создавались.",
      creditBalance: balance
    }, null, 2));
    if (noCredits) process.exitCode = 3;
  } catch (error) {
    const status = Number(error.status) || 0;
    const code = status === 401 || status === 403
      ? "AUTH"
      : /network|fetch|ENOTFOUND|ECONN/i.test(String(error.message || ""))
        ? "NETWORK"
        : /credit|balance|billing/i.test(String(error.message || ""))
          ? "NO_CREDITS"
          : "ERROR";
    console.log(JSON.stringify({
      ok: false,
      code,
      status: status || undefined,
      message: String(error.message || error).slice(0, 400)
    }, null, 2));
    process.exitCode = 1;
  }
}

main();

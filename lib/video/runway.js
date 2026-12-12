const fs = require("fs");
const { config } = require("../config");

function headers() {
  return {
    Authorization: `Bearer ${config.video.runwayApiKey}`,
    "Content-Type": "application/json",
    "X-Runway-Version": "2024-11-06"
  };
}

async function checkOrganizationAccess() {
  if (!config.video.runwayApiKey) {
    const error = new Error("Не задан RUNWAYML_API_SECRET (или RUNWAY_API_KEY).");
    error.status = 0;
    throw error;
  }
  // Бесплатная проверка доступа: organization.retrieve без создания задач
  const response = await fetch(`${config.video.runwayBaseUrl}/organization`, {
    method: "GET",
    headers: headers()
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      (data.error || data.message || `Runway organization: HTTP ${response.status}`).toString().slice(0, 400)
    );
    error.status = response.status;
    throw error;
  }
  return {
    organization: data.name || data.id || data.organization || data,
    creditBalance: data.creditBalance ?? data.credits ?? data.balance ?? null,
    raw: data
  };
}

async function createGeneration(input) {
  if (!config.video.runwayApiKey) {
    throw new Error("Видеогенерация недоступна: не задан RUNWAYML_API_SECRET.");
  }
  const body = {
    model: input.model || config.video.runwayModel,
    promptText: input.prompt || "",
    promptImage: input.imageDataUri || input.imageUrl,
    ratio: input.ratio || "720:1280",
    duration: Math.min(Math.max(Number(input.duration) || 5, 2), 10)
  };
  const response = await fetch(`${config.video.runwayBaseUrl}/image_to_video`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((data.error || data.message || "Runway не принял задачу.").toString().slice(0, 400));
  }
  return { taskId: data.id || data.taskId, raw: data };
}

async function getTask(taskId) {
  const response = await fetch(`${config.video.runwayBaseUrl}/tasks/${encodeURIComponent(taskId)}`, {
    headers: headers()
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((data.error || data.message || "Не удалось получить статус Runway.").toString().slice(0, 400));
  }
  const normalized = String(data.status || "").toLowerCase();
  return {
    status: normalized,
    done: ["succeeded", "completed", "success"].includes(normalized),
    failed: ["failed", "cancelled", "canceled", "error"].includes(normalized),
    outputUrl: Array.isArray(data.output) ? data.output[0] : (data.output?.[0] || data.outputUrl || ""),
    raw: data
  };
}

async function downloadResult(taskId, outputPath) {
  const task = await getTask(taskId);
  if (!task.done || !task.outputUrl) {
    throw new Error("Результат Runway ещё не готов.");
  }
  const response = await fetch(task.outputUrl);
  if (!response.ok) throw new Error("Не удалось скачать видео из Runway.");
  const buffer = Buffer.from(await response.arrayBuffer());
  fs.mkdirSync(require("path").dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, buffer);
  return { path: outputPath, bytes: buffer.length };
}

async function cancelTask(taskId) {
  try {
    await fetch(`${config.video.runwayBaseUrl}/tasks/${encodeURIComponent(taskId)}`, {
      method: "DELETE",
      headers: headers()
    });
  } catch (error) {
    /* ignore cancel errors */
  }
  return { ok: true };
}

module.exports = {
  name: "runway",
  checkOrganizationAccess,
  createGeneration,
  getTask,
  downloadResult,
  cancelTask
};

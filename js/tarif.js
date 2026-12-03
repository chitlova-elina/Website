const setup = document.querySelector("#pay-setup");

function showPayMessage(text) {
  if (!setup) return;
  setup.hidden = false;
  setup.textContent = text;
}

document.querySelector("#buy-once")?.addEventListener("click", async () => {
  showPayMessage("Проверяем оплату…");
  try {
    const data = await api("/api/payments/week", {
      method: "POST",
      body: JSON.stringify({ mode: "once" })
    });
    if (data.url) {
      location.href = data.url;
      return;
    }
    showPayMessage(data.message || "Покупка пока недоступна.");
  } catch (error) {
    showPayMessage(error.message || "Касса не настроена. Заполните ЮKassa в настройках сервера и включите PAYMENTS_ENABLED.");
  }
});

document.querySelector("#buy-renew")?.addEventListener("click", async () => {
  showPayMessage("Проверяем автопродление…");
  try {
    const data = await api("/api/payments/week", {
      method: "POST",
      body: JSON.stringify({ mode: "renew" })
    });
    if (data.url) {
      location.href = data.url;
      return;
    }
    showPayMessage(data.message || "Автопродление пока недоступно.");
  } catch (error) {
    showPayMessage(error.message || "Автопродление выключено по умолчанию. Его нужно отдельно включить после настройки кассы.");
  }
});

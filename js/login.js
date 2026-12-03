const form = document.querySelector("#login-form");
const note = document.querySelector("#login-note");
const codeBox = document.querySelector("#code-box");
const submit = document.querySelector("#login-submit");
let stage = "email";

function showNote(text) {
  note.hidden = false;
  note.textContent = text;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = document.querySelector("#email").value.trim();
  if (!email) return showNote("Укажите почту.");
  submit.disabled = true;
  try {
    if (stage === "email") {
      const data = await api("/api/auth/request-code", {
        method: "POST",
        body: JSON.stringify({ email })
      });
      codeBox.hidden = false;
      stage = "code";
      submit.textContent = "Подтвердить и войти";
      showNote(data.message || "Если почта настроена, код уже отправлен.");
      if (data.devCode) showNote((data.message || "") + " Код для локальной разработки: " + data.devCode);
    } else {
      const code = document.querySelector("#code").value.trim();
      const password = document.querySelector("#password").value;
      if (!code || password.length < 8) {
        submit.disabled = false;
        return showNote("Нужны код и пароль не короче 8 символов.");
      }
      await api("/api/auth/verify", {
        method: "POST",
        body: JSON.stringify({ email, code, password })
      });
      location.href = "cabinet.html";
      return;
    }
  } catch (error) {
    showNote(error.message);
  }
  submit.disabled = false;
});

document.querySelector("#logout-btn")?.addEventListener("click", async () => {
  try {
    await api("/api/auth/logout", { method: "POST", body: "{}" });
    showNote("Сессия завершена.");
  } catch (error) {
    showNote(error.message);
  }
});

const crypto = require("crypto");
const { config } = require("./config");
const { withDb, id, getSession } = require("./store");

function hashPassword(password, salt) {
  const usedSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), usedSalt, 64).toString("hex");
  return { salt: usedSalt, hash };
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  return Object.fromEntries(
    header.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
      const index = part.indexOf("=");
      if (index < 0) return [part, ""];
      return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
    })
  );
}

function setSessionCookie(res, token) {
  const secure = config.publicBaseUrl.startsWith("https") ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `nedelya_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${secure}`
  );
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", "nedelya_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
}

function currentUser(req) {
  const cookies = parseCookies(req);
  return getSession(cookies.nedelya_session);
}

function requestCode(email) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { ok: false, message: "Укажите корректную почту." };
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const hashed = hashPassword(code);
  const smtpReady = !!(config.smtp.host && config.smtp.from);
  let devCode = "";
  withDb((db) => {
    db.challenges = db.challenges.filter((item) => item.email !== normalized);
    const challenge = {
      id: id("chal"),
      email: normalized,
      salt: hashed.salt,
      hash: hashed.hash,
      attempts: 0,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString()
    };
    if (config.devAuthCodes && !smtpReady) {
      challenge.devCode = code;
      devCode = code;
    }
    db.challenges.push(challenge);
  });
  if (!smtpReady) {
    if (!config.devAuthCodes) {
      return {
        ok: false,
        message: "Почта не настроена. Нельзя обещать отправку письма. Включите DEV_AUTH_CODES для локальной проверки или заполните SMTP."
      };
    }
    return {
      ok: true,
      message: "Письмо не отправлялось: SMTP не настроен. Локальный код показан только в режиме разработки.",
      devCode
    };
  }
  return { ok: true, message: "Если почта настроена верно, код отправлен." };
}

function verifyCode(email, code, password) {
  const normalized = String(email || "").trim().toLowerCase();
  if (String(password || "").length < 8) {
    return { ok: false, message: "Пароль должен быть не короче 8 символов." };
  }
  return withDb((db) => {
    const challenge = db.challenges.find((item) => item.email === normalized);
    if (!challenge) return { ok: false, message: "Сначала запросите код." };
    if (new Date(challenge.expiresAt) <= new Date()) return { ok: false, message: "Срок кода истёк. Запросите новый." };
    if (challenge.attempts >= 5) return { ok: false, message: "Слишком много попыток. Запросите новый код." };
    challenge.attempts += 1;
    const check = hashPassword(code, challenge.salt);
    if (check.hash !== challenge.hash) return { ok: false, message: "Неверный код." };
    let user = db.users.find((item) => item.email === normalized);
    const passwordData = hashPassword(password);
    if (!user) {
      user = {
        id: id("user"),
        email: normalized,
        passwordHash: passwordData.hash,
        passwordSalt: passwordData.salt,
        role: "user",
        freeUsed: 0,
        weekRemaining: 0,
        pack: "none",
        renew: false,
        createdAt: new Date().toISOString()
      };
      db.users.push(user);
    } else {
      user.passwordHash = passwordData.hash;
      user.passwordSalt = passwordData.salt;
    }
    db.challenges = db.challenges.filter((item) => item.email !== normalized);
    const token = crypto.randomBytes(24).toString("hex");
    db.sessions = db.sessions.filter((item) => item.userId !== user.id);
    db.sessions.push({
      id: id("sess"),
      userId: user.id,
      token,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    });
    return { ok: true, token, user: { id: user.id, email: user.email } };
  });
}

function logout(token) {
  withDb((db) => {
    db.sessions = db.sessions.filter((item) => item.token !== token);
  });
}

module.exports = {
  currentUser,
  setSessionCookie,
  clearSessionCookie,
  parseCookies,
  requestCode,
  verifyCode,
  logout,
  hashPassword
};

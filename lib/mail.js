const nodemailer = require("nodemailer");
const { config } = require("./config");

function isConfigured() {
  return !!(config.smtp.host && config.smtp.from);
}

function createTransport() {
  const options = {
    host: config.smtp.host,
    port: config.smtp.port || 587,
    secure: Number(config.smtp.port) === 465
  };
  if (config.smtp.user) {
    options.auth = {
      user: config.smtp.user,
      pass: config.smtp.password
    };
  }
  return nodemailer.createTransport(options);
}

async function sendAuthCode(email, code) {
  if (!isConfigured()) {
    throw new Error("SMTP не настроен.");
  }
  const transport = createTransport();
  await transport.sendMail({
    from: config.smtp.from,
    to: email,
    subject: "Код входа в «Неделя»",
    text:
      "Ваш код для входа в сервис «Неделя»: " +
      code +
      "\n\nКод действует 10 минут. Если вы не запрашивали вход, просто проигнорируйте письмо.\n",
    html:
      "<p>Ваш код для входа в сервис <strong>Неделя</strong>:</p>" +
      "<p style=\"font-size:28px;letter-spacing:0.2em;font-weight:700\">" +
      code +
      "</p>" +
      "<p>Код действует 10 минут. Если вы не запрашивали вход, просто проигнорируйте письмо.</p>"
  });
}

module.exports = {
  isConfigured,
  sendAuthCode
};

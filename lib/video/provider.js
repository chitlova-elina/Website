const { config } = require("../config");
const runway = require("./runway");
const { isVideoProviderReady } = require("./models");

function getProvider() {
  if (!isVideoProviderReady()) return null;
  return runway;
}

function unavailableMessage() {
  if (!config.video.enabled) return "Видеогенерация выключена (VIDEO_ENABLED=false).";
  if (!config.video.runwayApiKey) return "Видеогенерация недоступна: подключите RUNWAYML_API_SECRET на сервере.";
  return "Видеогенерация недоступна.";
}

module.exports = {
  getProvider,
  unavailableMessage
};

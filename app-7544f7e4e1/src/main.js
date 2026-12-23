import { Game } from "@/game/game.js";
import { PlayerError, t } from "@/i18n/words.js";

const pick =                        (id        )    => document.getElementById(id)     ;

function fail(error         )       {
  console.error(error);
  const label = pick("progress-label");
  pick("progress").hidden = true;
  label.textContent = error instanceof PlayerError ? error.message : t().screen.startFailed;
}

try {
  const game = new Game(pick("view"), pick("hud"), pick("camera"), pick("camera-dock"));
  // Chỉ mở cổng kiểm thử khi địa chỉ có ?debug.
  if (new URLSearchParams(location.search).has("debug")) Object.assign(window, { skyrift: game });
  await game.load();
} catch (error) {
  fail(error);
}

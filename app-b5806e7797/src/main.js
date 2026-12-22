import { Game } from "@/game/game.js";

const pick =                        (id        )    => document.getElementById(id)     ;

function fail(error         )       {
  console.error(error);
  const label = pick("progress-label");
  pick("progress").hidden = true;
  label.textContent = error instanceof Error ? error.message : "Không khởi động được trò chơi.";
}

try {
  const game = new Game(pick("view"), pick("hud"), pick("camera"), pick("camera-dock"));
  // Chỉ mở cổng kiểm thử khi địa chỉ có ?debug.
  if (new URLSearchParams(location.search).has("debug")) Object.assign(window, { skyrift: game });
  await game.load();
} catch (error) {
  fail(error);
}

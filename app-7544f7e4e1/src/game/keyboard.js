// Điều khiển bằng bàn phím, dùng khi không có camera.
import { damp } from "@/engine/math.js";
                                                   

export class Keyboard {
                   held = new Set        ();
          steer = 0;
          lift = 0;
  /** Bên đổ cánh gần nhất, dùng khi người chơi nhấn Shift mà không giữ phím rẽ. */
          side = 1;
  onPress                         = () => {};

  constructor() {
    window.addEventListener("keydown", (event) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      this.held.add(event.code);
      this.onPress(event.code);
    });
    window.addEventListener("keyup", (event) => this.held.delete(event.code));
    window.addEventListener("blur", () => this.held.clear());
  }

          down(...codes          )          {
    return codes.some((code) => this.held.has(code));
  }

  read(dt        )                               {
    const steer = Number(this.down("ArrowRight", "KeyD")) - Number(this.down("ArrowLeft", "KeyA"));
    const lift = Number(this.down("ArrowUp", "KeyW")) - Number(this.down("ArrowDown", "KeyS"));
    if (steer !== 0) this.side = steer;
    const knife = this.down("ShiftLeft", "ShiftRight") ? this.side : 0;
    // Dựng cánh luôn kéo tàu về bên đổ cánh, giống như khi nghiêng hai tay thật gắt.
    const wanted = steer !== 0 ? steer : knife;
    this.steer = damp(this.steer, wanted, wanted === 0 ? 11 : 8, dt);
    this.lift = damp(this.lift, lift, 6, dt);
    return {
      steer: Math.abs(this.steer) < 0.01 ? 0 : this.steer, lift: Math.abs(this.lift) < 0.01 ? 0 : this.lift, knife,
      boost: this.down("Space"), airbrake: Number(this.down("KeyE")) - Number(this.down("KeyQ")),
    };
  }
}

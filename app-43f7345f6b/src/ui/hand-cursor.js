// Con trỏ điều khiển menu bằng tay: giữ tay trên nút để chọn, hoặc chụm ngón để chọn ngay.
import { clamp, damp } from "@/engine/math.js";
                                                     
import { INK,          } from "@/ui/draw.js";

const DWELL_SECONDS = 1.1;

export class HandCursor {
          x = 0;
          y = 0;
          shown = 0;
          dwell = 0;
          cooldown = 0.8;
          target                           = null;

  reset()       {
    this.dwell = 0;
    this.cooldown = 0.8;
    this.setTarget(null);
  }

  update(pen     , left           , right           , dt        )       {
    const hand = right.present ? right : left.present ? left : null;
    this.shown = damp(this.shown, hand ? 1 : 0, 10, dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (hand) {
      // Vùng tay di chuyển nhỏ hơn khung hình để không phải với tới mép camera.
      const x = clamp(0.5 + (hand.palm.x - (hand === right ? 0.64 : 0.36)) * 2.1, 0.01, 0.99) * pen.width;
      const y = clamp(0.5 + (hand.palm.y - 0.52) * 2.1, 0.01, 0.99) * pen.height;
      this.x = damp(this.x, x, 16, dt);
      this.y = damp(this.y, y, 16, dt);
      const under = document.elementFromPoint(this.x, this.y)?.closest                   ("button:not([data-no-aim])") ?? null;
      this.setTarget(under);
      if (under && this.cooldown <= 0) {
        this.dwell += dt / DWELL_SECONDS;
        if (this.dwell >= 1 || (hand.pinch && this.dwell > 0.12)) {
          this.cooldown = 1.2;
          this.dwell = 0;
          under.click();
        }
      } else this.dwell = 0;
    } else {
      this.setTarget(null);
      this.dwell = 0;
    }
    this.draw(pen);
  }

          setTarget(next                          )       {
    if (next === this.target) return;
    this.target?.classList.remove("aimed");
    next?.classList.add("aimed");
    this.target = next;
    this.dwell = 0;
  }

          draw(pen     )       {
    if (this.shown < 0.03) return;
    const { c } = pen;
    const k = pen.unit;
    pen.stroke(() => c.arc(this.x, this.y, 24 * k, 0, 7), INK.cyan, 0.55 * this.shown, 1.4 * k);
    pen.fill(() => c.arc(this.x, this.y, 4 * k, 0, 7), INK.ice, this.shown);
    if (this.dwell > 0) pen.stroke(() => c.arc(this.x, this.y, 24 * k, -Math.PI / 2, -Math.PI / 2 + this.dwell * Math.PI * 2), INK.pink, this.shown, 4 * k);
  }
}

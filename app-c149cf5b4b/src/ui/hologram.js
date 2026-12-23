// Bàn điều khiển hologram: vẽ lại hai bàn tay, vô lăng ánh sáng và các cần điều khiển phản ứng theo cử động.
import { clamp, damp, lerp, saturate } from "@/engine/math.js";
import { SLING_MIN } from "@/game/ship.js";
                                                     
import { BONES,            } from "@/hands/types.js";
import { FONT_NUMBER, INK,           Pen } from "@/ui/draw.js";
import { poseJoint } from "@/ui/hand-glyph.js";

const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

                                
                                                                 
                
                  
                   
                   
                 
                
               
                                                                      
                
               
                 
                                                       
                   
                                              
                 
                    
                 
               
                
                   
                      
                  
                                                                                         
                    
                                                                                
                 
 

                
            
            
                
               
                
 

export class Hologram {
                   left       = { x: 0, y: 0, close: 0, glow: 0, shown: 0 };
                   right       = { x: 0, y: 0, close: 0, glow: 0, shown: 0 };
          steer = 0;
          lift = 0;
  /** Góc vô lăng khi mô phỏng tay từ bàn phím. */
          angle = 0;
          clock = 0;
          speed = 0;
  /** Độ hiện của cả bàn điều khiển, 0 tới 1. */
  visible = 0;

  draw(pen     , input               , dt        , wanted        )       {
    this.clock += dt;
    this.visible = damp(this.visible, wanted, 5, dt);
    if (this.visible < 0.01) return;
    this.steer = damp(this.steer, input.steer, 18, dt);
    this.lift = damp(this.lift, input.lift, 14, dt);
    this.speed = damp(this.speed, input.speed, 14, dt);
    this.angle = damp(this.angle, input.knife !== 0 ? input.knife * 1.3 : this.steer * 0.5, 13, dt);
    this.follow(pen, this.left, input.left, input, -1, input.boost || input.airbrake < 0, dt);
    this.follow(pen, this.right, input.right, input, 1, input.boost || input.airbrake > 0, dt);

    const { c } = pen;
    c.save();
    // Hologram nhấp nháy rất nhẹ như ảnh chiếu.
    c.globalAlpha = this.visible * (0.95 + 0.05 * Math.sin(this.clock * 47) * Math.sin(this.clock * 13));
    this.drawDesk(pen, input);
    this.drawYoke(pen, input);
    this.drawHand(pen, input, input.left, this.left, -1);
    this.drawHand(pen, input, input.right, this.right, 1);
    if (input.attitude) this.drawAttitude(pen, input);
    c.restore();
  }

  /** Vị trí hologram của tay: dùng toạ độ camera nếu có, nếu không thì suy từ lệnh lái. */
          follow(pen     , grip      , hand           , input               , side        , closed         , dt        )       {
    const live = input.live && hand.present;
    const x = live ? hand.palm.x : 0.5 + side * 0.235 * Math.cos(this.angle);
    const y = live ? hand.palm.y - input.neutralY : side * Math.sin(this.angle) * 0.25 - this.lift * 0.13;
    const tx = pen.width * (0.5 + (x - 0.5) * 1.22);
    const ty = pen.height * clamp(0.68 + y * 0.95, 0.16, 0.92);
    if (grip.shown < 0.02) {
      grip.x = tx;
      grip.y = ty;
    }
    grip.x = damp(grip.x, tx, 26, dt);
    grip.y = damp(grip.y, ty, 26, dt);
    grip.close = damp(grip.close, live ? 1 - hand.openness : closed ? 1 : 0, 18, dt);
    grip.glow = damp(grip.glow, closed ? 1 : 0, 14, dt);
    grip.shown = damp(grip.shown, input.live ? (hand.present ? 1 : 0) : 0.85, 9, dt);
  }

  // ---------------------------------------------------------------- Mặt bàn

          drawDesk(pen     , input               )       {
    const { c, width: w, height: h } = pen;
    const k = pen.unit;
    for (const side of [-1, 1]) {
      // Hai cánh bàn nghiêng vào giữa, mép ngoài cao hơn để tạo cảm giác bao quanh người lái.
      const at = (x        , y        )                   => [side < 0 ? x * k : w - x * k, h - y * k];
      const outline                          = [at(26, 30), at(26, 158), at(52, 176), at(330, 128), at(372, 92), at(392, 24)];
      const g = c.createLinearGradient(...at(26, 0), ...at(400, 0));
      g.addColorStop(0, "rgba(6, 22, 34, 0.74)");
      g.addColorStop(1, "rgba(6, 22, 34, 0.30)");
      c.fillStyle = g;
      c.beginPath();
      pen.polygon(outline);
      c.fill();
      pen.stroke(() => {
        c.moveTo(...at(26, 30));
        c.lineTo(...at(26, 158));
        c.lineTo(...at(52, 176));
        c.lineTo(...at(330, 128));
        c.lineTo(...at(372, 92));
      }, INK.cyan, 0.5, 1.2 * k);
      // Vạch chia trên mép bàn trôi theo góc lái.
      const drift = ((this.steer * 60 * side) % 13 + 13) % 13;
      pen.stroke(() => {
        for (let i = 0; i < 20; i++) {
          const x = 60 + i * 13 + drift;
          if (x > 326) break;
          const y = lerp(176, 128, (x - 52) / 278);
          c.moveTo(...at(x, y - 3));
          c.lineTo(...at(x, y - (i % 4 === 0 ? 12 : 7)));
        }
      }, INK.cyan, 0.35, 1 * k, 0);
    }
    this.drawHull(pen, input);
    this.drawAltitude(pen, input);
    this.drawSpeed(pen, input);
  }

          drawHull(pen     , input               )       {
    const { c, height: h } = pen;
    const k = pen.unit;
    const low = input.hull < 0.3;
    const ink      = low ? INK.red : INK.ice;
    const blink = low ? 0.6 + 0.4 * Math.sin(this.clock * 12) : 1;
    pen.text("VỎ TÀU", 44 * k, h - 74 * k, 15 * k, { ink: INK.cyan, alpha: 1, spacing: 1.2 * k });
    pen.text(`${Math.round(input.hull * 100)}%`, 238 * k, h - 74 * k, 19 * k, { ink, alpha: blink, align: "right", font: FONT_NUMBER, italic: true });
    const cells = 16;
    for (let i = 0; i < cells; i++) {
      const on = i / cells < input.hull - 0.001;
      const x = 44 + i * 12.2;
      pen.fill(() => pen.polygon([[(x + 3) * k, h - 64 * k], [(x + 12.4) * k, h - 64 * k], [(x + 9.4) * k, h - 53 * k], [x * k, h - 53 * k]]), on ? ink : INK.ice, on ? 0.92 * blink : 0.14);
    }
    pen.text(input.assist ? "TRỢ LÁI ĐANG BẬT" : "LÁI HOÀN TOÀN BẰNG TAY", 44 * k, h - 33 * k, 13.5 * k, { ink: INK.ice, alpha: 0.85, spacing: 0.8 * k });
  }

  /** Thước độ cao đứng cạnh mép trong của cánh trái. */
          drawAltitude(pen     , input               )       {
    const { c, height: h } = pen;
    const k = pen.unit;
    const x = 288 * k;
    const bottom = h - 32 * k;
    const long = 84 * k;
    pen.stroke(() => {
      for (let i = 0; i <= 10; i++) {
        const y = bottom - (i / 10) * long;
        c.moveTo(x, y);
        c.lineTo(x + (i % 5 === 0 ? 13 : 7) * k, y);
      }
    }, INK.cyan, 0.55, 1 * k, 0);
    const y = bottom - saturate(input.altitude / input.altitudeMax) * long;
    pen.fill(() => pen.polygon([[x - 3 * k, y], [x - 13 * k, y - 6 * k], [x - 13 * k, y + 6 * k]]), INK.ice, 0.95);
    pen.text(`${input.altitude.toFixed(0)} m`, x + 20 * k, y + 5 * k, 15 * k, { font: FONT_NUMBER, italic: true, alpha: 0.95 });
  }

          drawSpeed(pen     , input               )       {
    const { width: w, height: h } = pen;
    const k = pen.unit;
    const right = w - 46 * k;
    pen.text("KM/H", right, h - 78 * k, 15 * k, { align: "right", italic: true, alpha: 0.85, spacing: 0.6 * k });
    pen.text(String(Math.round(this.speed)), right - 44 * k, h - 76 * k, 74 * k, { align: "right", font: FONT_NUMBER, italic: true, weight: 700, ink: input.boosting ? "255, 226, 248" : INK.ice });
    const long = 226 * k;
    const x0 = right - long;
    const y0 = h - 62 * k;
    const slant = 5 * k;
    const bar = (from        , to        )       => pen.polygon([[x0 + from * long + slant, y0], [x0 + to * long + slant, y0], [x0 + to * long, y0 + 9 * k], [x0 + from * long, y0 + 9 * k]]);
    pen.fill(() => bar(0, 1), INK.ice, 0.16);
    const ink = input.boosting ? INK.pink : INK.cyan;
    pen.fill(() => bar(0, input.energy), ink, 0.95);
    if (input.boosting) pen.fill(() => bar(Math.max(0, input.energy - 0.03), input.energy), INK.ice, 0.95);
    const braking = input.airbrake !== 0;
    const label = input.boosting ? "ĐANG TĂNG LỰC" : braking ? `PHANH CÁNH ${input.airbrake < 0 ? "TRÁI" : "PHẢI"}` : input.energy <= 0.08 ? "ĐANG NẠP NĂNG LƯỢNG" : input.live ? "NẮM HAI TAY ĐỂ TĂNG LỰC" : "PHÍM CÁCH ĐỂ TĂNG LỰC";
    pen.text(label, x0, h - 33 * k, 14.5 * k, { ink: braking && !input.boosting ? INK.amber : ink, alpha: 0.95, spacing: 0.6 * k });
    pen.text(`${Math.round(input.energy * 100)}%`, right, h - 34 * k, 15 * k, { align: "right", font: FONT_NUMBER, italic: true, alpha: 0.95 });
  }

  // ---------------------------------------------------------------- Vô lăng ánh sáng

          drawYoke(pen     , input               )       {
    const { c, width: w, height: h } = pen;
    const k = pen.unit;
    const l = this.left;
    const r = this.right;
    const shown = Math.min(l.shown, r.shown);
    const cx = w / 2;
    const cy = h - 40 * k;

    // Cung đo góc lái ở giữa mép dưới.
    const radius = 176 * k;
    const squash = 0.36;
    const arc = (from        , to        , scale = 1)       => {
      const steps = 26;
      for (let i = 0; i <= steps; i++) {
        const a = lerp(from, to, i / steps);
        const x = cx + Math.sin(a) * radius * scale;
        const y = cy + 62 * k - Math.cos(a) * radius * squash * scale;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    };
    pen.stroke(() => arc(-1.1, 1.1), INK.cyan, 0.42, 1.2 * k);
    pen.stroke(() => {
      for (let i = -8; i <= 8; i++) {
        const a = (i / 8) * 1.1;
        const long = i % 4 === 0 ? 0.9 : 0.95;
        c.moveTo(cx + Math.sin(a) * radius, cy + 62 * k - Math.cos(a) * radius * squash);
        c.lineTo(cx + Math.sin(a) * radius * long, cy + 62 * k - Math.cos(a) * radius * squash * long);
      }
    }, INK.cyan, 0.55, 1 * k, 0);
    const angle = this.steer * 1.1;
    if (Math.abs(angle) > 0.02) pen.stroke(() => arc(0, angle, 1.035), INK.amber, 0.95, 3.4 * k);
    const nx = cx + Math.sin(angle) * radius * 1.07;
    const ny = cy + 62 * k - Math.cos(angle) * radius * squash * 1.07;
    pen.fill(() => pen.polygon([[nx, ny + 2 * k], [nx - 6 * k, ny - 10 * k], [nx + 6 * k, ny - 10 * k]]), INK.ice, 0.95);
    if (input.knife !== 0) pen.text("DỰNG CÁNH", cx, h - 14 * k, 17 * k, { align: "center", ink: INK.amber, italic: true, weight: 700, spacing: 1.2 * k });
    else pen.text(`${this.steer > 0.02 ? "PHẢI" : this.steer < -0.02 ? "TRÁI" : "THẲNG"} ${Math.abs(Math.round(this.steer * 100))}`, cx, h - 14 * k, 15 * k, { align: "center", alpha: 0.85, spacing: 0.8 * k });

    if (shown < 0.05) return;
    // Trục vô lăng nối hai bàn tay; nghiêng đúng như tay người chơi.
    const mx = (l.x + r.x) / 2;
    const my = (l.y + r.y) / 2;
    const dx = r.x - l.x;
    const dy = r.y - l.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const gap = 60 * k;
    pen.stroke(() => {
      c.moveTo(l.x + ux * gap, l.y + uy * gap);
      c.lineTo(mx - ux * 118 * k, my - uy * 118 * k);
      c.moveTo(mx + ux * 118 * k, my + uy * 118 * k);
      c.lineTo(r.x - ux * gap, r.y - uy * gap);
    }, input.boost ? INK.pink : input.knife !== 0 ? INK.amber : INK.cyan, (input.boost || input.knife !== 0 ? 0.9 : 0.5) * shown, (input.boost ? 3.4 : input.knife !== 0 ? 2.4 : 1.4) * k);
    // Chấm năng lượng chạy dọc trục, nhanh dần theo tốc độ.
    for (let i = 0; i < 6; i++) {
      const t = (this.clock * (0.25 + this.speed / 1600) + i / 6) % 1;
      for (const side of [-1, 1]) {
        const reach = lerp(120 * k, length / 2 - gap, t);
        pen.fill(() => c.arc(mx + ux * side * reach, my + uy * side * reach, 1.9 * k, 0, 7), side > 0 ? INK.pink : INK.cyan, 0.75 * shown * (1 - t * 0.5));
      }
    }
    if (Math.abs(this.lift) > 0.06) {
      const up = this.lift > 0;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = (side < 0 ? l.x : r.x) + side * 74 * k;
          const phase = (this.clock * 2.4 + i / 3) % 1;
          const y = (side < 0 ? l.y : r.y) + (up ? -1 : 1) * (phase * 44 - 16) * k;
          const tip = (up ? -7 : 7) * k;
          pen.stroke(() => {
            c.moveTo(x - 9 * k, y);
            c.lineTo(x, y + tip);
            c.lineTo(x + 9 * k, y);
          }, INK.green, Math.abs(this.lift) * (1 - phase) * shown, 2 * k, 0);
        }
      }
    }
  }

  // ---------------------------------------------------------------- Bàn tay

  /** Bóng tàu nhìn từ phía sau, nghiêng đúng bằng góc nghiêng thật của tàu. */
          drawAttitude(pen     , input               )       {
    const { c } = pen;
    const k = pen.unit;
    const cx = pen.width / 2;
    const cy = pen.height - 74 * k;
    const cos = Math.cos(input.roll);
    const sin = Math.sin(input.roll);
    const at = (x        , y        )                   => [cx + (x * cos - y * sin) * k, cy + (x * sin + y * cos) * k];
    const ink = input.knife !== 0 ? INK.amber : INK.ice;
    pen.fill(() => pen.polygon([at(-34, 1.5), at(-9, -4), at(-4, -8), at(4, -8), at(9, -4), at(34, 1.5), at(9, 4), at(-9, 4)]), ink, 0.92);
    for (const side of [-1, 0, 1]) pen.fill(() => c.arc(...at(side * 30, side === 0 ? -1 : 1.5), (side === 0 ? 4.4 : 3.4) * k, 0, 7), input.airbrake === side && side !== 0 ? INK.red : input.boosting ? INK.pink : INK.cyan, 1);
  }

  /** Lời nhắc cạnh mỗi bàn tay, đổi theo việc tay kia đang làm để gợi ý cách phối hợp. */
          hint(input               , side        )                                              {
    const name = side < 0 ? "PHANH TRÁI" : "PHANH PHẢI";
    if (input.boost) return { text: "TĂNG LỰC", ink: INK.pink, strong: true };
    if (input.airbrake === side) return { text: name, ink: INK.amber, strong: true };
    if (input.airbrake === -side) {
      if (input.charge >= SLING_MIN) return { text: input.live ? "NẮM NGAY ĐỂ BẬT CUA" : "PHÍM CÁCH ĐỂ BẬT CUA", ink: INK.pink, strong: true };
      return { text: input.live ? "NẮM THÊM ĐỂ TĂNG LỰC" : "PHÍM CÁCH ĐỂ TĂNG LỰC", ink: INK.ice, strong: false };
    }
    return { text: input.live ? `NẮM ĐỂ ${name}` : `PHÍM ${side < 0 ? "Q" : "E"} ĐỂ ${name}`, ink: INK.ice, strong: false };
  }

          drawHand(pen     , input               , hand           , grip      , side        )       {
    if (grip.shown < 0.02) return;
    const on = input.boost || input.airbrake === side;
    const active      = input.boost ? INK.pink : INK.amber;
    const { c } = pen;
    const k = pen.unit;
    const alpha = grip.shown;
    const joints = this.jointsOnScreen(pen, input, hand, grip, side);
    const ink      = on ? active : INK.cyan;

    // Mâm xoay quanh lòng bàn tay: thu nhỏ và sáng lên khi nắm lại.
    const ring = lerp(66, 45, grip.close) * k;
    const spin = this.clock * (0.5 + grip.glow * 5) * side;
    pen.stroke(() => {
      for (let i = 0; i < 3; i++) {
        c.moveTo(grip.x + Math.cos(spin + i * 2.094) * ring, grip.y + Math.sin(spin + i * 2.094) * ring);
        c.arc(grip.x, grip.y, ring, spin + i * 2.094, spin + i * 2.094 + 1.45);
      }
    }, ink, 0.75 * alpha, (1.6 + grip.glow * 1.8) * k);
    pen.stroke(() => {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 - spin * 0.4;
        const out = ring + (i % 6 === 0 ? 13 : 8) * k;
        c.moveTo(grip.x + Math.cos(a) * (ring + 5 * k), grip.y + Math.sin(a) * (ring + 5 * k));
        c.lineTo(grip.x + Math.cos(a) * out, grip.y + Math.sin(a) * out);
      }
    }, ink, 0.4 * alpha, 1 * k, 0);
    // Cung cho biết đã nắm tay được bao nhiêu phần.
    pen.stroke(() => c.arc(grip.x, grip.y, ring - 7 * k, -Math.PI / 2, -Math.PI / 2 + grip.close * Math.PI * 2), active, 0.85 * alpha, 2.6 * k, 0);
    if (grip.glow > 0.02) {
      const g = c.createRadialGradient(grip.x, grip.y, 0, grip.x, grip.y, ring * 1.9);
      g.addColorStop(0, `rgba(${active}, ${0.42 * grip.glow * alpha})`);
      g.addColorStop(1, `rgba(${active}, 0)`);
      c.fillStyle = g;
      c.fillRect(grip.x - ring * 2, grip.y - ring * 2, ring * 4, ring * 4);
    }

    // Lòng bàn tay mờ, xương sáng và khớp.
    pen.fill(() => pen.polygon([0, 1, 5, 9, 13, 17].map((i) => [joints[i].x, joints[i].y]         )), ink, 0.24 * alpha);
    c.lineCap = "round";
    pen.stroke(() => {
      for (const [a, b] of BONES) {
        c.moveTo(joints[a].x, joints[a].y);
        c.lineTo(joints[b].x, joints[b].y);
      }
    }, ink, alpha, 2.6 * k);
    c.lineCap = "butt";
    joints.forEach((j, i) => {
      const tip = FINGERTIPS.has(i);
      pen.fill(() => c.arc(j.x, j.y, (tip ? 4.4 : 2.5) * k, 0, 7), tip ? INK.ice : ink, (tip ? 1 : 0.9) * alpha);
    });

    // Vòng ngoài đầy dần theo lực bật cua tích được khi ôm cua.
    if (input.airbrake === side && input.charge > 0.02) pen.stroke(() => c.arc(grip.x, grip.y, ring + 19 * k, -Math.PI / 2, -Math.PI / 2 + input.charge * Math.PI * 2), input.charge >= SLING_MIN ? INK.pink : INK.amber, alpha, 4 * k);
    if (!input.hints) return;
    const hint = this.hint(input, side);
    // Tay ở sát mép dưới thì đưa lời nhắc lên phía trên bàn tay.
    const below = grip.y + 96 * k < pen.height - 24 * k;
    // Thông báo của cuộc đua cũng nằm ở đó, nên chỉ giữ lại lời nhắc thật cần.
    if (below || (hint.strong && !input.boost)) pen.text(hint.text, clamp(grip.x, 110 * k, pen.width - 110 * k), grip.y + (below ? 96 : -84) * k, (hint.strong ? 18 : 14.5) * k, { align: "center", ink: hint.ink, alpha: (hint.strong ? 1 : 0.92) * alpha, spacing: 0.9 * k });
  }

          jointsOnScreen(pen     , input               , hand           , grip      , side        )          {
    if (input.live && hand.age > 0) {
      // Giữ đúng dáng tay thật, chỉ dời theo tâm lòng bàn tay đã làm mượt.
      const size = pen.height * 0.95;
      return hand.joints.map((j) => ({ x: grip.x + (j.x - hand.palm.x) * size * input.aspect, y: grip.y + (j.y - hand.palm.y) * size, confidence: j.confidence }));
    }
    const size = 62 * pen.unit;
    const tilt = this.angle;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    return hand.joints.map((_, i) => {
      const [x, y] = poseJoint(i, grip.close, side, size);
      return { x: grip.x + x * cos - y * sin, y: grip.y + x * sin + y * cos, confidence: 1 };
    });
  }
}

// Ô camera nhỏ ở góc màn hình: hình thu nhỏ, khung xương tay vẽ đè lên, nút bật tắt và nút đổi góc.
                                                                         
import { BODY_BONES, BODY_CONFIDENCE, BODY_JOINTS } from "@/camera/body.js";
                                                     
                                                     
                                                        
import { BONES } from "@/hands/types.js";
import { t } from "@/i18n/words.js";
import { INK,          } from "@/ui/draw.js";

const POINTER_IDLE_MS = 2500;

                                                     

const STATE_OF                                   = { off: "off", preparing: "starting", permission: "starting", running: "on", error: "error" };

export class CameraDock {
                   root             ;
                   lens             ;
                   note             ;
                   label             ;
                   rear                          ;
          state            = "off";
          view             = "right";
          idle = 0;

  constructor(root             ) {
    this.root = root;
    this.lens = root.querySelector             (".lens") ;
    this.note = root.querySelector             (".lens-note") ;
    this.label = root.querySelector             (".camera-label") ;
    this.rear = root.querySelector                   ("#camera-rear") .getContext("2d", { alpha: false }) ;
    // Khi đang đua, con trỏ chuột và các nút chỉ hiện lúc người chơi di chuột.
    window.addEventListener("pointermove", () => {
      document.body.dataset.pointer = "active";
      clearTimeout(this.idle);
      this.idle = window.setTimeout(() => delete document.body.dataset.pointer, POINTER_IDLE_MS);
    });
  }

  /** Hình người chơi đã tách nền đang hiện, nên lớp nền phía dưới mới nhìn thấy được. */
  get rearVisible()          {
    return this.state === "on" && this.view !== "hidden" && this.root.dataset.backdrop === "on";
  }

  /** Chép cảnh phía sau tàu từ góc dưới bên trái của khung vẽ 3D. CSS lật gương lớp này cùng với hình camera. */
           showRear = (source                   , width        , height        )       => {
    const { canvas } = this.rear;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.rear.drawImage(source, 0, source.height - height, width, height, 0, 0, width, height);
  };

  /** person là trạng thái tách nền: khi chưa có hình đã tách thì ô camera che kín thay vì để lộ nền thật. */
  update(status               , message        , view            , person                                           )       {
    this.state = STATE_OF[status];
    this.view = view;
    this.root.dataset.state = this.state;
    this.root.dataset.view = view;
    this.root.dataset.backdrop = person.state;
    // Màn hình tạm dừng và kết quả dựa vào hai thuộc tính này để chừa chỗ cho ô camera.
    document.body.dataset.camera = this.state === "off" || view === "hidden" ? "off" : "on";
    document.body.dataset.cameraSide = view === "left" ? "left" : "right";
    this.label.textContent = this.state === "off" ? t().camera.turnOn : this.state === "error" ? t().camera.retry : t().camera.turnOff;
    this.note.textContent = this.state === "on" ? person.message : message;
  }

  /** Vẽ khung xương toàn thân và hai tay lên hình camera để người chơi biết máy đang nhìn thấy gì. bones là false khi đang mặc đồ phi công. */
  drawOverlay(pen     , hands             , person                   , bones         , aspect        )       {
    if (this.state !== "on" || this.view === "hidden") return;
    const box = this.lens.getBoundingClientRect();
    if (box.width === 0) return;
    // Hình camera phủ kín ô nên phần thừa bị cắt đều hai bên.
    const wide = aspect > box.width / box.height;
    const width = wide ? box.height * aspect : box.width;
    const height = wide ? box.height : box.width / aspect;
    const x0 = box.left + (box.width - width) / 2;
    const y0 = box.top + (box.height - height) / 2;
    const { c } = pen;
    c.save();
    c.beginPath();
    c.rect(box.left, box.top, box.width, box.height);
    c.clip();
    if (person?.body && bones) {
      const { body } = person;
      const seen = (i        )          => body[i].confidence > BODY_CONFIDENCE;
      const spot = (i        )                   => [x0 + body[i].x * width, y0 + body[i].y * height];
      pen.stroke(() => {
        for (const [a, b] of BODY_BONES) {
          const from = BODY_JOINTS.indexOf(a);
          const to = BODY_JOINTS.indexOf(b);
          if (!seen(from) || !seen(to)) continue;
          c.moveTo(...spot(from));
          c.lineTo(...spot(to));
        }
      }, INK.green, 0.85, 1.3, 0);
      // Năm khớp đầu nằm trên mặt nên chấm nhỏ hơn, để không che mặt người chơi.
      body.forEach((_, i) => seen(i) && pen.fill(() => c.arc(...spot(i), (i < 5 ? 0.0045 : 0.0085) * width, 0, 7), INK.ice, 0.95));
    }
    for (const hand of hands) {
      if (!hand.present) continue;
      const at = (i        )                   => [x0 + hand.joints[i].x * width, y0 + hand.joints[i].y * height];
      pen.stroke(() => {
        for (const [a, b] of BONES) {
          c.moveTo(...at(a));
          c.lineTo(...at(b));
        }
      }, hand.fist ? INK.pink : INK.cyan, 0.95, 1.3, 0);
    }
    if (person) pen.text(t().camera.coverage[person.coverage], box.left + 8, box.bottom - 9, 12.5, { ink: person.coverage === "none" ? INK.amber : INK.ice, weight: 600 });
    c.restore();
  }
}

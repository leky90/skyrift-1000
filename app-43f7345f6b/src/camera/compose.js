// Ghép người chơi đã tách nền vào nền mới, và mặc bộ đồ phi công nếu được chọn.
// Dùng chung cho hai luồng: person-worker.ts trên máy Mac và person-web-worker.ts trên web.
import {                paintBackdrop, paintCanopy } from "./backdrops.js";
import { drawCollar, drawHelmet, fillHands,                HeadTracker, paintFabric, readHead,           } from "./suit.js";

                       
                     
             
 

/** Kết quả nhận diện của một khung hình. Toạ độ khớp đi từ 0 tới 1, chưa lật gương. */
                          
                   
                    
                     
                        
                                                      
                             
 

const BLUR_PIXELS = 13;
/** Viền mặt nạ được làm gọn lại một chút để bớt quầng nền cũ quanh người. */
const EDGE_LOW = 70;
const EDGE_HIGH = 190;
const EDGE = Uint8ClampedArray.from({ length: 256 }, (_, i) => ((i - EDGE_LOW) / (EDGE_HIGH - EDGE_LOW)) * 255);
/** Bề dày ngón tay khi giữ bàn tay trong mặt nạ. Hơi mảnh hơn ngón thật để không kéo theo nền phía sau. */
const FINGER = 0.2;
/** Khi vẽ bàn tay đè lên mũ thì phủ rộng hơn một chút cho kín găng. */
const GLOVE = 0.34;

                                                 

export class Composer {
                   layers = new Map                 ();
                   tracker = new HeadTracker();
          photo                     = null;
  /** Nền thay thế chỉ vẽ một lần cho mỗi lựa chọn và kích thước. */
          painted = "";
          last = 0;

  setPhoto(photo                    )       {
    this.photo?.close();
    this.photo = photo;
    this.painted = "";
  }

  compose(frame             , subject         , { backdrop, suit }      )              {
    const { width: w, height: h } = frame;
    const now = performance.now();
    const head = this.tracker.update(suit === "off" ? null : readHead(subject.body, w, h), (now - this.last) / 1000);
    this.last = now;
    const cut = this.cutout(subject, w, h);
    const out = this.layer("out", w, h);
    if (backdrop === "none") out.drawImage(frame, 0, 0);
    else if (backdrop === "blur") out.drawImage(this.blurred(frame, w, h), 0, 0);
    else out.drawImage(this.replacement(backdrop, w, h), 0, 0);

    // Mở kính mà chưa thấy đầu thì chưa mặc đồ, vì chưa biết đâu là khuôn mặt để chừa ra.
    if (suit === "off" || (suit === "open" && !head)) out.drawImage(this.person(frame, cut, w, h), 0, 0);
    else this.dress(out, frame, cut, subject, head, suit === "closed", w, h);
    return out.canvas.transferToImageBitmap();
  }

  /** Mặt nạ người, đã giữ lại hai bàn tay ngay cả khi mô hình tách nền bỏ sót. */
          cutout({ mask, maskWidth, maskHeight, hands }         , w        , h        )                  {
    const raw = this.layer("mask", maskWidth, maskHeight);
    const pixels = raw.createImageData(maskWidth, maskHeight);
    for (let i = 0; i < mask.length; i++) pixels.data[i * 4 + 3] = EDGE[mask[i]];
    raw.putImageData(pixels, 0, 0);
    const cut = this.layer("cut", w, h);
    cut.clearRect(0, 0, w, h);
    cut.drawImage(raw.canvas, 0, 0, w, h);
    fillHands(cut, hands, w, h, FINGER, "#000");
    return cut.canvas;
  }

          person(frame             , cut                 , w        , h        )                  {
    const c = this.layer("person", w, h);
    c.globalCompositeOperation = "copy";
    c.drawImage(frame, 0, 0);
    c.globalCompositeOperation = "destination-in";
    c.drawImage(cut, 0, 0);
    return c.canvas;
  }

          dress(out         , frame             , cut                 , subject         , head                 , closed         , w        , h        )       {
    const suit = this.layer("suit", w, h);
    suit.globalCompositeOperation = "source-over";
    paintFabric(suit, subject.body, subject.hands, head, w, h);
    if (head) {
      // Nếp gấp và bóng đổ của quần áo thật được giữ lại, chỉ thay màu, để bộ đồ bám theo người.
      const gray = this.layer("gray", w, h);
      gray.globalCompositeOperation = "copy";
      gray.drawImage(frame, 0, 0);
      gray.globalCompositeOperation = "saturation";
      gray.fillStyle = "#808080";
      gray.fillRect(0, 0, w, h);
      suit.globalCompositeOperation = "soft-light";
      suit.drawImage(gray.canvas, 0, 0);
      suit.globalCompositeOperation = "multiply";
      suit.globalAlpha = 0.28;
      suit.drawImage(gray.canvas, 0, 0);
      suit.globalAlpha = 1;
    }
    // Không thấy đầu thì bộ đồ là một bóng màu phẳng, không còn nét nào của khuôn mặt.
    suit.globalCompositeOperation = "destination-in";
    suit.drawImage(cut, 0, 0);
    out.drawImage(suit.canvas, 0, 0);
    if (!head) return;

    drawCollar(out, head);
    drawHelmet(out, head, closed, closed ? suit.canvas : this.person(frame, cut, w, h));
    // Bàn tay giơ lên trước mặt phải nằm trước mũ.
    const front = this.layer("front", w, h);
    front.globalCompositeOperation = "source-over";
    front.clearRect(0, 0, w, h);
    fillHands(front, subject.hands, w, h, GLOVE, "#000");
    front.globalCompositeOperation = "source-in";
    front.drawImage(suit.canvas, 0, 0);
    out.drawImage(front.canvas, 0, 0);
  }

          blurred(frame             , w        , h        )                  {
    const c = this.layer("backdrop", w, h);
    this.painted = "";
    if ("filter" in c) {
      // Vẽ rộng hơn khung để mép ảnh không bị tối do nhoè.
      c.filter = `blur(${BLUR_PIXELS}px)`;
      const m = BLUR_PIXELS * 2;
      c.drawImage(frame, -m, -m, w + m * 2, h + m * 2);
      c.filter = "none";
      return c.canvas;
    }
    // Trình duyệt không có bộ lọc thì thu nhỏ rồi phóng to dần.
    const small = this.layer("small", Math.round(w / 6), Math.round(h / 6));
    const tiny = this.layer("tiny", Math.round(w / 20), Math.round(h / 20));
    small.drawImage(frame, 0, 0, small.canvas.width, small.canvas.height);
    tiny.drawImage(small.canvas, 0, 0, tiny.canvas.width, tiny.canvas.height);
    small.drawImage(tiny.canvas, 0, 0, small.canvas.width, small.canvas.height);
    c.drawImage(small.canvas, 0, 0, w, h);
    return c.canvas;
  }

          replacement(name          , w        , h        )                  {
    const c = this.layer("backdrop", w, h);
    const key = `${name} ${w}x${h}`;
    if (this.painted !== key) {
      if (name === "rear") paintCanopy(c, w, h);
      else paintBackdrop(c, name, w, h, this.photo);
      this.painted = key;
    }
    return c.canvas;
  }

          layer(name        , width        , height        )          {
    const old = this.layers.get(name);
    if (old && old.canvas.width === width && old.canvas.height === height) return old;
    const context = new OffscreenCanvas(width, height).getContext("2d") ;
    this.layers.set(name, context);
    return context;
  }
}

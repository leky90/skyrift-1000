// Công cụ vẽ hologram trên canvas 2D: nét phát sáng, chữ và khung nghiêng theo phối cảnh.

export const INK = {
  ice: "236, 248, 255",
  cyan: "120, 226, 255",
  pink: "255, 104, 214",
  amber: "255, 184, 77",
  red: "255, 82, 62",
  green: "126, 255, 196",
}         ;

                                                 

/** Phông có sẵn trong hệ điều hành và hỗ trợ đủ dấu tiếng Việt. */
export const FONT_LABEL = '"Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';
export const FONT_NUMBER = '"DIN Condensed", "Avenir Next Condensed", "Bahnschrift", "Arial Narrow", sans-serif';

export class Pen {
           c                          ;
  /** Một đơn vị thiết kế, để giao diện co giãn theo màn hình. */
  unit = 1;
  width = 0;
  height = 0;

  constructor(canvas                   ) {
    this.c = canvas.getContext("2d") ;
  }

  begin(canvas                   )       {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    this.width = w;
    this.height = h;
    this.unit = Math.min(w / 1440, h / 810) * (w < 700 ? 1.5 : 1);
    this.c.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.c.clearRect(0, 0, w, h);
    this.c.lineCap = "butt";
    this.c.lineJoin = "miter";
  }

  /** Nét sáng: một lượt rộng mờ làm quầng, một lượt mảnh làm lõi. */
  stroke(path                       , ink     , alpha        , width        , glow = 1)       {
    const { c } = this;
    const run = ()       => {
      if (path instanceof Path2D) c.stroke(path);
      else {
        c.beginPath();
        path();
        c.stroke();
      }
    };
    // Viền tối bên dưới để nét sáng không chìm vào nền cát hay luồng lửa.
    c.strokeStyle = `rgba(3, 14, 24, ${alpha * 0.42})`;
    c.lineWidth = width + 3.2;
    run();
    if (glow > 0) {
      c.strokeStyle = `rgba(${ink}, ${alpha * 0.2 * glow})`;
      c.lineWidth = width * 5;
      run();
    }
    c.strokeStyle = `rgba(${ink}, ${alpha})`;
    c.lineWidth = width;
    run();
  }

  fill(path            , ink     , alpha        )       {
    const { c } = this;
    c.fillStyle = `rgba(${ink}, ${alpha})`;
    c.beginPath();
    path();
    c.fill();
  }

  polygon(points                                          )       {
    points.forEach(([x, y], i) => (i === 0 ? this.c.moveTo(x, y) : this.c.lineTo(x, y)));
    this.c.closePath();
  }

  text(value        , x        , y        , size        , options                                                                                                                                               = {})       {
    const { c } = this;
    const { ink = INK.ice, alpha = 1, align = "left", font = FONT_LABEL, weight = 600, italic = false, spacing = 0, shadow = true } = options;
    c.font = `${italic ? "italic " : ""}${weight} ${size}px ${font}`;
    c.textAlign = align;
    c.textBaseline = "alphabetic";
    c.letterSpacing = `${spacing}px`;
    if (shadow) {
      // Viền tối mảnh giúp chữ đọc được cả trên nền cát sáng lẫn luồng lửa trắng.
      c.strokeStyle = `rgba(3, 12, 20, ${alpha * 0.55})`;
      c.lineWidth = Math.max(2.4, size * 0.1);
      c.lineJoin = "round";
      c.strokeText(value, x, y);
      c.lineJoin = "miter";
    }
    c.fillStyle = `rgba(${ink}, ${alpha})`;
    c.fillText(value, x, y);
    c.letterSpacing = "0px";
  }
}

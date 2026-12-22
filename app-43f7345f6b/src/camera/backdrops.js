// Các nền thay thế cho hình camera. Hai cảnh có sẵn được vẽ bằng code nên không cần tải ảnh nào.
// File này chạy cả trong worker nên không dùng alias "@/...".

export const BACKDROPS = ["none", "blur", "rear", "cockpit", "galaxy", "photo"]         ;
                                                  

export const BACKDROP_NAMES                           = { none: "giữ nguyên", blur: "làm mờ", rear: "cảnh phía sau tàu", cockpit: "buồng lái", galaxy: "dải ngân hà", photo: "ảnh của bạn" };

/** Lựa chọn kế tiếp khi nhấn nút Đổi nền. Chưa có ảnh riêng thì bỏ qua mục đó. */
export function nextBackdrop(now          , hasPhoto         )           {
  const choices = BACKDROPS.filter((name) => name !== "photo" || hasPhoto);
  return choices[(choices.indexOf(now) + 1) % choices.length];
}

                                                 

/** Dãy số giả ngẫu nhiên cố định, để cảnh vẽ ra luôn giống nhau. */
function dice(seed        )               {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function glow(c         , x        , y        , radius        , color        , alpha        )       {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, `rgba(${color}, ${alpha})`);
  g.addColorStop(1, `rgba(${color}, 0)`);
  c.fillStyle = g;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function paintGalaxy(c         , w        , h        )       {
  const roll = dice(7);
  const sky = c.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, "#070b22");
  sky.addColorStop(0.55, "#1b1144");
  sky.addColorStop(1, "#04101f");
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "lighter";
  // Dải sao chạy chéo: nhiều quầng sáng nhỏ rải dọc một đường cong.
  for (let i = 0; i < 90; i++) {
    const t = roll();
    const spread = (roll() - 0.5) * h * 0.34;
    const x = t * w;
    const y = h * (0.86 - 0.72 * t) + Math.sin(t * 5) * h * 0.05 + spread;
    const tone = roll();
    glow(c, x, y, h * (0.08 + roll() * 0.2), tone < 0.4 ? "255, 104, 190" : tone < 0.75 ? "96, 150, 255" : "255, 190, 130", 0.05 + 0.09 * (1 - Math.abs(spread) / (h * 0.17)) * roll());
  }
  for (let i = 0; i < 420; i++) {
    const size = roll() ** 6 * 1.7 + 0.45;
    c.fillStyle = `rgba(${roll() < 0.3 ? "255, 226, 200" : "220, 236, 255"}, ${0.3 + roll() * 0.7})`;
    c.beginPath();
    c.arc(roll() * w, roll() * h, size, 0, 7);
    c.fill();
  }
  for (const [x, y] of [[0.14, 0.2], [0.86, 0.62], [0.72, 0.12]]) glow(c, x * w, y * h, h * 0.022, "210, 232, 255", 1);
  c.globalCompositeOperation = "source-over";
}

function paintCockpit(c         , w        , h        )       {
  const roll = dice(23);
  // Bầu trời hoàng hôn và dãy núi nhìn qua kính buồng lái.
  const sky = c.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, "#24406e");
  sky.addColorStop(0.55, "#c9785c");
  sky.addColorStop(1, "#ffd08a");
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  glow(c, w * 0.3, h * 0.55, h * 0.42, "255, 236, 190", 0.85);
  for (const [base, tall, color] of [[0.66, 0.16, "#a4604f"], [0.74, 0.13, "#6d3f43"]]         ) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, h);
    let y = base * h;
    for (let x = 0; x <= w + 1; x += w / 26) {
      y = h * (base - tall * (0.25 + 0.75 * roll()));
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.fill();
  }
  // Khung kính và hai thanh chống.
  c.fillStyle = "#101a26";
  c.fillRect(0, 0, w, h * 0.07);
  for (const side of [0, 1]) {
    const x = (part        )         => (side ? w * (1 - part) : w * part);
    c.beginPath();
    c.moveTo(x(0), 0);
    c.lineTo(x(0.11), 0);
    c.lineTo(x(0.045), h * 0.78);
    c.lineTo(x(0), h * 0.78);
    c.fill();
    c.beginPath();
    c.moveTo(x(0.27), 0);
    c.lineTo(x(0.295), 0);
    c.lineTo(x(0.2), h * 0.8);
    c.lineTo(x(0.17), h * 0.8);
    c.fill();
  }
  // Bảng điều khiển phía dưới với hàng đèn nhỏ.
  const desk = c.createLinearGradient(0, h * 0.74, 0, h);
  desk.addColorStop(0, "#26384a");
  desk.addColorStop(0.12, "#13202d");
  desk.addColorStop(1, "#070d14");
  c.fillStyle = desk;
  c.beginPath();
  c.moveTo(0, h * 0.73);
  c.quadraticCurveTo(w / 2, h * 0.8, w, h * 0.73);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.fill();
  const lamps = ["120, 226, 255", "255, 184, 77", "126, 255, 196", "255, 104, 214"];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 22; i++) {
      const x = w * (0.04 + (i / 21) * 0.92);
      const y = h * (0.845 + row * 0.052) - Math.abs(i / 21 - 0.5) * h * 0.05;
      const color = lamps[Math.floor(roll() * lamps.length)];
      c.fillStyle = `rgba(${color}, ${0.35 + roll() * 0.6})`;
      c.fillRect(x, y, w * (roll() < 0.3 ? 0.026 : 0.012), h * 0.014);
    }
  }
}

/** Phủ kín khung hình mà không làm méo ảnh. */
function cover(c         , image             , w        , h        )       {
  const scale = Math.max(w / image.width, h / image.height);
  c.drawImage(image, (w - image.width * scale) / 2, (h - image.height * scale) / 2, image.width * scale, image.height * scale);
}

/** Vẽ một nền thay thế. Hình camera được lật gương khi hiển thị, nên nền phải lật sẵn để chữ trong ảnh không bị ngược. */
export function paintBackdrop(c         , name          , w        , h        , photo                    )       {
  c.save();
  c.translate(w, 0);
  c.scale(-1, 1);
  if (name === "photo" && photo) cover(c, photo, w, h);
  else if (name === "galaxy") paintGalaxy(c, w, h);
  else paintCockpit(c, w, h);
  c.restore();
}

/**
 * Khung kính buồng lái cho nền "cảnh phía sau tàu". Phần còn lại để trong suốt, vì cảnh thật do bộ dựng hình của game vẽ
 * ở lớp bên dưới.
 */
export function paintCanopy(c         , w        , h        )       {
  c.clearRect(0, 0, w, h);
  c.lineCap = "round";
  for (const [width, color] of [[h * 0.05, "#0d141c"], [h * 0.012, "#33475a"]]         ) {
    c.strokeStyle = color;
    c.lineWidth = width;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(w * (0.5 + side * 0.53), h * 0.9);
      c.quadraticCurveTo(w * (0.5 + side * 0.44), h * 0.16, w * (0.5 + side * 0.1), -h * 0.02);
      c.stroke();
    }
  }
  // Vành buồng lái phía sau vai người lái.
  const rim = c.createLinearGradient(0, h * 0.8, 0, h);
  rim.addColorStop(0, "#2b3a49");
  rim.addColorStop(0.16, "#141d27");
  rim.addColorStop(1, "#070c12");
  c.fillStyle = rim;
  c.beginPath();
  c.moveTo(0, h * 0.86);
  c.quadraticCurveTo(w / 2, h * 0.78, w, h * 0.86);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.fill();
}

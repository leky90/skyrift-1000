// Chạy ở luồng riêng: gửi khung hình cho bộ tách nền trên chính máy này, rồi ghép người vào nền mới.
// File này không dùng alias "@/..." vì import map không có hiệu lực trong worker.
import {                paintBackdrop } from "./backdrops.js";

export const WANT_MASK = 1;
export const WANT_BODY = 2;

                                                                                                                                                
                                                                                                                                             

const BLUR_PIXELS = 13;
/** Viền mặt nạ được làm gọn lại một chút để bớt quầng nền cũ quanh người. */
const EDGE_LOW = 70;
const EDGE_HIGH = 190;
const EDGE = Uint8ClampedArray.from({ length: 256 }, (_, i) => ((i - EDGE_LOW) / (EDGE_HIGH - EDGE_LOW)) * 255);

                                                 

const scope = self                                         ;
const layers = new Map                 ();
let photo                     = null;
/** Nền thay thế chỉ vẽ một lần cho mỗi lựa chọn và kích thước. */
let painted = "";

function layer(name        , width        , height        , options                                   )          {
  const old = layers.get(name);
  if (old && old.canvas.width === width && old.canvas.height === height) return old;
  const context = new OffscreenCanvas(width, height).getContext("2d", options) ;
  layers.set(name, context);
  return context;
}

function blurred(frame             , w        , h        )                  {
  const c = layer("backdrop", w, h);
  painted = "";
  if ("filter" in c) {
    // Vẽ rộng hơn khung để mép ảnh không bị tối do nhoè.
    c.filter = `blur(${BLUR_PIXELS}px)`;
    const m = BLUR_PIXELS * 2;
    c.drawImage(frame, -m, -m, w + m * 2, h + m * 2);
    c.filter = "none";
    return c.canvas;
  }
  // Trình duyệt không có bộ lọc thì thu nhỏ rồi phóng to dần.
  const small = layer("small", Math.round(w / 6), Math.round(h / 6));
  const tiny = layer("tiny", Math.round(w / 20), Math.round(h / 20));
  small.drawImage(frame, 0, 0, small.canvas.width, small.canvas.height);
  tiny.drawImage(small.canvas, 0, 0, tiny.canvas.width, tiny.canvas.height);
  small.drawImage(tiny.canvas, 0, 0, small.canvas.width, small.canvas.height);
  c.drawImage(small.canvas, 0, 0, w, h);
  return c.canvas;
}

function replacement(name          , w        , h        )                  {
  const c = layer("backdrop", w, h);
  const key = `${name} ${w}x${h}`;
  if (painted !== key) {
    paintBackdrop(c, name, w, h, photo);
    painted = key;
  }
  return c.canvas;
}

function compose(frame             , mask            , maskWidth        , maskHeight        , backdrop          )              {
  const { width: w, height: h } = frame;
  const cut = layer("mask", maskWidth, maskHeight);
  const pixels = cut.createImageData(maskWidth, maskHeight);
  for (let i = 0; i < mask.length; i++) pixels.data[i * 4 + 3] = EDGE[mask[i]];
  cut.putImageData(pixels, 0, 0);

  const person = layer("person", w, h);
  person.globalCompositeOperation = "copy";
  person.drawImage(frame, 0, 0);
  person.globalCompositeOperation = "destination-in";
  person.drawImage(cut.canvas, 0, 0, w, h);

  const out = layer("out", w, h);
  out.drawImage(backdrop === "blur" ? blurred(frame, w, h) : replacement(backdrop, w, h), 0, 0);
  out.drawImage(person.canvas, 0, 0);
  return out.canvas.transferToImageBitmap();
}

async function process(job                                       )                        {
  const { bitmap, backdrop, want } = job;
  const { width, height } = bitmap;
  const started = performance.now();
  const reader = layer("reader", width, height, { willReadFrequently: true });
  reader.drawImage(bitmap, 0, 0);
  const pixels = reader.getImageData(0, 0, width, height).data;
  const response = await fetch(`/api/person?w=${width}&h=${height}&want=${want}`, { method: "POST", body: pixels, headers: { "Content-Type": "application/octet-stream" } });
  if (!response.ok) throw new Error(((await response.json())                      ).error ?? "Bộ tách nền không phản hồi.");
  const data = await response.arrayBuffer();
  const size = new DataView(data).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)))                                                               ;
  const mask = new Uint8Array(data, 4 + size);
  let picture                     = null;
  if (want & WANT_MASK) {
    if (mask.length === 0 || mask.length !== info.w * info.h) throw new Error("Bộ tách nền không trả về mặt nạ.");
    picture = compose(bitmap, mask, info.w, info.h, backdrop);
  }
  return { picture, body: info.body, visionMs: info.ms, roundTripMs: performance.now() - started };
}

scope.onmessage = async ({ data: job }                         ) => {
  if (job.kind === "photo") {
    photo?.close();
    photo = job.photo;
    painted = "";
    return;
  }
  try {
    const result = await process(job);
    scope.postMessage(result, "picture" in result && result.picture ? [result.picture] : []);
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) }                       );
  } finally {
    job.bitmap.close();
  }
};

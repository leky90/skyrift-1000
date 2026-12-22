// Bản trên máy Mac: gửi khung hình cho bộ nhận diện người trên chính máy này, rồi ghép người vào nền mới.
// File này không dùng alias "@/..." vì import map không có hiệu lực trong worker.
import { Composer } from "./compose.js";
import {                                                                       WANT_MASK } from "./person-job.js";

const scope = self                                         ;
const composer = new Composer();
let reader                                           = null;

async function process({ bitmap, look, want, hands }             )                      {
  const { width, height } = bitmap;
  const started = performance.now();
  if (reader?.canvas.width !== width || reader.canvas.height !== height) reader = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true }) ;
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
    picture = composer.compose(bitmap, { mask, maskWidth: info.w, maskHeight: info.h, body: info.body, hands }, look);
  }
  return { picture, look, body: info.body, visionMs: info.ms, roundTripMs: performance.now() - started };
}

scope.onmessage = async ({ data: job }                         ) => {
  if (job.kind === "photo") composer.setPhoto(job.photo);
  if (job.kind !== "frame") return;
  try {
    const result = await process(job);
    scope.postMessage(result, result.picture ? [result.picture] : []);
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) }                       );
  } finally {
    job.bitmap.close();
  }
};

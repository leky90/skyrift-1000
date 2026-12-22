// Nhận diện tay ngay trong trình duyệt bằng MediaPipe, dùng cho bản trên web. Chạy ở luồng riêng để không làm giật hình.
// File này không dùng alias "@/..." vì import map không có hiệu lực trong worker.
import {                      toRawHands } from "./landmarks.js";
import { lockNetwork } from "./network-lock.js";
                                          

                                                                                                                  
                                                                                                                                                                                                         

/** Phần của MediaPipe mà game dùng tới. */
                          
                                                                        
 

const LOADER = "vision_wasm_module_internal.js";
const PROGRAM = "vision_wasm_module_internal.wasm";
const MODEL = "hand_landmarker.task";

const scope = self                                         ;
const reply = (message               )       => scope.postMessage(message);
let landmarker                        = null;

lockNetwork(scope);
quietNotes();

scope.onmessage = (event                           ) => {
  const job = event.data;
  if (job.kind === "frame") detect(job.bitmap);
  else start(job.base, job.bytes).then(() => reply({ kind: "ready" }), (error) => reply({ kind: "broken", error: error instanceof Error ? error.message : String(error) }));
};

async function start(base        , bytes        )                {
  let received = 0;
  let shown = -1;
  const count = (size        )       => {
    received += size;
    const percent = Math.min(99, Math.floor((received / bytes) * 100));
    if (percent > shown) reply({ kind: "progress", done: (shown = percent) });
  };
  const [library, program, model] = await Promise.all([import(`${base}vision_bundle.mjs`), download(base + PROGRAM, count), download(base + MODEL, count)]);
  const address = URL.createObjectURL(new Blob([program], { type: "application/wasm" }));
  try {
    landmarker = await library.HandLandmarker.createFromOptions(
      { wasmLoaderPath: base + LOADER, wasmBinaryPath: address },
      // Chạy trên CPU để nhường toàn bộ GPU cho hình ảnh của game.
      { baseOptions: { modelAssetBuffer: model, delegate: "CPU" }, runningMode: "VIDEO", numHands: 2 },
    );
  } finally {
    URL.revokeObjectURL(address);
  }
}

async function download(url        , onBytes                        )                                   {
  const response = await scope.fetch(url);
  if (!response.ok || !response.body) throw new Error(`Không tải được bộ nhận diện tay (mã ${response.status}).`);
  const parts               = [];
  let size = 0;
  for (const reader = response.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    onBytes(value.length);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

function detect(bitmap             )       {
  const started = performance.now();
  try {
    const hands = toRawHands(landmarker .detectForVideo(bitmap, started), bitmap.width / bitmap.height);
    const ms = performance.now() - started;
    reply({ hands, visionMs: ms, roundTripMs: ms });
  } catch (error) {
    reply({ error: error instanceof Error ? error.message : String(error) });
  } finally {
    bitmap.close();
  }
}

/** MediaPipe ghi cả thông báo bình thường ra kênh lỗi. Chuyển chúng về kênh gỡ lỗi để bảng điều khiển chỉ còn lỗi thật. */
function quietNotes()       {
  for (const level of ["warn", "error"]         ) {
    const show = console[level].bind(console);
    console[level] = (...args           ) => (/^(INFO:|I\d{4} )/.test(String(args[0])) ? console.debug(...args) : show(...args));
  }
}

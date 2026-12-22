// Nhận diện tay ngay trong trình duyệt bằng MediaPipe, dùng cho bản trên web. Chạy ở luồng riêng để không làm giật hình.
// File này không dùng alias "@/..." vì import map không có hiệu lực trong worker.
import {                      toRawHands } from "./landmarks.js";
import { openMediaPipe } from "./mediapipe.js";
                                          

                                                                                                                  
                                                                                                                                                                                                         

/** Phần của MediaPipe mà game dùng tới. */
                          
                                                                        
 

const scope = self                                         ;
const reply = (message               )       => scope.postMessage(message);
const describe = (error         )         => (error instanceof Error ? error.message : String(error));
let landmarker                        = null;

scope.onmessage = (event                           ) => {
  const job = event.data;
  if (job.kind === "frame") detect(job.bitmap);
  else start(job.base, job.bytes).then(() => reply({ kind: "ready" }), (error) => reply({ kind: "broken", error: describe(error) }));
};

async function start(base        , bytes        )                {
  let received = 0;
  let shown = -1;
  const mediapipe = await openMediaPipe(base, ["hand_landmarker.task"], (size) => {
    received += size;
    const percent = Math.min(99, Math.floor((received / bytes) * 100));
    if (percent > shown) reply({ kind: "progress", done: (shown = percent) });
  });
  landmarker = await mediapipe.create                ("HandLandmarker", 0, { numHands: 2 });
  mediapipe.release();
}

function detect(bitmap             )       {
  const started = performance.now();
  try {
    const hands = toRawHands(landmarker .detectForVideo(bitmap, started), bitmap.width / bitmap.height);
    const ms = performance.now() - started;
    reply({ hands, visionMs: ms, roundTripMs: ms });
  } catch (error) {
    reply({ error: describe(error) });
  } finally {
    bitmap.close();
  }
}

// Chạy ở luồng riêng: đọc điểm ảnh của khung hình camera rồi gửi cho bộ nhận diện trên chính máy này.
// File này không dùng alias "@/..." vì import map không có hiệu lực trong worker.
                                          

               
                      
 

const scope = self                                         ;
let canvas                         = null;
let context                                           = null;

scope.onmessage = async (event                   ) => {
  const { bitmap } = event.data;
  const { width, height } = bitmap;
  const started = performance.now();
  try {
    if (!canvas || canvas.width !== width || canvas.height !== height) {
      canvas = new OffscreenCanvas(width, height);
      context = canvas.getContext("2d", { willReadFrequently: true });
    }
    context .drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixels = context .getImageData(0, 0, width, height).data;
    const response = await fetch(`/api/hand?w=${width}&h=${height}`, { method: "POST", body: pixels, headers: { "Content-Type": "application/octet-stream" } });
    const result = (await response.json())                                                      ;
    if (!response.ok || !result.hands) throw new Error(result.error ?? "Bộ nhận diện tay không phản hồi.");
    scope.postMessage({ hands: result.hands, visionMs: result.ms ?? 0, roundTripMs: performance.now() - started });
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};

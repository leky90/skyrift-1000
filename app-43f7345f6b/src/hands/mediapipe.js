// Mở thư viện MediaPipe trong một luồng riêng: khoá mạng, tải file có báo tiến độ, và nạp chương trình WebAssembly.
// File này chạy trong worker nên không dùng alias "@/...".
import { lockNetwork } from "./network-lock.js";

const LOADER = "vision_wasm_module_internal.js";
const PROGRAM = "vision_wasm_module_internal.wasm";

const scope = self                                                                       ;

                       
                                                                 
                       
                          
 

                            
                                                                                                 
                                                                                       
                                                        
                  
 

export async function openMediaPipe(base        , models                   , onBytes                         = () => {})                     {
  lockNetwork(scope);
  quietNotes();
  const [library, loader, program, ...weights] = await Promise.all([import(`${base}vision_bundle.mjs`), import(base + LOADER), ...[PROGRAM, ...models].map((file) => download(base + file, onBytes))]);
  const address = URL.createObjectURL(new Blob([program], { type: "application/wasm" }));
  return {
    create: (task, index, options) => {
      // MediaPipe lấy hàm khởi tạo ở biến toàn cục rồi xoá đi, nên phải đặt lại trước mỗi lần tạo.
      scope.ModuleFactory = loader.default;
      // Chạy trên CPU để nhường toàn bộ GPU cho hình ảnh của game.
      const all              = { baseOptions: { modelAssetBuffer: weights[index], delegate: "CPU" }, runningMode: "VIDEO", ...options };
      return library[task].createFromOptions({ wasmLoaderPath: base + LOADER, wasmBinaryPath: address }, all);
    },
    release: () => URL.revokeObjectURL(address),
  };
}

async function download(url        , onBytes                        )                                   {
  const response = await scope.fetch(url);
  if (!response.ok || !response.body) throw new Error(`Không tải được ${url.slice(url.lastIndexOf("/") + 1)} (mã ${response.status}).`);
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

/** MediaPipe ghi cả thông báo bình thường ra kênh lỗi. Chuyển chúng về kênh gỡ lỗi để bảng điều khiển chỉ còn lỗi thật. */
function quietNotes()       {
  for (const level of ["warn", "error"]         ) {
    const show = console[level].bind(console);
    console[level] = (...args           ) => (/^(INFO:|I\d{4} )/.test(String(args[0])) ? console.debug(...args) : show(...args));
  }
}

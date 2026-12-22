# MediaPipe trong SKYRIFT 1000

Bản trên web dùng các file này để nhận diện bàn tay ngay trong trình duyệt. Đây là bản gốc của Google, không sửa đổi.

- Gói `@mediapipe/tasks-vision` phiên bản 1.5.0, lấy từ https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz
- Mô hình `hand_landmarker.task` (float16), lấy từ https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task
- Giấy phép Apache 2.0, xem `LICENSE`. Thông báo về các phần mềm kèm theo nằm trong `NOTICE`.

MediaPipe có sẵn phần gửi số liệu sử dụng về Google. Game khoá phần này nên số liệu không được gửi đi.

| File | SHA-256 |
| --- | --- |
| `vision_bundle.mjs` | `841243fae6e875aabc14ee1578edb8ca3eb718aaa2914685dedb9ad198a5e43e` |
| `vision_wasm_module_internal.js` | `359a23ccd39f2f4184bc5938d5788c859eff7f0760c36dc29b5facc3522210c8` |
| `vision_wasm_module_internal.wasm` | `9551169cf8ba633aef26ce709ec4fc9084540b119706440f66ce8f967418cf1a` |
| `hand_landmarker.task` | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |
| `LICENSE` | `8707eef0533987efc5b155d64761eeb6e20793f50b9bd1a68dad1cf4719d0ed8` |
| `NOTICE` | `44210917e6f97ec62d50fdf5910325779fa61b3007cbeaf688476ebeffd043db` |

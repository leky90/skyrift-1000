// Game đang chạy từ máy chủ cục bộ hay từ bản tĩnh trên web.

/** Bản tĩnh không có bộ nhận diện của macOS nên không dùng camera. scripts/build-pages.ts gắn dấu hiệu này vào trang. */
export const HAS_CAMERA = document.documentElement.dataset.build !== "static";

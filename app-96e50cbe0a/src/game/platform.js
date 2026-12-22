// Game đang chạy từ máy chủ trên máy Mac hay từ bản tĩnh trên web.

const { hands, handsBytes } = document.documentElement.dataset;

/**
 * Bản tĩnh mang theo MediaPipe để nhận diện tay ngay trong trình duyệt; scripts/build-pages.ts gắn địa chỉ và dung lượng vào trang.
 * Bản trên máy Mac dùng bộ nhận diện của macOS nên giá trị này là null.
 */
export const WEB_HANDS = hands ? { base: new URL(hands, document.baseURI).href, bytes: Number(handsBytes) } : null;

/** Tách người khỏi nền và khớp toàn thân cần bộ nhận diện của macOS. */
export const HAS_PERSON = WEB_HANDS === null;

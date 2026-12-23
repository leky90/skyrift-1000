// Ngôn ngữ đang dùng và bảng chữ của nó. Nơi nào cần chữ thì gọi t() ngay lúc hiện ra, để đổi ngôn ngữ là chữ đổi theo.
// Không dùng file này trong worker: mỗi worker có một bản riêng nên không biết người chơi đã đổi ngôn ngữ.
import { en } from "@/i18n/en.js";
import { vi } from "@/i18n/vi.js";

                                   
                              

/** Tên từng ngôn ngữ, luôn viết bằng chính ngôn ngữ đó để ai cũng tìm thấy ngôn ngữ của mình. */
export const LANGUAGE_NAMES                           = { en: "English", vi: "Tiếng Việt" };
export const LANGUAGES = Object.keys(LANGUAGE_NAMES)              ;

const TABLES                          = { en, vi };
let language           = "vi";

export const t = ()        => TABLES[language];

export function setLanguage(next          )       {
  language = next;
}

export const otherLanguage = (now          )           => (now === "vi" ? "en" : "vi");

/** Người chơi có đọc tiếng Việt thì dùng tiếng Việt, còn lại dùng tiếng Anh. */
export const preferredLanguage = (wanted                   )           => (wanted.some((tag) => /^vi\b/i.test(tag)) ? "vi" : "en");

/** Lỗi có lời báo viết cho người chơi. Các lỗi khác chỉ ghi ở bảng điều khiển của trình duyệt. */
export class PlayerError extends Error {}

// Gắn chữ của ngôn ngữ đang dùng vào index.html. Trang chỉ ghi tên mục, còn câu chữ nằm trong vi.ts và en.ts.
import {                LANGUAGE_NAMES, LANGUAGES, otherLanguage, setLanguage, t } from "@/i18n/words.js";

                                                  

export function translatePage(language          )       {
  setLanguage(language);
  const { page } = t();
  document.documentElement.lang = language;
  document.querySelector                 ("meta[name=description]") .content = page.description;
  for (const element of document.querySelectorAll             ("[data-t]")) element.textContent = page[element.dataset.t           ];
  for (const element of document.querySelectorAll             ("[data-t-label]")) element.setAttribute("aria-label", page[element.dataset.tLabel           ]);
  const other = otherLanguage(language);
  for (const button of document.querySelectorAll             ("[data-action=language]")) {
    button.textContent = LANGUAGE_NAMES[other];
    button.lang = other;
  }
  const select = document.querySelector                   ("#set-language") ;
  if (select.options.length === 0) select.append(...LANGUAGES.map((tag) => new Option(LANGUAGE_NAMES[tag], tag)));
  select.value = language;
}

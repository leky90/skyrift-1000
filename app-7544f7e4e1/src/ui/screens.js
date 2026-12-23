// Các màn hình DOM: tải game, menu, hiệu chỉnh tay, tạm dừng, kết quả và cài đặt.
                                                      
                                             
                                                  
                                                              
import {                otherLanguage, t } from "@/i18n/words.js";

                                                                                                             

                                
                        
                           
                       
                                 
                                                       
                                  
                          
                                
                     
                      
                   
                           
                         
                           
                       
                            
                         
                                         
                                                                                                  
                                         
                                       
                    
                    
 

                               
                   
                
                 
                
                 
                   
                   
 

                             
                
                
               
                                                               
 

const find =                        (selector        )    => {
  const element = document.querySelector   (selector);
  if (!element) throw new Error(`Thiếu phần tử ${selector}`);
  return element;
};

export class Screens {
  current             = "loading";
                   settings          ;

  constructor(settings          , actions               ) {
    this.settings = settings;
    const handlers                                                      = {
      practice: actions.practice, lesson: (button) => actions.lesson(button.dataset.lesson            ),
      previous: () => actions.section(-1), next: () => actions.section(1), advance: actions.nextSection,
      slower: () => actions.speed(-1), faster: () => actions.speed(1),
      hands: actions.playHands, keyboard: actions.playKeyboard, resume: actions.resume, restart: actions.restart, home: actions.home,
      camera: actions.toggleCamera, side: actions.swapCamera, backdrop: actions.nextBackdrop, suit: actions.nextSuit, viewpoint: actions.nextViewpoint, fullscreen: actions.fullscreen, language: () => actions.language(otherLanguage(settings.language)),
      settings: () => this.toggleSettings(true), close: () => this.toggleSettings(false),
    };
    for (const button of document.querySelectorAll                   ("button[data-action]")) {
      button.addEventListener("click", () => {
        actions.press();
        button.blur();
        handlers[button.dataset.action ]?.(button);
      });
      button.addEventListener("pointerenter", actions.hover);
    }
    this.bindSettings(actions);
  }

  show(name            )       {
    this.current = name;
    document.body.dataset.screen = name;
    for (const section of document.querySelectorAll             ("section[data-name]")) section.hidden = section.dataset.name !== name;
    this.toggleSettings(false);
  }

  progress(done        , label        )       {
    find                     ("#progress").value = done;
    find("#progress-label").textContent = label;
  }

  fail(message        )       {
    this.show("loading");
    find("#progress").hidden = true;
    find("#progress-label").textContent = message;
  }

  hands(status        , detail        , problem         )       {
    const box = find("#hands-status");
    if (box.textContent !== status) box.textContent = status;
    const more = find("#hands-detail");
    if (more.textContent !== detail) more.textContent = detail;
    find("section[data-name=hands]").classList.toggle("problem", problem);
  }

  /** Cập nhật ô chọn khi cài đặt bị đổi từ nơi khác, ví dụ nút Đổi góc hoặc Đổi nền. */
  syncCamera()       {
    find                   ("#set-camera").value = this.settings.cameraView;
    find                   ("#set-backdrop").value = this.settings.backdrop;
    find                   ("#set-suit").value = this.settings.suit;
    find("#photo-row").hidden = this.settings.backdrop !== "photo";
  }

  /** Cập nhật ô chọn và nút ở màn hình tạm dừng khi góc nhìn vừa đổi. */
  syncViewpoint()       {
    const { viewpoint } = this.settings;
    find                   ("#set-viewpoint").value = viewpoint;
    for (const button of document.querySelectorAll             ("[data-action=viewpoint]")) button.textContent = t().screen.viewpoint(t().viewpoints[viewpoint]);
  }

  /** Nút toàn màn hình đổi chữ theo trạng thái, và được ẩn khi trình duyệt không hỗ trợ. */
  fullscreen(state                       )       {
    document.body.dataset.fullscreen = state;
    for (const button of document.querySelectorAll             ("[data-action=fullscreen]")) button.textContent = state === "on" ? t().screen.leaveFullscreen : t().page.fullscreen;
  }

  best(text        )       {
    find("#best").textContent = text;
  }

  results(data                                                                                             )       {
    find("#result-title").textContent = data.title;
    find("#result-time").textContent = data.time;
    find("#result-note").textContent = data.note;
    find("section[data-name=results]").dataset.medal = data.medal;
    find("#result-rows").replaceChildren(...data.rows.map(([name, value]) => {
      const row = document.createElement("div");
      const term = document.createElement("dt");
      const detail = document.createElement("dd");
      term.textContent = name;
      detail.textContent = value;
      row.append(term, detail);
      return row;
    }));
  }

  /** Màn hình tạm dừng đổi nút theo việc đang đua hay đang luyện tập. */
  practicing(on         )       {
    document.body.dataset.practice = on ? "on" : "off";
  }

  /** Cập nhật bài, đoạn và tốc độ ở mọi màn hình có hiện chúng. */
  practice(info              )       {
    const fill = (selector        , text        )       => {
      for (const element of document.querySelectorAll             (selector)) element.textContent = text;
    };
    for (const button of document.querySelectorAll                   ("[data-lesson]")) button.setAttribute("aria-pressed", String(button.dataset.lesson === info.lesson));
    fill(".section-title", info.title);
    fill(".section-detail", info.detail);
    fill(".speed-value", info.speed);
    fill(".speed-detail", info.cruise);
    for (const button of document.querySelectorAll                   ("[data-action=slower]")) button.disabled = info.slowest;
    for (const button of document.querySelectorAll                   ("[data-action=faster]")) button.disabled = info.fastest;
  }

  review(data            )       {
    find("#review-title").textContent = data.title;
    find("#review-where").textContent = data.where;
    find("#review-note").textContent = data.note;
    find("#review-rows").replaceChildren(...data.rows.map(({ passed, name, text }) => {
      const row = document.createElement("li");
      const mark = document.createElement("span");
      const title = document.createElement("strong");
      const detail = document.createElement("p");
      row.dataset.passed = String(passed);
      mark.textContent = passed ? "✓" : "✗";
      mark.setAttribute("aria-label", passed ? t().practice.passedMark : t().practice.missedMark);
      title.textContent = name;
      detail.textContent = text;
      row.append(mark, title, detail);
      return row;
    }));
  }

          toggleSettings(open         )       {
    find("#settings").hidden = !open;
  }

          bindSettings(actions               )       {
    const s = this.settings;
    const range = (id        , key                                              )       => {
      const input = find                  (id);
      input.value = String(s[key]);
      input.addEventListener("input", () => {
        s[key] = Number(input.value);
        actions.change(s);
      });
    };
    range("#set-blur", "blur");
    range("#set-effects", "effects");
    range("#set-music", "music");
    range("#set-sensitivity", "sensitivity");
    const language = find                   ("#set-language");
    language.addEventListener("change", () => actions.language(language.value            ));
    const quality = find                   ("#set-quality");
    quality.value = s.quality;
    quality.addEventListener("change", () => {
      s.quality = quality.value                       ;
      actions.change(s);
    });
    const viewpoint = find                   ("#set-viewpoint");
    viewpoint.addEventListener("change", () => {
      s.viewpoint = viewpoint.value             ;
      this.syncViewpoint();
      actions.change(s);
    });
    this.syncViewpoint();
    const camera = find                   ("#set-camera");
    camera.value = s.cameraView;
    camera.addEventListener("change", () => {
      s.cameraView = camera.value                          ;
      actions.change(s);
    });
    const backdrop = find                   ("#set-backdrop");
    backdrop.addEventListener("change", () => {
      s.backdrop = backdrop.value            ;
      this.syncCamera();
      actions.change(s);
    });
    const suit = find                   ("#set-suit");
    suit.addEventListener("change", () => {
      s.suit = suit.value        ;
      actions.change(s);
    });
    const photo = find                  ("#set-photo");
    photo.addEventListener("change", () => {
      const file = photo.files?.[0];
      if (file) void actions.photo(file).then((problem) => (find("#photo-note").textContent = problem || t().screen.photoReady));
    });
    const skeleton = find                  ("#set-skeleton");
    skeleton.checked = s.skeleton;
    skeleton.addEventListener("change", () => {
      s.skeleton = skeleton.checked;
      actions.change(s);
    });
    this.syncCamera();
    const assist = find                  ("#set-assist");
    assist.checked = s.assist;
    assist.addEventListener("change", () => {
      s.assist = assist.checked;
      actions.change(s);
    });
  }
}

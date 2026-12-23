// Cài đặt và kỷ lục, chỉ lưu trong trình duyệt của người chơi.
import {                BACKDROPS } from "@/camera/backdrops.js";
import {            SUITS } from "@/camera/suit.js";
import {                LANGUAGES, preferredLanguage } from "@/i18n/words.js";
                                                        

/** Nhìn từ phía sau tàu hay từ ghế phi công. */
                                            

/** Vị trí ô camera nhỏ trên màn hình, hoặc ẩn hình nhưng vẫn lái bằng tay. */
                                                     

                           
                     
                       
                       
               
                  
                
                      
                  
                         
                                                                          
                     
                    
                                                            
             
                                                      
                        
 

export const DEFAULT_SETTINGS           = { language: "en", quality: "high", viewpoint: "chase", blur: 1, effects: 0.9, music: 0.6, sensitivity: 1, assist: true, cameraView: "right", backdrop: "blur", skeleton: true, suit: "off", practiceSpeed: 0.6 };

const SETTINGS_KEY = "skyrift.settings";
const BEST_KEY = "skyrift.best";

function read   (key        )           {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null")            ;
  } catch {
    return null;
  }
}

function write(key        , value         )       {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Chế độ ẩn danh có thể chặn lưu trữ; game vẫn chơi được, chỉ không nhớ cài đặt.
  }
}

export function loadSettings()           {
  const saved = read                   (SETTINGS_KEY) ?? {};
  const settings = { ...DEFAULT_SETTINGS, language: preferredLanguage(navigator.languages ?? []) };
  for (const key of Object.keys(settings)                      ) {
    if (typeof saved[key] === typeof settings[key]) Object.assign(settings, { [key]: saved[key] });
  }
  if (!LANGUAGES.includes(settings.language)) settings.language = preferredLanguage(navigator.languages ?? []);
  if (!["high", "medium", "low"].includes(settings.quality)) settings.quality = "high";
  if (!["chase", "cockpit"].includes(settings.viewpoint)) settings.viewpoint = "chase";
  if (!["left", "right", "hidden"].includes(settings.cameraView)) settings.cameraView = "right";
  if (!BACKDROPS.includes(settings.backdrop)) settings.backdrop = DEFAULT_SETTINGS.backdrop;
  if (!SUITS.includes(settings.suit)) settings.suit = DEFAULT_SETTINGS.suit;
  return settings;
}

export const saveSettings = (settings          )       => write(SETTINGS_KEY, settings);

export function loadBest()                {
  const best = read        (BEST_KEY);
  return typeof best === "number" && best > 0 ? best : null;
}

export const saveBest = (seconds        )       => write(BEST_KEY, seconds);

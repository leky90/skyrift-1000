// Ảnh nền riêng của người chơi: thu nhỏ rồi chỉ lưu trong trình duyệt trên máy này.

const PHOTO_KEY = "skyrift.photo";
const WIDTH = 640;
const HEIGHT = 480;

export function hasPhoto()          {
  try {
    return localStorage.getItem(PHOTO_KEY) !== null;
  } catch {
    return false;
  }
}

/** Cắt ảnh cho vừa khung camera rồi lưu lại. Báo lỗi nếu file không phải là ảnh đọc được. */
export async function savePhoto(file      )                {
  let image             ;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error("Không đọc được file này. Hãy chọn ảnh JPG hoặc PNG.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const scale = Math.max(WIDTH / image.width, HEIGHT / image.height);
  canvas.getContext("2d") .drawImage(image, (WIDTH - image.width * scale) / 2, (HEIGHT - image.height * scale) / 2, image.width * scale, image.height * scale);
  image.close();
  try {
    localStorage.setItem(PHOTO_KEY, canvas.toDataURL("image/jpeg", 0.86));
  } catch {
    throw new Error("Trình duyệt không cho lưu ảnh. Hãy thử lại ở cửa sổ thường, không ẩn danh.");
  }
}

export async function loadPhoto()                              {
  if (!hasPhoto()) return null;
  const image = new Image();
  image.src = localStorage.getItem(PHOTO_KEY) ;
  try {
    await image.decode();
    return await createImageBitmap(image);
  } catch {
    return null;
  }
}

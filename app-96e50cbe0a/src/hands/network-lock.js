// Khoá mạng cho luồng nhận diện tay trên web.
// MediaPipe có sẵn phần gửi số liệu sử dụng về Google. Khoá này để luồng chỉ đọc được file của chính trang game.
// CSP của trang không áp dụng cho luồng riêng, nên phải khoá ngay trong luồng.

                               
                                             
                      
 

const OTHER_CHANNELS = ["XMLHttpRequest", "WebSocket", "WebSocketStream", "EventSource", "WebTransport"];

export function lockNetwork(scope              )       {
  const open = scope.fetch.bind(scope);
  scope.fetch = async (input, init) => {
    const request = typeof input === "object" && "url" in input ? input : null;
    const url = new URL(request ? request.url : String(input), scope.location.href);
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    if (url.origin !== scope.location.origin || method !== "GET") throw new TypeError(`Luồng nhận diện tay không được kết nối tới ${url.origin}.`);
    return open(input, init);
  };
  for (const name of OTHER_CHANNELS) if (name in scope) Object.defineProperty(scope, name, { value: undefined });
}

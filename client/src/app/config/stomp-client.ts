import { Client } from "@stomp/stompjs";
import { ENTER_TIMEOUT } from "@/constants/room";

let client: Client | null = null;

const getWsUrl = (): string => {
  if (import.meta.env.DEV) {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}/ws`;
  }
  return import.meta.env.VITE_WS_URL;
};

export const getClient = (): Client => {
  if (!client) {
    client = new Client({
      brokerURL: getWsUrl(),
      reconnectDelay: 5000,
      // 응답 없이 멈춘 연결을 끝없이 기다리지 않는다
      connectionTimeout: ENTER_TIMEOUT,
      // 서버가 보내는 간격과 같다. 두 번 오지 않으면 끊긴 것으로 본다
      heartbeatIncoming: 5000,
      // 휴대폰에서 다른 앱에 다녀와 끊긴 소켓은 닫힐 때까지 기다리지 않고 버린다
      discardWebsocketOnCommFailure: true,
    });
  }
  return client;
};

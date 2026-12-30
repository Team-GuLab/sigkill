import { ws } from "msw";
import type { Player, RoomWebSocketMessage } from "@/api/room/types";
import { useUserStore } from "@/store/user-store";
import { findRoomById } from "./rooms";

const room = ws.link(`${location.origin.replace("http", "ws")}/ws`);

const OTHER_PLAYERS: Player[] = [
  {
    userId: 100_001,
    nickname: "귀여운 사자",
    look: { color: "PINK", accessory: "CAP" },
    status: "READY",
    role: "HOST",
    choiceNumber: 1,
  },
  {
    userId: 100_002,
    nickname: "슬픈 코끼리",
    look: { color: "GREEN", accessory: "GLASSES" },
    status: "NOT_READY",
    role: "GUEST",
    choiceNumber: 2,
  },
];

/** 방에 들어간 나. 내가 만든 방에는 다른 사람이 없으므로 방장이 된다 */
const createMe = (isHost: boolean): Player => ({
  ...useUserStore.getState().user!,
  status: isHost ? "READY" : "NOT_READY",
  role: isHost ? "HOST" : "GUEST",
  choiceNumber: 3,
});

const parseFrame = (frame: string) => {
  const [head, body] = frame.replace(/\0$/, "").split("\n\n");
  const [command, ...headers] = head.trim().split("\n");
  const header = (name: string) =>
    headers.find(line => line.startsWith(`${name}:`))?.slice(name.length + 1);
  return { command, header, body };
};

export const wsHandlers = [
  room.addEventListener("connection", ({ client }) => {
    /** 구독한 주소마다의 구독 번호 */
    const subscriptions = new Map<string, string>();
    let me: Player;

    const send = (destination: string, data: RoomWebSocketMessage) =>
      client.send(
        `MESSAGE\ndestination:${destination}\nsubscription:${subscriptions.get(destination)}\nmessage-id:${crypto.randomUUID()}\ncontent-type:application/json\n\n${JSON.stringify(data)}\0`,
      );

    const handleSend = (
      destination: string,
      body: { roomId: string; choiceNumber: number },
    ) => {
      const topic = `/topic/room/${body.roomId}`;

      switch (destination) {
        case "/app/room/join":
          // 대기방 정보는 바로 뒤에 오는 snapshot 요청에 답한다
          break;

        case "/app/room/snapshot": {
          const found = findRoomById(body.roomId);
          if (!found) break;
          const others = found.playerCount > 0 ? OTHER_PLAYERS : [];
          me = createMe(others.length === 0);
          const players = [...others, me];
          send("/user/queue/room", {
            type: "ROOM_SNAPSHOT",
            room: { ...found, hostId: players[0].userId },
            players,
          });
          break;
        }

        case "/app/room/ready":
          me = { ...me, status: "READY" };
          send(topic, { type: "PLAYER_READY", player: me, allReady: false });
          break;

        case "/app/room/unready":
          me = { ...me, status: "NOT_READY" };
          send(topic, { type: "PLAYER_UNREADY", player: me });
          break;

        case "/app/room/move":
          me = { ...me, choiceNumber: body.choiceNumber };
          send(topic, { type: "PLAYER_MOVE", player: me });
          break;

        default:
          console.warn(`[MSW] Unknown destination: ${destination}`);
      }
    };

    client.addEventListener("message", ({ data }) => {
      if (typeof data !== "string") return;
      const { command, header, body } = parseFrame(data);

      switch (command) {
        case "CONNECT":
          client.send("CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0");
          break;
        case "SUBSCRIBE":
          subscriptions.set(header("destination")!, header("id")!);
          break;
        case "SEND":
          handleSend(header("destination")!, JSON.parse(body));
          break;
        case "DISCONNECT":
          client.close();
          break;
      }
    });
  }),
];

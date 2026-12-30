export const ROUTE_PATHS = Object.freeze({
  LANDING: "/",
  ROOM_LIST: "/rooms",
  WAITING_ROOM: "/waiting-room/:roomId",
  GAME_ROOM: "/game/:gameId",
  INVITE: "/invite/:roomId",
  ADMIN: "/admin",
} as const);

export const ROUTE_GENERATORS = Object.freeze({
  WAITING_ROOM: (roomId: string | number) => `/waiting-room/${roomId}`,
  GAME_ROOM: (gameId: string | number) => `/game/${gameId}`,
  INVITE: (roomId: string | number) => `/invite/${roomId}`,
} as const);

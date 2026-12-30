import { http } from "msw";
import type { CreateRoomParams, RoomItem } from "@/api/room/types";
import { MAX_CAPACITY } from "@/constants/room";
import { useUserStore } from "@/store/user-store";
import { respond } from "../response";
import { findRoomById, mockRooms } from "./rooms";

export const roomHandlers = [
  // 방 목록 조회 API
  http.get("/api/v1/rooms", ({ request }) => {
    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") ?? 0);
    const size = Number(searchParams.get("size") ?? 6);
    const totalPages = Math.ceil(mockRooms.length / size);

    return respond({
      rooms: mockRooms.slice(page * size, (page + 1) * size),
      page,
      size,
      totalElements: mockRooms.length,
      totalPages,
      hasNext: page < totalPages - 1,
    });
  }),

  // 방 생성 API
  http.post("/api/v1/rooms", async ({ request }) => {
    const { roomTitle } = (await request.json()) as CreateRoomParams;
    const room: RoomItem = {
      roomId: `${mockRooms.length + 1}`,
      roomTitle,
      playerCount: 0,
      capacity: MAX_CAPACITY,
      status: "WAITING",
      canJoin: true,
    };
    mockRooms.unshift(room);

    return respond(
      { room: { ...room, hostId: useUserStore.getState().user?.userId } },
      { status: 201 },
    );
  }),

  // 방 입장 API
  http.post("/api/v1/rooms/:roomId/join", ({ params }) => {
    const room = findRoomById(params.roomId as string);
    if (!room) {
      return respond(null, {
        status: 404,
        code: "ROOM_NOT_FOUND",
        message: "존재하지 않는 방입니다.",
      });
    }
    if (!room.canJoin) {
      return respond(null, {
        status: 409,
        code: "ROOM_NOT_JOINABLE",
        message: "들어갈 수 없는 방입니다.",
      });
    }
    return respond(null);
  }),
];

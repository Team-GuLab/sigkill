import { request } from "@/api/http";
import { ENTER_TIMEOUT, MAX_CAPACITY } from "@/constants/room";
import type {
  CreateRoomParams,
  CreateRoomResponse,
  RoomListDto,
  WaitingRoom,
} from "./types";

export interface RoomListParams {
  page?: number;
  size?: number;
}

export const getRoomList = ({ page = 0, size = 6 }: RoomListParams = {}) =>
  request<RoomListDto>("GET", `/api/v1/rooms?page=${page}&size=${size}`);

export const createRoom = ({ roomTitle }: CreateRoomParams) =>
  request<CreateRoomResponse>("POST", "/api/v1/rooms", {
    roomTitle,
    capacity: MAX_CAPACITY,
  });

export const joinRoom = (roomId: string) =>
  request<WaitingRoom>(
    "POST",
    `/api/v1/rooms/${roomId}/join`,
    undefined,
    ENTER_TIMEOUT,
  );

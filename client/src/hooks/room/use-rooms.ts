import { useSuspenseQuery } from "@tanstack/react-query";
import { getRoomList, type RoomListParams } from "@/api/room";

export function useRooms(params: RoomListParams = {}) {
  return useSuspenseQuery({
    queryKey: ["rooms", params],
    queryFn: () => getRoomList(params),
    gcTime: 0,
    refetchInterval: 5000,
  });
}

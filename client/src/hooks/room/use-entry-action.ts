import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import type { Player } from "@/api/room/types";
import { publishMessage } from "@/app/config/web-socket-client";

/**
 * 대기방에 들어가자마자 대신 해 줄 일. 이동할 때 state로 넘긴다
 * - FILL_BOTS는 빠른 시작으로 만든 방에 봇을 채운다
 * - READY는 "한 판 더"를 누른 사람을 준비시킨다
 */
export interface EntryState {
  entryAction: "FILL_BOTS" | "READY" | null;
}

const BOT_COUNT = 3;

/** @param me - 방에 들어간 뒤의 나. 아직 들어가지 못했으면 undefined */
export const useEntryAction = (roomId: string, me: Player | undefined) => {
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const action = (state as EntryState | null)?.entryAction;
  const role = me?.role;

  useEffect(() => {
    if (!action || !role) return;
    if (action === "FILL_BOTS") {
      for (let i = 0; i < BOT_COUNT; i++) {
        publishMessage("/app/room/bot", { roomId });
      }
    } else if (role === "GUEST") {
      publishMessage("/app/room/ready", { roomId });
    }
    // 새로고침해도 되풀이하지 않는다
    navigate(pathname, { replace: true, state: null });
  }, [action, role, roomId, pathname, navigate]);
};

import type { Look } from "@/game3d/look";

export interface User {
  userId: number;
  nickname: string;
  look: Look;
}

/** 이용 통계에 남길 기기 정보 */
export interface DeviceInfo {
  browserId: string;
  screen: string;
  language: string;
  timezone: string;
}

/** 고칠 수 있는 내 정보 */
export type UpdateUserParams = Pick<User, "nickname" | "look">;

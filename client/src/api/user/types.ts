import type { Look } from "@/game3d/look";

export interface User {
  userId: number;
  nickname: string;
  look: Look;
}

/** 고칠 수 있는 내 정보 */
export type UpdateUserParams = Pick<User, "nickname" | "look">;

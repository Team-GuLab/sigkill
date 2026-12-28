export interface User {
  userId: number;
  nickname: string;
}

/** 고칠 수 있는 내 정보 */
export type UpdateUserParams = Pick<User, "nickname">;

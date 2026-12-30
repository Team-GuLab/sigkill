import { http } from "msw";
import type { UpdateUserParams } from "@/api/user/types";
import { DEFAULT_LOOK } from "@/game3d/look";
import { useUserStore } from "@/store/user-store";
import { respond } from "../response";

// 닉네임 생성을 위한 형용사와 명사 배열
const adjectives = [
  "뽀족한",
  "귀여운",
  "용감한",
  "똑똑한",
  "빠른",
  "느긋한",
  "화난",
  "즐거운",
  "수줍은",
  "명랑한",
];

const nouns = [
  "달맞이",
  "토끼",
  "고양이",
  "강아지",
  "펭귄",
  "코알라",
  "여우",
  "사슴",
  "다람쥐",
  "햄스터",
];

// 랜덤 닉네임 생성 함수
const generateRandomNickname = (): string => {
  const adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  return `${adjective} ${noun}`;
};

// 랜덤 사용자 ID 생성 함수 (1~10000 사이)
const generateRandomUserId = (): number => {
  return Math.floor(Math.random() * 10000) + 1;
};

export const userHandlers = [
  // 비회원 로그인 API
  http.post("/api/v1/users/guest-login", () =>
    respond({
      userId: generateRandomUserId(),
      nickname: generateRandomNickname(),
      look: DEFAULT_LOOK,
    }),
  ),

  // 내 정보 수정 API
  http.patch("/api/v1/users/me", async ({ request }) =>
    respond({
      ...useUserStore.getState().user,
      ...((await request.json()) as UpdateUserParams),
    }),
  ),
];

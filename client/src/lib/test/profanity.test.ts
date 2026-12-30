import { describe, expect, it } from "vitest";
import { hasProfanity } from "../profanity";

describe("hasProfanity", () => {
  it.each([
    ..."시발 씨발 개시발 시1발 시.발 병신아 개새끼 이새끼야 존나웃겨 지랄하네".split(
      " ",
    ),
    ..."ㅅㅂ ㅂㅅ아 ㅈㄴ FUCK f.u.c.k 섹스 sex 짱깨".split(" "),
    "시 발",
    "시 발 화남",
    "저 새 끼",
    "시\u3164발",
    "시발".normalize("NFD"),
    "Fuck You",
  ])("욕설을 찾는다: %s", text => {
    expect(hasProfanity(text)).toBe(true);
  });

  it.each([
    ..."출시발표 다시발견 임시발행 시발점 날씨발표 새끼고양이 새끼손가락 자위대 시바견 십팔".split(
      " ",
    ),
    ..."Essex unisex shiitake shitake cocktail Dickens peacock assassin ㅋㅋㅋ ㅇㅈ 개발자".split(
      " ",
    ),
    "",
    "다시 발표",
    "2시 발표",
    "보지 마",
    "가지마 보지마",
    "자지 않는 밤",
    "씹는 맛",
    "미친 실력",
    "음흉한 구렁이의 게임",
    ..."생존나라 무지개같은 건강간식 떡치즈 매일베이글 분야동아리 아저씨빨리 고양이새끼 3시발표 개시발표".split(
      " ",
    ),
    "번개같은 감자",
    "5개년 계획",
    "ㅅㅂㅅㅇ 초성퀴즈",
    "🎮 C++ 고수",
  ])("멀쩡한 말은 막지 않는다: %s", text => {
    expect(hasProfanity(text)).toBe(false);
  });
});

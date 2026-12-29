// 욕설을 놓치는 것보다 멀쩡한 말을 막는 것이 더 불편하므로, 애매한 말은 넣지 않는다.
// 구버전 사파리가 읽지 못하는 뒤 보기(?<!)는 쓰지 않는다
const PROFANITY = new RegExp(
  [
    // 다른 말에 들어갈 일이 없는 말
    "병신|븅신|지랄|좆|썅|섹스|씹새|느금마|니애미|엠창|보지년",
    "한남충|김치녀|틀딱|짱깨|쪽바리|fuck|bitch|nigg(er|a)",
    // "생존나라", "아저씨발"처럼 다른 말에 들어가기도 하므로 단어의 처음에 올 때만 막는다
    "(^|[^가-힣])([개아야]?시발(?!점|역|표|차|전|자동차|택시)|씨발|[시씨]팔|존나|[개이저]새끼|미친[년놈]|창녀|강간)",
    "(^|[^a-z])(sex|shit|dick|cunt|porn)(?![a-z])",
    // 초성 퀴즈는 막지 않는다
    "(^|[^ㄱ-ㅎ])(ㅅㅂ|ㅆㅂ|ㅂㅅ|ㅄ|ㅈㄹ|ㅈㄴ)(?![ㄱ-ㅎ])",
  ].join("|"),
  "i",
);

/** "시1발", "시.발"처럼 사이에 끼운 글자. 한글 채움 문자는 눈에 보이지 않는다 */
const FILLER = /[^\p{L}\s]|[\u115F\u1160\u3164\uFFA0]/gu;

/**
 * 다른 사람에게 보이는 이름과 방 제목에 욕설이 있는지 확인한다
 */
export const hasProfanity = (text: string) => {
  const words = text.normalize("NFC").replace(FILLER, "").trim().split(/\s+/);
  // "시 발"처럼 한 글자씩 띄운 것만 붙인다. "다시 발표"의 띄어쓰기는 남긴다
  const joined = words.reduce((sentence, word, i) => {
    const isSpacedLetter = word.length === 1 && words[i - 1].length === 1;
    return sentence + (isSpacedLetter ? "" : " ") + word;
  });
  return PROFANITY.test(joined);
};

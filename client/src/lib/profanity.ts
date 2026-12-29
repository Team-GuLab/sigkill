// 모두 막으려 하면 멀쩡한 말까지 막히므로 누가 봐도 욕설인 말만 둔다.
// 구버전 사파리가 읽지 못하는 뒤 보기(?<!)는 쓰지 않는다
const PROFANITY = new RegExp(
  [
    // "출시발표", "임시발행", "시발점", "날씨발표", "아저씨발"은 막지 않는다
    "(^|[^가-힣]|[개야아])시이*발(?!점|역|자동차|택시)",
    "(^|[^가-힣])시이*[팔빨]",
    "(^|[^날저])씨이*발|씨이*[팔빨]|씨바(?![가-힣])|썅|쌍[년놈]",
    "[병븅빙]신|지랄|존나|좆|좃[같까밥]|엿먹어",
    "(개|씹|이|저|호로|소|쥐)새끼|새끼(야|들아)|개[색섹쉐]끼|개새기|개같은",
    "씹[년놈창할새]|미친[년놈]|걸레[년놈]|창[녀년]|개년|잡[년놈]",
    "느금마|니[애에]미|니엄마|엠창|[애에][미비](뒤|없)",
    "섹스|섹파|강간|자위(행위|중|하|$)|야동|개보지|보지년|^[보자]지$|떡치",
    "짱깨|쪽[바발]리|김치녀|한남충|맘충|틀딱|일베|깜둥이",
    "ㅅㅂ|ㅆㅂ|ㅂㅅ|ㅄ|ㅈㄹ|ㅈㄴ|ㄴㄱㅁ",
    "fuck|shit(?!ake)|bitch|nigg(er|a)|pussy|cunt|asshole|faggot|motherf|porn",
    "(^|[^a-z])(sex|dick|cock)(?![a-z])|sibal|byungsin",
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

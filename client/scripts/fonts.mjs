/**
 * 화면에 쓰는 글자만 담은 Jua 글꼴 파일을 만든다.
 * 화면 문구, 닉네임 단어, 퀴즈를 바꾼 뒤 `npm run fonts`로 실행한다.
 * 다시 만들지 않아도 빠진 글자는 index.html의 구글 글꼴에서 받아 온다.
 */
import { glob, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const server = path.resolve(root, "../sigkill-server/src/main");
const out = path.join(root, "src/assets/fonts");
// 최신 브라우저로 요청해야 woff2를 준다
const BROWSER =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const sources = [];
for await (const file of glob("src/**/*.{ts,tsx}", { cwd: root })) {
  if (/__|\/test\//.test(file)) continue;
  const code = await readFile(path.join(root, file), "utf8");
  sources.push(code.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ""));
}
const nicknames = await readFile(
  path.join(
    server,
    "java/com/gulab/sigkillserver/domain/user/util/NicknameGenerator.java",
  ),
  "utf8",
);
sources.push(...nicknames.match(/"[^"]+"/g));
const quizzes = JSON.parse(
  await readFile(path.join(server, "resources/quiz/quiz.json"), "utf8"),
);

const ui = new Set([...sources.join("").match(/[가-힣]/g), "·"]);
// 자간은 같은 파일에 있는 글자끼리만 맞으므로 영문을 나누지 않는다
for (let code = 32; code < 127; code++) ui.add(String.fromCharCode(code));
const quiz = new Set(
  quizzes
    .flatMap(({ question, choices }) => [
      question,
      ...choices.map(({ text }) => text),
    ])
    .join(""),
);

const download = async (name, characters) => {
  const text = [...characters].sort().join("");
  const css = await fetch(
    `https://fonts.googleapis.com/css2?family=Jua&text=${encodeURIComponent(text)}`,
    { headers: { "User-Agent": BROWSER } },
  ).then(response => response.text());
  const url = css.match(/url\((.+?)\) format\('woff2'\)/)?.[1];
  if (!url) throw new Error(`글꼴을 받지 못했습니다: ${css.slice(0, 200)}`);
  const font = Buffer.from(await (await fetch(url)).arrayBuffer());
  await writeFile(path.join(out, `${name}.woff2`), font);
  console.log(`${name}: ${text.length}자, ${Math.round(font.length / 1000)}KB`);

  const range = [...text].map(
    char => `U+${char.codePointAt(0).toString(16).toUpperCase()}`,
  );
  return `@font-face {
  font-family: "Jua";
  font-display: swap;
  src: url("./${name}.woff2") format("woff2");
  unicode-range: ${range.join(", ")};
}
`;
};

await mkdir(out, { recursive: true });
const faces = [
  await download("jua-ui", ui),
  await download("jua-quiz", quiz.difference(ui)),
];
await writeFile(
  path.join(out, "jua.css"),
  `/* scripts/fonts.mjs가 만든다. 직접 고치지 않는다 */\n${faces.join("")}`,
);

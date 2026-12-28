/**
 * 게임 모델로 화면에 쓰는 그림(src/assets)과 공유 미리보기 그림(public/invite-card.jpg)을 다시 만든다.
 * palette.ts나 캐릭터 모양을 바꾼 뒤 `npm run images`로 실행한다. macOS와 Google Chrome이 필요하다.
 */
import { execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const server = await createServer({
  root,
  server: { port: 5199, open: false },
});
await server.listen();
// Playwright 기본 브라우저는 창 없이 WebGL을 쓸 수 없다
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-angle=metal", "--enable-gpu"],
});

try {
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0]);
  const images = await page.evaluate(async () => {
    const { render } = await import("/scripts/images.ts");
    return render();
  });
  for (const [name, url] of Object.entries(images)) {
    const file = path.join(root, "src/assets", name);
    await mkdir(path.dirname(file), { recursive: true });
    const image = Buffer.from(url.split(",")[1], "base64");
    if (!file.endsWith(".avif")) {
      await writeFile(file, image);
      continue;
    }
    const png = `${file}.png`;
    await writeFile(png, image);
    const options = ["-s", "format", "avif", "-s", "formatOptions", "60"];
    execFileSync("sips", [...options, png, "--out", file], { stdio: "ignore" });
    await rm(png);
  }
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto(new URL("/scripts/invite-card.html", page.url()).href);
  await page.evaluate(() => document.fonts.ready);
  const inviteCard = path.join(root, "public/invite-card.jpg");
  await page.screenshot({ path: inviteCard, type: "jpeg", quality: 88 });
  console.log(`그림 ${Object.keys(images).length}개를 만들었습니다.`);
} finally {
  await browser.close();
  await server.close();
}

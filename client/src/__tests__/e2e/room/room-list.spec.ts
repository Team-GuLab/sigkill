import { expect, test } from "@playwright/test";
import { login } from "../utils";

test.describe("방 목록 화면", () => {
  test("이름을 바꾸면 새로고침해도 유지되고 방에서도 보인다", async ({
    page,
  }) => {
    await login(page);
    await page.getByRole("button", { name: "이름 변경" }).click();
    await page.getByLabel("이름", { exact: true }).fill("새 이름");
    await page.getByRole("button", { name: "저장하기" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByText("새 이름", { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByText("새 이름", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "방 생성" }).click();
    await page.getByRole("button", { name: "생성하기" }).click();
    await expect(
      page.getByRole("heading", { name: "새 이름의 게임" }),
    ).toBeVisible();
    await expect(
      page.locator("span", { hasText: /^새 이름$/ }).first(),
    ).toBeVisible();
  });

  for (const roomCount of [0, 6]) {
    test(`휴대폰에서 방이 ${roomCount}개여도 스크롤이 생기지 않는다`, async ({
      page,
    }) => {
      const rooms = Array.from({ length: roomCount }, (_, i) => ({
        roomId: String(1000 + i),
        roomTitle: `방 ${i}`,
        playerCount: i + 1,
        capacity: 6,
        status: "WAITING",
      }));
      await page.route("**/api/v1/rooms?*", async route => {
        const response = await route.fetch();
        const body = await response.json();
        const totalPages = roomCount ? 2 : 0;
        await route.fulfill({
          json: { ...body, result: { ...body.result, rooms, totalPages } },
        });
      });
      // 주소창을 뺀 작은 휴대폰의 높이
      await page.setViewportSize({ width: 360, height: 600 });
      await login(page);

      await expect(page.getByRole("listitem")).toHaveCount(roomCount);
      await expect(
        page.getByText("방을 만들면 봇과 게임할 수 있습니다"),
      ).toBeVisible({ visible: roomCount === 0 });
      await expect(
        page.getByRole("button", { name: "방 생성" }),
      ).toBeInViewport({ ratio: 1 });
      const overflow = await page.evaluate(() =>
        [document.documentElement, document.querySelector("main")!].map(
          element => element.scrollHeight - element.clientHeight,
        ),
      );
      expect(overflow).toEqual([0, 0]);
    });
  }
});

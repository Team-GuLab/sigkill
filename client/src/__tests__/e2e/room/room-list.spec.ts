import { expect, test } from "@playwright/test";
import { createRoom, login } from "../utils";

test.describe("방 목록 화면", () => {
  test("이름과 외형을 바꾸면 새로고침해도 유지되고 방에서도 보인다", async ({
    page,
  }) => {
    await login(page);
    await page.getByRole("button", { name: "캐릭터 꾸미기" }).click();
    await page.getByLabel("이름", { exact: true }).fill("새 이름");
    await page.getByRole("radio", { name: "하늘" }).press("Space");
    await page.getByRole("radio", { name: "상어" }).press("Space");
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

  test("욕설이 들어간 이름과 방 제목은 쓸 수 없다", async ({ page }) => {
    await login(page);
    await page.getByRole("button", { name: "방 생성" }).click();
    await page.getByLabel("방 제목").fill("시1발 들어와");
    await page.getByRole("button", { name: "생성하기" }).click();
    await expect(
      page.getByText("방 제목에 쓸 수 없는 말이 들어 있습니다"),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/rooms$/);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "캐릭터 꾸미기" }).click();
    await page.getByLabel("이름", { exact: true }).fill("병신");
    await page.getByRole("button", { name: "저장하기" }).click();
    await expect(
      page.getByText("이름에 쓸 수 없는 말이 들어 있습니다"),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("빠른 시작은 들어갈 방이 없으면 봇이 있는 방을 만든다", async ({
    page,
  }) => {
    // 동시에 실행되는 다른 테스트의 방에 들어가지 않게 한다
    await page.route("**/api/v1/rooms?*", async route => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({
        json: { ...body, result: { ...body.result, rooms: [] } },
      });
    });
    await login(page);
    await page.getByRole("button", { name: "빠른 시작" }).click();

    await expect(page.getByText("4/6")).toBeVisible();
    await expect(page.getByRole("button", { name: "게임 시작" })).toBeEnabled();
    // 새로고침해도 봇이 더 늘지 않는다
    await page.reload();
    await expect(page.getByText("4/6")).toBeVisible();
  });

  test("빠른 시작은 기다리는 방이 있으면 그 방에 들어간다", async ({
    page,
    browser,
  }) => {
    await login(page);
    const roomId = await createRoom(page);

    const context = await browser.newContext();
    const guest = await context.newPage();
    await guest.route("**/api/v1/rooms?*", async route => {
      const url = new URL(route.request().url());
      url.searchParams.set("size", "100");
      const response = await route.fetch({ url: url.href });
      const body = await response.json();
      const rooms = body.result.rooms.filter(
        (room: { roomId: string }) => room.roomId === roomId,
      );
      await route.fulfill({
        json: { ...body, result: { ...body.result, rooms } },
      });
    });
    await login(guest);
    await guest.getByRole("button", { name: "빠른 시작" }).click();

    await expect(guest).toHaveURL(new RegExp(`/waiting-room/${roomId}`));
    await expect(guest.getByText("2/6")).toBeVisible();
    await context.close();
  });

  test("보던 페이지가 없어지면 마지막 페이지로 돌아온다", async ({ page }) => {
    let roomCount = 7;
    await page.route("**/api/v1/rooms?*", async route => {
      const pageNumber = Number(
        new URL(route.request().url()).searchParams.get("page"),
      );
      const response = await route.fetch();
      const body = await response.json();
      const rooms = Array.from({ length: roomCount }, (_, i) => ({
        roomId: String(1000 + i),
        roomTitle: `방 ${i}`,
        playerCount: 1,
        capacity: 6,
        status: "WAITING",
        canJoin: true,
      })).slice(pageNumber * 6, (pageNumber + 1) * 6);
      const totalPages = Math.ceil(roomCount / 6);
      await route.fulfill({
        json: { ...body, result: { ...body.result, rooms, totalPages } },
      });
    });
    await login(page);
    await page
      .getByRole("navigation", { name: "페이지" })
      .getByRole("button", { name: "2" })
      .click();
    await expect(page.getByRole("listitem")).toHaveCount(1);

    roomCount = 3;
    await expect(page.getByRole("listitem")).toHaveCount(3);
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
        canJoin: i + 1 < 6,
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
      await expect(page.getByText("혼자서도 할 수 있어요!")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "방 생성" }),
      ).toBeInViewport({ ratio: 1 });
      await expect(
        page.getByRole("button", { name: "빠른 시작" }),
      ).toBeInViewport({ ratio: 1 });
      // 글꼴이 늦게 적용되면 줄이 높아진다
      await page.evaluate(() => document.fonts.load("1rem Jua", "방 0"));
      const overflow = await page.evaluate(() =>
        [document.documentElement, document.querySelector("main")!].map(
          element => element.scrollHeight - element.clientHeight,
        ),
      );
      expect(overflow).toEqual([0, 0]);
    });
  }
});

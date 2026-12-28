import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { ROUTE_PATHS } from "@/routes/paths";
import { expectToBeVisibleInToast, setupRoom } from "../utils";

test.describe("대기방 관련 웹소켓(STOMP) 이벤트 처리", () => {
  let contextB: BrowserContext;
  let pageB: Page;

  test.afterEach(async ({ page }) => {
    // 두 사용자 모두 정리
    await page
      .getByRole("button", { name: "나가기" })
      .click({ timeout: 3000 })
      .catch(() => {});
  });

  test.describe("플레이어 입장", () => {
    test("사용자 B가 방에 입장하면 참가자 수가 늘어난다", async ({
      page,
      browser,
    }) => {
      ({ contextB, pageB } = await setupRoom(page, browser));

      await expect(page.getByText("2/6")).toBeVisible();

      await contextB.close();
    });
  });

  test.describe("플레이어 퇴장", () => {
    test("사용자 B가 방에서 퇴장하면 참가자 수가 줄어든다", async ({
      page,
      browser,
    }) => {
      ({ contextB, pageB } = await setupRoom(page, browser));

      await expect(page.getByText("2/6")).toBeVisible();
      await pageB.getByRole("button", { name: "나가기" }).click();

      await expect(page.getByText("1/6")).toBeVisible();

      await contextB.close();
    });
  });

  test.describe("새로고침", () => {
    test("사용자 B가 새로고침해도 방에 남는다", async ({ page, browser }) => {
      ({ contextB, pageB } = await setupRoom(page, browser));

      await pageB.reload();

      await expect(pageB.getByText("2/6")).toBeVisible();
      await expect(page.getByText("2/6")).toBeVisible();

      await contextB.close();
    });
  });

  test.describe("내보내기", () => {
    test("방장이 내보낸 사람은 방 목록으로 돌아가고 다시 들어올 수 없다", async ({
      page,
      browser,
    }) => {
      const { contextB, pageB, roomTitle } = await setupRoom(page, browser);
      await page.getByRole("button", { name: "참가자 내보내기" }).click();
      await page
        .getByRole("dialog")
        .getByRole("listitem")
        .getByRole("button")
        .click();

      await expectToBeVisibleInToast(pageB, "방장이 방에서 내보냈습니다.");
      await expect(pageB).toHaveURL(ROUTE_PATHS.ROOM_LIST);
      await expect(page.getByText("1/6")).toBeVisible();

      await pageB.getByText(roomTitle).first().click();
      await expectToBeVisibleInToast(pageB, "다시 들어갈 수 없습니다");
      await contextB.close();
    });
  });

  test.describe("방장 변경", () => {
    test("사용자 A가 나가면 사용자 B가 방장이 된다", async ({
      page,
      browser,
    }) => {
      ({ contextB, pageB } = await setupRoom(page, browser));

      await page.getByRole("button", { name: "나가기" }).click();

      await expect(
        pageB.getByRole("button", { name: "게임 시작" }),
      ).toBeVisible();

      await contextB.close();
    });
  });

  test.describe("플레이어 준비 완료", () => {
    test("사용자 B가 준비하면 READY 표시가 보인다", async ({
      page,
      browser,
    }) => {
      ({ contextB, pageB } = await setupRoom(page, browser));

      await pageB.getByRole("button", { name: "준비" }).click();

      await expect(page.getByText("READY")).toBeVisible();

      await contextB.close();
    });
  });

  test.describe("플레이어 준비 취소", () => {
    test("사용자 B가 준비 취소하면 READY 표시가 사라진다", async ({
      page,
      browser,
    }) => {
      ({ contextB, pageB } = await setupRoom(page, browser));

      await pageB.getByRole("button", { name: "준비" }).click();
      await expect(page.getByText("READY")).toBeVisible();
      await pageB.getByRole("button", { name: "준비 취소" }).click();

      await expect(page.getByText("READY")).toBeHidden();

      await contextB.close();
    });
  });
});

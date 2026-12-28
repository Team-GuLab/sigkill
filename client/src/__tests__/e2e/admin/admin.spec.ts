import { expect, test, type Page } from "@playwright/test";
import { ROUTE_PATHS } from "@/routes/paths";
import { login } from "../utils";

/** 서버의 src/test/resources/config/application.yml에 있는 비밀번호 */
const PASSWORD = "test-admin";

const enterAdmin = async (page: Page) => {
  await page.goto(ROUTE_PATHS.ADMIN);
  await page.getByLabel("비밀번호").fill(PASSWORD);
  await page.getByRole("button", { name: "들어가기" }).click();
  await expect(page.getByText("첫 판 완료율")).toBeVisible();
};

test.describe("관리자 페이지", () => {
  // 배포된 서버의 비밀번호는 모른다
  test.skip(
    ({ baseURL }) => !baseURL?.includes("localhost"),
    "로컬 서버에서만 실행",
  );

  test("비밀번호가 틀리면 들어갈 수 없다", async ({ page }) => {
    await page.goto(ROUTE_PATHS.ADMIN);
    await page.getByLabel("비밀번호").fill("wrong");
    await page.getByRole("button", { name: "들어가기" }).click();

    await expect(page.getByText("비밀번호가 맞지 않습니다")).toBeVisible();
    await expect(page.getByText("첫 판 완료율")).toBeHidden();
  });

  test("관리자로 들어온 브라우저는 개발자로 표시되고, 다른 방문자도 표시할 수 있다", async ({
    page,
    browser,
  }) => {
    // Arrange: 두 브라우저가 게임에 들어온다
    const nicknameOf = (target: Page) =>
      target.evaluate(
        () =>
          JSON.parse(localStorage.getItem("user-storage")!).state.user.nickname,
      );
    await login(page);
    const myNickname = await nicknameOf(page);
    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    await login(guest);
    const guestNickname = await nicknameOf(guest);
    await guestContext.close();

    // Act
    await enterAdmin(page);

    // Assert: 내 기록은 빠지고 다른 사람만 보인다
    const row = (nickname: string) =>
      page.getByRole("row").filter({ hasText: nickname }).first();
    await expect(row(guestNickname)).toBeVisible();
    await expect(row(myNickname)).toBeHidden();
    await page.getByLabel("개발자 포함").check();
    await expect(row(myNickname)).toContainText("개발자 해제");

    // Act: 다른 사람도 개발자로 표시한다
    await row(guestNickname)
      .getByRole("button", { name: "개발자로 표시" })
      .click();
    await expect(row(guestNickname)).toContainText("개발자 해제");
    await page.getByLabel("개발자 포함").uncheck();

    // Assert
    await expect(row(guestNickname)).toBeHidden();
  });
});

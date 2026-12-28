import { expect, test } from "@playwright/test";
import { ROUTE_PATHS } from "@/routes/paths";
import { expectToBeVisibleInToast } from "./utils";

test("로그인하기 전에도 메인 화면에서 피드백을 보낼 수 있다", async ({
  page,
}) => {
  await page.goto(ROUTE_PATHS.LANDING);
  await page.getByRole("button", { name: "피드백" }).click();
  await expect(page.getByRole("button", { name: "보내기" })).toBeDisabled();
  await page.getByLabel("피드백 내용").fill("재밌어요");
  await page.getByRole("button", { name: "보내기" }).click();

  await expectToBeVisibleInToast(page, "피드백 고맙습니다!");
  await expect(page.getByRole("dialog")).toBeHidden();
});

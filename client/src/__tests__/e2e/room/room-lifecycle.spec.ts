import { expect, test, type Browser, type Page } from "@playwright/test";
import { ROUTE_GENERATORS, ROUTE_PATHS } from "@/routes/paths";
import { addBots, createRoom, expectToBeVisibleInToast, login } from "../utils";

/** 연결이 끊긴 플레이어를 테스트 서버가 내보내는 5초보다 넉넉히 긴 시간(ms) */
const AFTER_GRACE = 7000;

/** 다섯 문제를 모두 풀고 결과가 나올 때까지의 시간(ms). 모두 탈락하면 더 일찍 끝난다 */
const GAME_DURATION = 130_000;

const toasts = (page: Page) => page.locator("[data-sonner-toast]");

/** 다른 브라우저를 쓰는 사용자를 연다 */
const openAnother = async (browser: Browser) =>
  (await browser.newContext()).newPage();

/** 초대 링크로 방에 들어간다 */
const enterByInvite = async (page: Page, roomId: string) => {
  await page.goto(ROUTE_GENERATORS.INVITE(roomId));
  await page.getByRole("button", { name: "방 참가하기" }).click();
  await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
};

/** 방장이 만든 방에 손님이 들어온 상태를 만든다 */
const setupHostAndGuest = async (host: Page, browser: Browser) => {
  await login(host);
  const roomId = await createRoom(host);
  const guest = await openAnother(browser);
  await enterByInvite(guest, roomId);
  await expect(guest.getByText("2/6")).toBeVisible();
  await expect(host.getByText("2/6")).toBeVisible();
  return { roomId, guest };
};

const startGame = async (host: Page, guest: Page) => {
  await guest.getByRole("button", { name: "준비" }).click();
  await host.getByRole("button", { name: "게임 시작" }).click();
  await expect(host).toHaveURL(/\/game\//);
  await expect(guest).toHaveURL(/\/game\//);
};

test.describe("방에서 튕기거나 갇히던 버그", () => {
  test.setTimeout(90_000);
  test.use({ actionTimeout: 15_000 });

  test("방이 가득 차면 봇 추가 버튼이 잠기고 방장은 방에 남는다", async ({
    page,
  }) => {
    await login(page);
    const roomId = await createRoom(page);

    await addBots(page, 5);

    await expect(page.getByRole("button", { name: "봇 추가" })).toBeDisabled();
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
    await expect(toasts(page)).toHaveCount(0);
  });

  test("봇 추가를 연타해도 방에서 튕기지 않는다", async ({ page }) => {
    await login(page);
    const roomId = await createRoom(page);

    // 화면이 바뀌기 전에 정원보다 많이 누른다
    await page.getByRole("button", { name: "봇 추가" }).evaluate(button => {
      for (let i = 0; i < 12; i++) (button as HTMLButtonElement).click();
    });

    await expect(page.getByText("6/6")).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
    await expect(page.getByText("6/6")).toBeVisible();
  });

  test("혼자 있는 방에서 새로고침해도 방장으로 남는다", async ({ page }) => {
    await login(page);
    const roomId = await createRoom(page);
    await addBots(page, 1);

    await page.reload();

    await expect(page.getByText("2/6")).toBeVisible();
    await page.waitForTimeout(AFTER_GRACE);
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
    await expect(page.getByText("2/6")).toBeVisible();
    await expect(page.getByRole("button", { name: "게임 시작" })).toBeVisible();
  });

  test("대기방에서 연결이 끊기면 같은 방에 다시 연결한다", async ({ page }) => {
    // 화면이 연 소켓을 붙잡아 두었다가 비정상 종료 코드로 끊는다
    await page.addInitScript(() => {
      const NativeWebSocket = window.WebSocket;
      window.WebSocket = class extends NativeWebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          if (String(url).endsWith("/ws")) {
            window.addEventListener("drop-connection", () => this.close(4001));
          }
        }
      };
    });
    await login(page);
    const roomId = await createRoom(page);

    for (let i = 0; i < 2; i++) {
      await page.evaluate(() =>
        window.dispatchEvent(new Event("drop-connection")),
      );
      await expect(toasts(page)).toHaveText("다시 연결하는 중");
      await expect(toasts(page)).toHaveCount(0);
    }

    await addBots(page, 1);
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
  });

  test("다른 앱에 다녀온 사이 연결이 멈췄으면 바로 다시 연결한다", async ({
    page,
  }) => {
    // 끊겼다는 소식 없이 지금 연결의 응답만 멈춘다
    await page.addInitScript(() => {
      const NativeWebSocket = window.WebSocket;
      window.WebSocket = class extends NativeWebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          let isStalled = false;
          this.addEventListener("message", event => {
            if (isStalled) event.stopImmediatePropagation();
          });
          window.addEventListener("stall-connection", () => {
            isStalled = true;
          });
        }
      };
    });
    await login(page);
    const roomId = await createRoom(page);

    await page.evaluate(() => {
      window.dispatchEvent(new Event("stall-connection"));
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect(toasts(page)).toHaveText("다시 연결하는 중");
    await expect(toasts(page)).toHaveCount(0);
    await addBots(page, 1);
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
  });

  test("인터넷이 돌아왔다는 소식을 놓쳐도 빠른 시작이 된다", async ({
    page,
    context,
  }) => {
    await page.addInitScript(() =>
      window.addEventListener(
        "online",
        event => event.stopImmediatePropagation(),
        { capture: true },
      ),
    );
    await login(page);

    await context.setOffline(true);
    await page.getByRole("button", { name: "빠른 시작" }).click();
    await expect(toasts(page)).toHaveText("서버에 연결하지 못했습니다.");
    await context.setOffline(false);
    await page.getByRole("button", { name: "빠른 시작" }).click();

    await expect(page).toHaveURL(/\/waiting-room\//);
  });

  test("새로고침 뒤 소켓 연결이 멈춰도 같은 방으로 돌아온다", async ({
    page,
  }) => {
    await login(page);
    const roomId = await createRoom(page);
    // 다음 연결 한 번만 응답 없이 멈춘다
    let socketCount = 0;
    await page.routeWebSocket(/\/ws$/, socket => {
      if (++socketCount > 1) socket.connectToServer();
    });

    await page.reload();

    await expect(toasts(page)).toHaveText("다시 연결하는 중");
    await expect(toasts(page)).toHaveCount(0);
    expect(socketCount).toBe(2);
    await addBots(page, 1);
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
  });

  test("새로고침 뒤 입장 요청이 멈춰도 같은 방으로 돌아온다", async ({
    page,
  }) => {
    await login(page);
    const roomId = await createRoom(page);
    // 다음 요청 한 번만 응답 없이 멈춘다
    await page.route("**/api/v1/rooms/*/join", () => {}, { times: 1 });

    await page.reload();

    await expect(toasts(page)).toHaveText("다시 연결하는 중");
    await expect(toasts(page)).toHaveCount(0);
    await addBots(page, 1);
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
  });

  test("로그인한 사용자가 대기방 주소로 바로 들어갈 수 있다", async ({
    page,
    browser,
  }) => {
    await login(page);
    const roomId = await createRoom(page);
    const guest = await openAnother(browser);
    await login(guest);

    await guest.goto(ROUTE_GENERATORS.WAITING_ROOM(roomId));

    await expect(page.getByText("2/6")).toBeVisible();
    await expect(guest.getByRole("button", { name: "나가기" })).toBeVisible();
    await expect(guest).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));
    await expect(toasts(guest)).toHaveCount(0);

    await guest.context().close();
  });

  test("탭 하나를 닫아도 남은 탭은 방에 있고, 한 탭에서 나가면 함께 나간다", async ({
    page,
  }) => {
    await login(page);
    const roomId = await createRoom(page);
    const openTab = async () => {
      const tab = await page.context().newPage();
      await tab.goto(ROUTE_GENERATORS.WAITING_ROOM(roomId));
      await expect(tab.getByText("1/6")).toBeVisible();
      return tab;
    };

    await (await openTab()).close();
    await page.waitForTimeout(AFTER_GRACE);
    await addBots(page, 1);
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(roomId));

    const tab = await page.context().newPage();
    await tab.goto(ROUTE_GENERATORS.WAITING_ROOM(roomId));
    await expect(tab.getByText("2/6")).toBeVisible();
    await tab.getByRole("button", { name: "나가기" }).click();
    await expect(page).toHaveURL(ROUTE_PATHS.ROOM_LIST);
  });

  test("게임 시작을 연타해도 요청은 한 번만 간다", async ({ page }) => {
    let startCount = 0;
    page.on("websocket", socket =>
      socket.on("framesent", ({ payload }) => {
        if (payload.includes("/app/room/start")) startCount++;
      }),
    );
    await login(page);
    await createRoom(page);
    await addBots(page, 1);
    const startButton = page.getByRole("button", { name: "게임 시작" });
    await expect(startButton).toBeEnabled();

    await startButton.evaluate(async button => {
      for (let i = 0; i < 10; i++) {
        (button as HTMLButtonElement).click();
        await new Promise(resolve => setTimeout(resolve, 5));
      }
    });

    await expect(page).toHaveURL(/\/game\//);
    expect(startCount).toBe(1);
    await expect(toasts(page)).toHaveCount(0);
  });

  test("Enter로 방을 만든다", async ({ page }) => {
    await login(page);
    await page.getByRole("button", { name: "방 생성" }).click();
    const title = page.getByLabel("방 제목");

    await title.fill("엔터로 만들기");
    await title.press("Enter");
    await expect(page).toHaveURL(/\/waiting-room\//);
  });

  for (const [name, input] of [
    ["비워 두면", ""],
    ["공백만 적으면", "   "],
  ]) {
    test(`제목을 ${name} 안내된 기본 제목으로 방을 만든다`, async ({
      page,
    }) => {
      await login(page);
      await page.getByRole("button", { name: "방 생성" }).click();
      const title = page.getByLabel("방 제목");
      await expect(title).toHaveAttribute("placeholder", /.+의 게임$/);
      const defaultTitle = await title.getAttribute("placeholder");

      await title.fill(input);
      await page.getByRole("button", { name: "생성하기" }).click();
      await expect(page).toHaveURL(/\/waiting-room\//);
      await expect(
        page.getByRole("heading", { name: defaultTitle! }),
      ).toBeVisible();
    });
  }

  test("로그인이 만료됐으면 다시 로그인한 뒤 그 방으로 돌아간다", async ({
    page,
  }) => {
    await login(page);
    const roomId = await createRoom(page);
    // 서버가 다시 켜져 사용자 정보가 사라진 상황
    await page.route("**/api/v1/rooms/*/join", route =>
      route.fulfill({
        status: 404,
        json: { code: "USER_NOT_FOUND", message: "", result: null },
      }),
    );

    await page.reload();
    await expect(page).toHaveURL(ROUTE_GENERATORS.INVITE(roomId));
  });

  test("게임 중에 주소로 나가도 새 방을 바로 만들 수 있다", async ({
    page,
  }) => {
    await login(page);
    await createRoom(page);
    await addBots(page, 1);
    await page.getByRole("button", { name: "게임 시작" }).click();
    await expect(page.getByText("1/5")).toBeVisible({ timeout: 20_000 });

    await page.goto(ROUTE_PATHS.ROOM_LIST);
    const newRoomId = await createRoom(page);

    await page.waitForTimeout(AFTER_GRACE);
    await expect(page).toHaveURL(ROUTE_GENERATORS.WAITING_ROOM(newRoomId));
    await expect(page.getByText("1/6")).toBeVisible();
  });

  test("게임 중에 새로고침하면 하던 판으로 돌아와 끝까지 한다", async ({
    page,
    browser,
  }) => {
    test.setTimeout(GAME_DURATION + 90_000);
    const { guest } = await setupHostAndGuest(page, browser);
    await startGame(page, guest);
    await expect(guest.getByText("1/5")).toBeVisible({ timeout: 20_000 });
    const gameUrl = guest.url();

    await guest.reload();
    await expect(guest).toHaveURL(gameUrl);
    await expect(guest.getByText("1/5")).toBeVisible();

    for (const player of [page, guest]) {
      await expect(player.getByText("게임 결과")).toBeVisible({
        timeout: GAME_DURATION,
      });
      await player.getByRole("button", { name: "한 판 더" }).click();
    }
    await expect(page.getByText("2/6")).toBeVisible();
    await expect(guest.getByText("2/6")).toBeVisible();

    await guest.context().close();
  });

  test("결과 화면에서 피드백을 보내고, 한 판 더 하거나 바로 나갈 수 있다", async ({
    page,
    browser,
  }) => {
    test.setTimeout(GAME_DURATION + 90_000);
    const { guest } = await setupHostAndGuest(page, browser);
    await startGame(page, guest);
    const rematch = page.getByRole("button", { name: "한 판 더" });
    await expect(rematch).toBeVisible({ timeout: GAME_DURATION + 20_000 });

    await page.getByRole("button", { name: "피드백" }).click();
    await page.getByLabel("피드백 내용").fill("재밌어요");
    await page.getByRole("button", { name: "보내기" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expectToBeVisibleInToast(page, "피드백 고맙습니다!");

    await guest.getByRole("button", { name: "한 판 더" }).click();
    await expect(
      guest.getByRole("button", { name: "준비 취소" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "나가기" }).click();
    await expect(page).toHaveURL(ROUTE_PATHS.ROOM_LIST);
    await expect(guest.getByText("1/6")).toBeVisible();

    await guest.context().close();
  });

  test("게임 중에 나간 사람은 게임이 끝나면 방에서 사라진다", async ({
    page,
    browser,
  }) => {
    test.setTimeout(GAME_DURATION + 90_000);
    const { guest } = await setupHostAndGuest(page, browser);
    await startGame(page, guest);
    await expect(page.getByText("1/5")).toBeVisible({ timeout: 20_000 });

    await guest.context().close();

    await expect(page.getByText("게임 결과")).toBeVisible({
      timeout: GAME_DURATION,
    });
    await page.getByRole("button", { name: "한 판 더" }).click();
    await expect(page.getByText("1/6")).toBeVisible({ timeout: 10_000 });
  });

  test("시작하자마자 한 명이 나가도 남은 사람은 게임을 한다", async ({
    page,
    browser,
  }) => {
    await login(page);
    const roomId = await createRoom(page);
    const guest = await openAnother(browser);
    // 로딩 완료를 보내기 전에 나간 상황
    await guest.routeWebSocket(/\/ws$/, socket => {
      const server = socket.connectToServer();
      socket.onMessage(message => {
        if (!String(message).includes("/app/game/load")) server.send(message);
      });
    });
    await enterByInvite(guest, roomId);
    await expect(page.getByText("2/6")).toBeVisible();

    await startGame(page, guest);
    await guest.context().close();

    await expect(page.getByText("1/5")).toBeVisible({ timeout: 20_000 });
  });
});

import { defineConfig, devices } from "@playwright/test";
import { loadEnv } from "vite";

const env = loadEnv("", process.cwd(), "");

/**
 * 테스트 대상
 * - SMOKE_TEST=true : VITE_APP_DOMAIN에 배포된 서버
 * - CI=true         : 빌드 결과물
 * - 기본값          : 로컬 dev 서버
 */
const isSmoke = !!process.env.SMOKE_TEST;
const isCI = !!process.env.CI;

const LOCAL_DEV_URL = "http://localhost:5173";
const LOCAL_SERVER_URL = "http://localhost:8080";
const CI_PREVIEW_URL = "http://localhost:4173";

export default defineConfig({
  testDir: ".//src/__tests__",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 1,
  workers: isCI ? 1 : undefined,
  reporter: "html",
  // 연결이 잠깐 멈추면 화면이 3초 뒤 다시 연결하므로 그보다 길게 기다린다
  expect: { timeout: 10_000 },
  use: {
    baseURL: isSmoke
      ? env.VITE_APP_DOMAIN
      : isCI
        ? CI_PREVIEW_URL
        : LOCAL_DEV_URL,
    trace: "on-first-retry",
  },

  webServer: isSmoke
    ? undefined
    : isCI
      ? {
          // CI: 빌드 결과물을 preview 서버로 기동
          command: "npm run build && npm run preview",
          url: CI_PREVIEW_URL,
          reuseExistingServer: false,
          timeout: 120_000,
        }
      : [
          // 로컬: API 서버와 dev 서버 기동 (이미 실행 중이면 재사용)
          // - VITE_API_DOMAIN을 정해 두었으면 그 서버를 쓰고 새로 켜지 않는다
          ...(env.VITE_API_DOMAIN
            ? []
            : [
                {
                  command: "./gradlew bootTestRun",
                  cwd: "../sigkill-server",
                  url: `${LOCAL_SERVER_URL}/actuator/health`,
                  reuseExistingServer: true,
                  timeout: 120_000,
                },
              ]),
          {
            command: "npm run dev",
            env: { VITE_API_DOMAIN: env.VITE_API_DOMAIN || LOCAL_SERVER_URL },
            url: LOCAL_DEV_URL,
            reuseExistingServer: true,
          },
        ],

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});

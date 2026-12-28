import path from "path";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";

// index.html의 공유 미리보기 그림 주소. 개발 서버는 배포할 때 자기 주소를 넣는다
process.env.VITE_APP_DOMAIN ??= "https://sigkill-quiz.kr";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [
      react({
        babel: {
          plugins: [["babel-plugin-react-compiler"]],
        },
      }),
      tailwindcss(),
    ],
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: "./src/__tests__/setup.ts",
      // *.spec.ts는 Playwright가 실행한다
      include: ["src/**/*.test.{ts,tsx}"],
    },
    build: {
      // 작은 캐릭터 그림들이 JS에 섞여 첫 화면이 무거워지지 않게 파일로 둔다
      assetsInlineLimit: 0,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      host: true,
      allowedHosts: true,
      proxy: {
        "/api": {
          target: `${env.VITE_API_DOMAIN}`,
          changeOrigin: true,
          secure: false,
          configure: proxy => {
            proxy.on("proxyRes", proxyRes => {
              const setCookie = proxyRes.headers["set-cookie"];
              if (setCookie) {
                proxyRes.headers["set-cookie"] = setCookie.map(cookie =>
                  cookie
                    .replace(/;\s*Secure/gi, "")
                    .replace(/;\s*SameSite=\w+/gi, "; SameSite=Lax"),
                );
              }
            });
          },
        },
        "/ws": {
          target: `${env.VITE_API_DOMAIN}`,
          ws: true,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});

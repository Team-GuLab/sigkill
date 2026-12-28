import { createRoot } from "react-dom/client";
import "./index.css";
import Router from "./routes";
import TanstackQueryClientProvider from "./app/provider/tanstack-query-client-provider";
import { enableMocking } from "./__mocks__";
import { reportError } from "./lib/report-error";
import { enableSound } from "./lib/sound";

window.addEventListener("error", event =>
  reportError(event.error ?? event.message),
);
window.addEventListener("unhandledrejection", event =>
  reportError(event.reason),
);
document.addEventListener("click", enableSound, { capture: true });

enableMocking().then(() => {
  createRoot(document.getElementById("root")!, {
    // 오류 화면으로 넘긴 오류는 window에 오지 않는다
    onCaughtError: error => {
      console.error(error);
      reportError(error);
    },
  }).render(
    // <StrictMode>
    <TanstackQueryClientProvider>
      <Router />
    </TanstackQueryClientProvider>,
    // </StrictMode>,
  );
});

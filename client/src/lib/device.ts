import type { DeviceInfo } from "@/api/user/types";

const BROWSER_ID_KEY = "browser-id";

/** 쿠키만 지운 사람을 알아볼 수 있게 브라우저 저장소에도 임의 ID를 둔다 */
const getBrowserId = () => {
  let id = localStorage.getItem(BROWSER_ID_KEY);
  if (!id) {
    // randomUUID는 https가 아닌 주소(같은 와이파이의 휴대폰으로 개발할 때)에 없다
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem(BROWSER_ID_KEY, id);
  }
  return id;
};

/** 이용 통계에 남길 기기 정보. 읽지 못해도 로그인은 되어야 한다 */
export const getDeviceInfo = (): DeviceInfo | undefined => {
  try {
    return {
      browserId: getBrowserId(),
      screen: `${screen.width}x${screen.height}@${Number(devicePixelRatio.toFixed(2))}`,
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  } catch {
    return undefined;
  }
};

import { useEffect, useState } from "react";

const INTERVAL = 5000;
const TIMEOUT = 4000;

/**
 * 서버까지 갔다 오는 시간(ms). 응답이 없으면 null
 * - 측정용 API가 없어 같은 서버의 정적 파일에 본문 없는 요청을 보내 잰다
 */
export const usePing = () => {
  const [ping, setPing] = useState<number | null>();

  useEffect(() => {
    let isUnmounted = false;

    const measure = async () => {
      if (document.hidden) return;
      const startedAt = performance.now();
      const isOnline = await fetch("/", {
        method: "HEAD",
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT),
      }).then(
        () => true,
        () => false,
      );
      if (isUnmounted) return;
      setPing(isOnline ? Math.round(performance.now() - startedAt) : null);
    };

    void measure();
    const id = setInterval(measure, INTERVAL);
    return () => {
      isUnmounted = true;
      clearInterval(id);
    };
  }, []);

  return ping;
};

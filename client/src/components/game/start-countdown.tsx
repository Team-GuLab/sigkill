import { useEffect, useState } from "react";
import { playSound } from "@/lib/sound";
import { useGamePhase } from "@/store/game-store";

/** 전원이 들어온 뒤 서버가 첫 문제를 보내기까지 기다리는 시간(초) */
const START_SECONDS = 3;

function Countdown() {
  const [seconds, setSeconds] = useState(START_SECONDS);

  useEffect(() => {
    playSound("TICK");
    if (seconds === 1) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  return (
    // 세로 화면에서는 캐릭터를 가리지 않게 경기장 위쪽 빈 곳에 둔다
    <div className="wide:items-center absolute inset-0 flex items-start justify-center pt-[12%]">
      <span
        key={seconds}
        role="timer"
        className="animate-sign-pop text-primary font-display text-[9rem] leading-none [-webkit-text-stroke:10px_white] [paint-order:stroke_fill] motion-reduce:animate-none"
      >
        {seconds}
      </span>
    </div>
  );
}

/** 첫 문제가 나오기 직전의 3, 2, 1 */
export default function StartCountdown() {
  const { status } = useGamePhase();
  return status === "WAITING_QUIZ" ? <Countdown /> : null;
}

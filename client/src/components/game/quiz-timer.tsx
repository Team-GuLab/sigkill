import { useEffect, useRef, useState } from "react";
import { useGameQuiz } from "@/store/game-store";
import { cn } from "@/lib/utils";

const UPDATE_INTERVAL = 100;

/** 색으로 재촉하기 시작하는 남은 시간(ms) */
const URGENT_MS = 3000;

/**
 * 남은 시간 게이지
 * - 게이지는 CSS 애니메이션으로 줄이고 숫자는 DOM에 직접 써서, 색이 바뀔 때만 다시 렌더링한다
 */
export default function QuizTimer() {
  const quiz = useGameQuiz();
  const [isUrgent, setIsUrgent] = useState(false);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!quiz) return;

    // 기기 시계가 서버와 다를 수 있어 받은 시각부터 잰다
    const endsAt = Date.now() + quiz.endTime - quiz.startTime;
    const update = () => {
      const remainingMs = Math.max(0, endsAt - Date.now());
      setIsUrgent(remainingMs <= URGENT_MS);
      if (labelRef.current) {
        labelRef.current.textContent = `${(remainingMs / 1000).toFixed(1)}s`;
      }
    };

    update();
    const id = setInterval(update, UPDATE_INTERVAL);
    return () => clearInterval(id);
  }, [quiz]);

  if (!quiz) return null;

  const animation = {
    className: "animate-quiz-gauge absolute inset-0",
    style: { animationDuration: `${quiz.endTime - quiz.startTime}ms` },
  };

  return (
    // 숫자가 화면 밖으로 잘리지 않게 오른쪽을 비워둔다
    <div
      key={quiz.quizId}
      className="animate-in fade-in relative my-1.5 mr-9 h-2.5 duration-300"
    >
      <div className="absolute inset-0 overflow-hidden rounded-full bg-slate-200">
        <div {...animation}>
          <div
            className={cn(
              "h-full rounded-full transition-colors duration-300",
              isUrgent ? "bg-[#e26868]" : "bg-[#5a91e9]",
            )}
          />
        </div>
      </div>

      <div {...animation}>
        <span
          ref={labelRef}
          className={cn(
            "absolute top-1/2 left-full -translate-y-1/2 pl-1 text-xs font-bold whitespace-nowrap tabular-nums",
            isUrgent ? "text-red-600" : "text-slate-600",
          )}
        />
      </div>
    </div>
  );
}

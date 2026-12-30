import { useEffect, useState } from "react";
import { useGameQuiz } from "@/store/game-store";
import { cn } from "@/lib/utils";

const UPDATE_INTERVAL = 100;

/** 색으로 재촉하기 시작하는 남은 시간(초) */
const URGENT_SECONDS = 3;

/** 남은 시간. 게이지는 CSS 애니메이션으로 줄이고, 1초마다 숫자만 다시 렌더링한다 */
export default function QuizTimer() {
  const quiz = useGameQuiz();
  const [seconds, setSeconds] = useState(() =>
    quiz ? Math.ceil((quiz.endTime - quiz.startTime) / 1000) : 0,
  );

  useEffect(() => {
    if (!quiz) return;

    // 기기 시계가 서버와 다를 수 있어 받은 시각부터 잰다
    const endsAt = Date.now() + quiz.endTime - quiz.startTime;
    const update = () => {
      setSeconds(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
    };

    update();
    const id = setInterval(update, UPDATE_INTERVAL);
    return () => clearInterval(id);
  }, [quiz]);

  if (!quiz) return null;

  const isUrgent = seconds <= URGENT_SECONDS;

  return (
    <div className="flex w-full items-center gap-3">
      <div className="bg-muted h-3 flex-1 overflow-hidden rounded-full">
        <div
          className="animate-quiz-gauge h-full"
          style={{ animationDuration: `${quiz.endTime - quiz.startTime}ms` }}
        >
          <div
            className={cn(
              "h-full rounded-full transition-colors duration-300",
              isUrgent ? "bg-destructive" : "bg-primary",
            )}
          />
        </div>
      </div>
      <span
        // 마지막 3초는 숫자가 바뀔 때마다 튀어나온다
        key={isUrgent ? seconds : undefined}
        role="timer"
        className={cn(
          "font-display w-11 text-center text-[2.5rem] leading-none tabular-nums",
          isUrgent && "text-destructive animate-sign-pop",
        )}
      >
        {seconds}
      </span>
    </div>
  );
}

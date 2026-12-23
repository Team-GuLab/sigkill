import { useEffect, useRef, useState } from "react";
import { useGameQuiz } from "@/store/game-store";
import { cn } from "@/lib/utils";

const UPDATE_INTERVAL = 100;

const LEVELS = {
  relaxed: {
    gauge: "from-blue-700 via-blue-500 to-blue-300",
    label: "text-blue-500",
  },
  hurry: {
    gauge: "from-purple-700 via-purple-500 to-purple-300",
    label: "text-purple-500",
  },
  urgent: {
    gauge: "from-red-600 via-red-400 to-red-300",
    label: "text-red-500",
  },
};

const getLevel = (remainingMs: number): keyof typeof LEVELS => {
  if (remainingMs <= 3000) return "urgent";
  return remainingMs <= 5000 ? "hurry" : "relaxed";
};

/**
 * 남은 시간 게이지
 * - 게이지는 CSS 애니메이션으로 줄이고 숫자는 DOM에 직접 써서, 색이 바뀔 때만 다시 렌더링한다
 */
export default function QuizTimer() {
  const quiz = useGameQuiz();
  const [level, setLevel] = useState<keyof typeof LEVELS>("relaxed");
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!quiz) return;

    // 기기 시계가 서버와 다를 수 있어 받은 시각부터 잰다
    const endsAt = Date.now() + quiz.endTime - quiz.startTime;
    const update = () => {
      const remainingMs = Math.max(0, endsAt - Date.now());
      setLevel(getLevel(remainingMs));
      if (labelRef.current) {
        labelRef.current.textContent = `${(remainingMs / 1000).toFixed(1)}s`;
      }
    };

    update();
    const id = setInterval(update, UPDATE_INTERVAL);
    return () => clearInterval(id);
  }, [quiz]);

  if (!quiz) return null;

  const { gauge, label } = LEVELS[level];
  const animation = {
    className: "animate-quiz-gauge absolute inset-0",
    style: { animationDuration: `${quiz.endTime - quiz.startTime}ms` },
  };

  return (
    // 숫자가 화면 밖으로 잘리지 않게 오른쪽을 비워둔다
    <div key={quiz.quizId} className="relative my-1.5 mr-9 h-4">
      <div className="absolute inset-0 overflow-hidden rounded-full bg-gray-200 shadow-inner">
        <div {...animation}>
          <div
            className={cn(
              "relative h-full rounded-full bg-linear-to-l transition-colors duration-300",
              gauge,
            )}
          >
            {/* 상단 광택 - 액체 느낌 */}
            <div className="absolute inset-x-0 top-0 h-2 rounded-full bg-linear-to-b from-white/40 to-transparent" />
            {/* 하단 반사 */}
            <div className="absolute inset-x-1 bottom-0.5 h-1 rounded-full bg-white/10" />
          </div>
        </div>
      </div>

      <div {...animation}>
        <span
          ref={labelRef}
          className={cn(
            "absolute left-full pl-1 text-xs font-bold whitespace-nowrap transition-colors duration-300",
            label,
          )}
        />
      </div>
    </div>
  );
}

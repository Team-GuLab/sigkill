import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/ui/button";

const STORAGE_KEY = "room-guide-hidden-on";
const STEPS = ["방 만들기", "봇 추가하기", "게임 시작"];

const getToday = () => new Date().toDateString();

/** 혼자서도 봇과 플레이할 수 있음을 알려주는 안내 */
export default function RoomGuide() {
  const [isOpen, setIsOpen] = useState(() =>
    [localStorage, sessionStorage].every(
      storage => storage.getItem(STORAGE_KEY) !== getToday(),
    ),
  );

  // localStorage면 오늘 하루, sessionStorage면 탭을 닫을 때까지 숨긴다
  const hide = (storage: Storage) => {
    storage.setItem(STORAGE_KEY, getToday());
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <aside
      aria-label="이용 안내"
      className="border-primary/30 bg-primary/5 mb-4 flex-none rounded-lg border p-4 text-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold">혼자서도 봇과 바로 해볼 수 있어요</p>
        <button
          type="button"
          aria-label="안내 건너뛰기"
          className="text-muted-foreground hover:text-foreground -m-2 cursor-pointer p-2"
          onClick={() => hide(sessionStorage)}
        >
          <X className="size-4" />
        </button>
      </div>
      <p className="text-muted-foreground mt-1 break-keep">
        10초 안에 정답 키캡으로 이동하고, 끝까지 살아남으면 우승이에요.
      </p>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 font-medium">
        {STEPS.map((step, i) => (
          <span key={step} className="flex items-center gap-1.5">
            <span className="bg-primary flex size-5 items-center justify-center rounded-full text-xs text-white">
              {i + 1}
            </span>
            {step}
          </span>
        ))}
      </div>
      <Button
        variant="link"
        size="sm"
        className="text-muted-foreground mt-2 h-auto p-0 text-xs has-[>svg]:px-0"
        onClick={() => hide(localStorage)}
      >
        오늘 하루 보지 않기
      </Button>
    </aside>
  );
}

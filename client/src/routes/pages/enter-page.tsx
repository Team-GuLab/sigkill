import { AppError } from "@/api/axios";
import { joinRoom } from "@/api/room";
import { guestLogin } from "@/api/user";
import { useLogin } from "@/store/user-store";
import { Button } from "@/ui/button";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { ROUTE_GENERATORS, ROUTE_PATHS } from "@/routes/paths";

export default function EnterPage() {
  const navigate = useNavigate();
  // 초대 링크로 들어온 경우에만 있다
  const { roomId } = useParams();
  const login = useLogin();

  const handleEnter = async () => {
    try {
      const user = await guestLogin();
      login(user);
    } catch (error) {
      console.error(error);
      toast.error("로그인에 실패했습니다. 잠시후 다시 시도해주세요.");
      return;
    }

    if (!roomId) {
      navigate(ROUTE_PATHS.ROOM_LIST, { replace: true });
      return;
    }
    try {
      await joinRoom(roomId);
      navigate(ROUTE_GENERATORS.WAITING_ROOM(roomId), { replace: true });
    } catch (error) {
      toast.error(
        error instanceof AppError
          ? error.message
          : "방에 참가하지 못했습니다. 잠시후 다시 시도해주세요.",
      );
      navigate(ROUTE_PATHS.ROOM_LIST, { replace: true });
    }
  };

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center">
      <header className="animate-in fade-in slide-in-from-bottom-4 flex flex-col items-center gap-4 duration-1000">
        <h1 className="title-typing text-primary text-6xl font-extrabold tracking-tight">
          SIGKILL
        </h1>
        <p className="text-muted-foreground text-xl">
          {roomId
            ? "퀴즈 배틀에 초대받았어요"
            : "개발자들을 위한 실시간 퀴즈 배틀"}
        </p>
      </header>

      {/* 하단 중앙 입장 버튼 */}
      <div className="">
        <Button
          onClick={handleEnter}
          className="mt-32 h-14 w-full min-w-fit rounded-lg px-12"
        >
          <span className="mr-2">{roomId ? "방 참가하기" : "Game Start"}</span>
          <svg
            className="h-6 w-6 transition-transform duration-300 group-hover:translate-x-1"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              d="M13 7l5 5m0 0l-5 5m5-5H6"
            />
          </svg>
        </Button>
      </div>

      <footer className="absolute bottom-4 flex w-full flex-wrap justify-evenly gap-y-2 bg-zinc-200 px-4 py-2">
        <a
          href="https://sites.google.com/view/sigkill-docs-1"
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground text-sm transition-colors"
        >
          이용약관
        </a>
        <a
          href="https://sites.google.com/view/sigkill-docs-2"
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground text-sm transition-colors"
        >
          운영정책
        </a>
        <a
          href="https://sites.google.com/view/sigkill-docs-3"
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground text-sm transition-colors"
        >
          개인정보처리방침
        </a>
        <a
          href="https://sites.google.com/view/sigkill-docs-4"
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground text-sm transition-colors"
        >
          오픈소스 안내
        </a>
      </footer>
    </div>
  );
}

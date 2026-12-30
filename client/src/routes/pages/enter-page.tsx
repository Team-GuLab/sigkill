import { getErrorMessage } from "@/api/http";
import logo from "@/assets/logo.avif";
import smallLogo from "@/assets/logo-small.avif";
import { joinRoom } from "@/api/room";
import { guestLogin } from "@/api/user";
import { useSetUser } from "@/store/user-store";
import FeedbackButton from "@/components/common/feedback-button";
import { Button } from "@/ui/button";
import { useEffect } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { ROUTE_GENERATORS, ROUTE_PATHS } from "@/routes/paths";

const DOCUMENTS = [
  { title: "이용약관", url: "https://sites.google.com/view/sigkill-docs-1" },
  {
    title: "개인정보처리방침",
    url: "https://sites.google.com/view/sigkill-docs-3",
  },
  { title: "오픈소스", url: "https://sites.google.com/view/sigkill-docs-4" },
];

export default function EnterPage() {
  const navigate = useNavigate();
  // 초대 링크로 들어온 경우에만 있다
  const { roomId } = useParams();
  const login = useSetUser();

  useEffect(() => {
    // 시작하기를 누르면 바로 넘어가도록 다음 화면을 미리 받아둔다. 실패하면 넘어갈 때 다시 받는다
    import("@/routes/play").catch(() => undefined);
  }, []);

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
        getErrorMessage(
          error,
          "방에 참가하지 못했습니다. 잠시후 다시 시도해주세요.",
        ),
      );
      navigate(ROUTE_PATHS.ROOM_LIST, { replace: true });
    }
  };

  return (
    <main className="wide:max-w-6xl mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col px-5 pb-2">
      <div className="wide:flex-row wide:items-center wide:gap-6 flex min-h-0 flex-1 flex-col">
        <h1 className="animate-in fade-in zoom-in-95 wide:mx-0 wide:h-full wide:flex-[1.3] -mx-10 min-h-0 flex-1 duration-500">
          <img
            src={logo}
            srcSet={`${smallLogo} 900w, ${logo} 1170w`}
            sizes="(min-aspect-ratio: 8/5) 84vh, min(100vw + 40px, 488px)"
            alt="SIGKILL"
            width={1170}
            height={1260}
            draggable={false}
            fetchPriority="high"
            className="size-full object-contain"
          />
        </h1>
        <div className="wide:flex-1 wide:pb-0 flex flex-col items-center gap-6 pb-5">
          <p className="font-display wide:text-[clamp(1.25rem,2.4vw,1.875rem)] text-center text-[1.3125rem] break-keep">
            {roomId
              ? "퀴즈 서바이벌에 초대받았어요"
              : "개발자들을 위한 실시간 퀴즈 서바이벌"}
          </p>
          <Button
            size="lg"
            className="wide:max-w-xs w-full"
            onClick={handleEnter}
          >
            {roomId ? "방 참가하기" : "시작하기"}
          </Button>
        </div>
      </div>

      <footer className="text-muted-foreground wide:justify-center wide:gap-8 wide:text-[0.8125rem] flex flex-wrap justify-between gap-x-2 text-xs whitespace-nowrap">
        {DOCUMENTS.map(({ title, url }) => (
          <a
            key={title}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground flex h-11 items-center transition-colors"
          >
            {title}
          </a>
        ))}
        <FeedbackButton />
      </footer>
    </main>
  );
}

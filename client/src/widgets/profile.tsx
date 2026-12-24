import SlimeFace from "@/components/common/slime-face";
import { useUser } from "@/store/user-store";

/** 내 캐릭터와 닉네임. 방에 들어가도 (색이 겹치지 않으면) 같은 모습이다 */
export default function Profile() {
  const user = useUser();

  return (
    <div className="font-display flex min-w-0 items-center gap-1 text-[1.0625rem]">
      <SlimeFace look={user?.userId ?? 0} className="-ml-1.5" />
      <span className="truncate">{user?.nickname || "Guest"}</span>
    </div>
  );
}

import { useState } from "react";
import { Pencil } from "lucide-react";
import SlimeFace from "@/components/common/slime-face";
import ProfileEditModal from "@/components/user/profile-edit-modal";
import { useUser } from "@/store/user-store";
import { Button } from "@/ui/button";

/** 내 캐릭터와 닉네임. 방에 들어가도 (색이 겹치지 않으면) 같은 모습이다 */
export default function Profile() {
  const user = useUser();
  const [isEditing, setIsEditing] = useState(false);

  return (
    <div className="font-display wide:flex-col wide:text-xl flex min-w-0 items-center text-[1.0625rem]">
      <SlimeFace
        look={user?.userId ?? 0}
        className="animate-breathe wide:size-[clamp(3rem,100vh-18rem,16rem)] size-12 origin-bottom motion-reduce:animate-none"
      />
      <div className="flex max-w-full min-w-0 items-center">
        <span className="truncate">{user?.nickname || "Guest"}</span>
        {user && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="이름 변경"
            className="text-muted-foreground -ml-1 [&_svg]:size-4"
            onClick={() => setIsEditing(true)}
          >
            <Pencil />
          </Button>
        )}
      </div>
      {user && isEditing && (
        <ProfileEditModal user={user} onClose={() => setIsEditing(false)} />
      )}
    </div>
  );
}

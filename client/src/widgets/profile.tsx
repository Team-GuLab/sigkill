import { useState } from "react";
import { Pencil } from "lucide-react";
import SlimeFace from "@/components/common/slime-face";
import ProfileEditModal from "@/components/user/profile-edit-modal";
import { DEFAULT_LOOK } from "@/game3d/look";
import { useUser } from "@/store/user-store";
import { Button } from "@/ui/button";

/** 내 캐릭터와 닉네임. 눌러서 꾸민다 */
export default function Profile() {
  const user = useUser();
  const [isEditing, setIsEditing] = useState(false);

  return (
    <div className="font-display wide:flex-col wide:text-xl flex min-w-0 items-center text-[1.0625rem]">
      <SlimeFace
        look={user?.look ?? DEFAULT_LOOK}
        className="animate-breathe wide:size-[clamp(3rem,100vh-18rem,16rem)] size-12 origin-bottom motion-reduce:animate-none"
      />
      <div className="flex max-w-full min-w-0 items-center">
        <span className="truncate">{user?.nickname || "Guest"}</span>
        {user && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="캐릭터 꾸미기"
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

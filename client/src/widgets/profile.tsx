import { useState } from "react";
import { Pencil } from "lucide-react";
import SlimeFace from "@/components/common/slime-face";
import ProfileEditModal from "@/components/user/profile-edit-modal";
import { DEFAULT_LOOK } from "@/game3d/look";
import { useUser } from "@/store/user-store";

/** 내 캐릭터와 닉네임. 눌러서 꾸민다 */
export default function Profile() {
  const user = useUser();
  const [isEditing, setIsEditing] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label="캐릭터 꾸미기"
        disabled={!user}
        onClick={() => setIsEditing(true)}
        className="font-display focus-visible:ring-ring/50 max-wide:shadow-soft max-wide:bg-card max-wide:h-12 max-wide:pr-4 max-wide:pl-2 wide:flex-col wide:text-xl flex max-w-full cursor-pointer items-center gap-1 rounded-full text-[1.0625rem] outline-none focus-visible:ring-4"
      >
        <SlimeFace
          look={user?.look ?? DEFAULT_LOOK}
          className="animate-breathe wide:size-[clamp(3rem,100vh-18rem,16rem)] size-10 origin-bottom motion-reduce:animate-none"
        />
        <span className="wide:bg-card wide:shadow-soft wide:h-11 wide:rounded-full wide:px-4 flex max-w-full min-w-0 items-center gap-2">
          <span className="truncate">{user?.nickname || "Guest"}</span>
          <Pencil className="text-muted-foreground size-4 shrink-0" />
        </span>
      </button>
      {user && isEditing && (
        <ProfileEditModal user={user} onClose={() => setIsEditing(false)} />
      )}
    </>
  );
}

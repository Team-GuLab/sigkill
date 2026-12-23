import { Link } from "lucide-react";
import { toast } from "sonner";
import { ROUTE_GENERATORS } from "@/routes/paths";
import { Button } from "@/ui/button";

interface InviteButtonProps {
  roomId: string;
}

export default function InviteButton({ roomId }: InviteButtonProps) {
  const handleClick = async () => {
    try {
      const path = ROUTE_GENERATORS.INVITE(roomId);
      await navigator.clipboard.writeText(`${location.origin}${path}`);
      toast.success("초대 링크를 복사했습니다.");
    } catch {
      toast.error("초대 링크를 복사하지 못했습니다.");
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      className="h-6 p-2 text-xs"
      onClick={handleClick}
    >
      <Link className="size-3.5" />
      초대
    </Button>
  );
}

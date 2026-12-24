import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/ui/dialog";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Field, FieldLabel } from "@/ui/field";
import { useCreateRoom } from "@/hooks/room/use-create-room";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ROUTE_GENERATORS } from "@/routes/paths";
import { useNavigate } from "react-router";
import { useSetRoomInfo } from "@/store/room-store";
import { useUser } from "@/store/user-store";
import { X } from "lucide-react";

interface RoomCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RoomCreateModal({ open, onOpenChange }: RoomCreateModalProps) {
  const [title, setTitle] = useState("");
  const navigate = useNavigate();
  const setRoomInfo = useSetRoomInfo();
  const defaultTitle = `${useUser()?.nickname ?? "Guest"}의 게임`;

  const { mutate: createRoom, isPending: isCreatingRoom } = useCreateRoom({
    onSuccess: ({ room }) => {
      setRoomInfo(room);
      onOpenChange(false);
      navigate(ROUTE_GENERATORS.WAITING_ROOM(room.roomId), { replace: true });
    },
    onError: error => {
      toast.error(error.message);
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isCreatingRoom) return;
    createRoom({ roomTitle: title.trim() || defaultTitle });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false}>
        <DialogHeader className="flex flex-row items-center justify-between">
          <DialogTitle>방 생성</DialogTitle>
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="닫기"
              className="-my-2 -mr-3"
            >
              <X />
            </Button>
          </DialogClose>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="contents">
          <Field>
            <FieldLabel htmlFor="room-title" className="sr-only">
              방 제목
            </FieldLabel>
            <Input
              id="room-title"
              placeholder={defaultTitle}
              onChange={e => setTitle(e.target.value)}
              autoComplete="off"
            />
          </Field>

          <Button type="submit" size="lg" disabled={isCreatingRoom}>
            생성하기
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

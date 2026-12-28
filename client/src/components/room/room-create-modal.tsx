import FormDialog from "@/components/common/form-dialog";
import { LabeledInput } from "@/ui/input";
import { useMutation } from "@tanstack/react-query";
import { createRoom } from "@/api/room";
import { useState } from "react";
import { toast } from "sonner";
import { ROUTE_GENERATORS } from "@/routes/paths";
import { useNavigate } from "react-router";
import { useSetRoomInfo } from "@/store/room-store";
import { getDefaultRoomTitle } from "@/constants/room";
import { useUser } from "@/store/user-store";

interface RoomCreateModalProps {
  onClose: () => void;
}

export function RoomCreateModal({ onClose }: RoomCreateModalProps) {
  const [title, setTitle] = useState("");
  const navigate = useNavigate();
  const setRoomInfo = useSetRoomInfo();
  const defaultTitle = getDefaultRoomTitle(useUser()?.nickname);

  const { mutate, isPending } = useMutation({
    mutationFn: createRoom,
    onSuccess: ({ room }) => {
      setRoomInfo(room);
      onClose();
      navigate(ROUTE_GENERATORS.WAITING_ROOM(room.roomId), { replace: true });
    },
    onError: error => {
      toast.error(error.message);
    },
  });

  return (
    <FormDialog
      title="방 생성"
      submitText="생성하기"
      isSubmitDisabled={isPending}
      onSubmit={() => mutate({ roomTitle: title.trim() || defaultTitle })}
      onClose={onClose}
    >
      <LabeledInput
        label="방 제목"
        placeholder={defaultTitle}
        onChange={e => setTitle(e.target.value)}
        autoComplete="off"
      />
    </FormDialog>
  );
}

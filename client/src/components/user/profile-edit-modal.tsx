import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { updateUser } from "@/api/user";
import type { User } from "@/api/user/types";
import FormDialog from "@/components/common/form-dialog";
import { MAX_NICKNAME_LENGTH } from "@/constants/user";
import { useSetUser } from "@/store/user-store";
import { Field, FieldLabel } from "@/ui/field";
import { Input } from "@/ui/input";

interface ProfileEditModalProps {
  user: User;
  onClose: () => void;
}

export default function ProfileEditModal({
  user,
  onClose,
}: ProfileEditModalProps) {
  const [nickname, setNickname] = useState(user.nickname);
  const setUser = useSetUser();
  const { mutate, isPending } = useMutation({
    mutationFn: updateUser,
    onSuccess: updated => {
      setUser(updated);
      onClose();
    },
    onError: error => {
      toast.error(error.message);
    },
  });

  return (
    <FormDialog
      title="이름 변경"
      submitText="저장하기"
      isSubmitDisabled={isPending || !nickname.trim()}
      onSubmit={() => mutate({ nickname: nickname.trim() })}
      onClose={onClose}
    >
      <Field>
        <FieldLabel htmlFor="nickname" className="sr-only">
          이름
        </FieldLabel>
        <Input
          id="nickname"
          value={nickname}
          maxLength={MAX_NICKNAME_LENGTH}
          onChange={e => setNickname(e.target.value)}
          autoComplete="off"
        />
      </Field>
    </FormDialog>
  );
}

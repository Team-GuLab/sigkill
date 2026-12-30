import type { FormEvent, ReactNode } from "react";
import Modal from "@/components/common/modal";
import { Button } from "@/ui/button";

interface FormDialogProps {
  title: string;
  submitText: string;
  isSubmitDisabled: boolean;
  onSubmit: () => void;
  onClose: () => void;
  /** 입력 칸 */
  children: ReactNode;
}

/** 입력하고 확인하는 창. 보일 때만 그린다 */
export default function FormDialog({
  title,
  submitText,
  isSubmitDisabled,
  onSubmit,
  onClose,
  children,
}: FormDialogProps) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isSubmitDisabled) onSubmit();
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit} className="contents">
        {children}
        <Button type="submit" size="lg" disabled={isSubmitDisabled}>
          {submitText}
        </Button>
      </form>
    </Modal>
  );
}

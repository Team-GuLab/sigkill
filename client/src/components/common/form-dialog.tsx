import type { FormEvent, ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";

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
    <Dialog open onOpenChange={onClose}>
      <DialogContent showCloseButton={false}>
        <DialogHeader className="flex flex-row items-center justify-between">
          <DialogTitle>{title}</DialogTitle>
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
          {children}
          <Button type="submit" size="lg" disabled={isSubmitDisabled}>
            {submitText}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

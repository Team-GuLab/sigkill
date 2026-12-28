import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/ui/dialog";

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** 제목과 닫기 버튼이 있는 창. 보일 때만 그린다 */
export default function Modal({ title, onClose, children }: ModalProps) {
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent showCloseButton={false} aria-describedby={undefined}>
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
        {children}
      </DialogContent>
    </Dialog>
  );
}

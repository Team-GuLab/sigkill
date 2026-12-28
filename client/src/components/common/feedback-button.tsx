import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { sendFeedback } from "@/api/feedback";
import FormDialog from "@/components/common/form-dialog";
import { cn } from "@/lib/utils";

const MAX_LENGTH = 500;

/** 원하는 사람만 찾아 쓰도록 옅은 글자로 둔다. 누르면 개발자에게 하고 싶은 말을 쓰는 창을 연다 */
export default function FeedbackButton({ className }: { className?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  // 창을 닫았다 열어도 쓰던 글이 남는다
  const [message, setMessage] = useState("");
  const { mutate, isPending } = useMutation({
    mutationFn: sendFeedback,
    onSuccess: () => {
      toast.success("피드백 고맙습니다!");
      setMessage("");
      setIsOpen(false);
    },
    onError: error => toast.error(error.message),
  });

  return (
    <>
      <button
        type="button"
        className={cn(
          "text-muted-foreground hover:text-foreground h-11 cursor-pointer transition-colors",
          className,
        )}
        onClick={() => setIsOpen(true)}
      >
        피드백
      </button>
      {isOpen && (
        <FormDialog
          title="피드백"
          submitText="보내기"
          isSubmitDisabled={isPending || !message.trim()}
          onSubmit={() => mutate(message.trim())}
          onClose={() => setIsOpen(false)}
        >
          <textarea
            aria-label="피드백 내용"
            placeholder="개발자에게 하고 싶은 말을 편하게 남겨주세요"
            value={message}
            maxLength={MAX_LENGTH}
            rows={5}
            onChange={event => setMessage(event.target.value)}
            className="placeholder:text-muted-foreground bg-input focus-visible:ring-ring/50 w-full resize-none rounded-3xl px-5 py-4 text-base outline-none focus-visible:ring-3"
          />
        </FormDialog>
      )}
    </>
  );
}

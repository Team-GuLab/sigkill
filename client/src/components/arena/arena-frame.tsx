import { type ReactNode, useEffect, useRef } from "react";
import { useArena } from "@/app/provider/arena-provider";

/** 화면에서 경기장이 들어갈 자리. 크기가 바뀌면 카메라가 따라간다 */
export default function ArenaFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const { scene } = useArena();

  useEffect(() => {
    const element = ref.current;
    if (!scene || !element) return;

    const measure = () => {
      const { top, height } = element.getBoundingClientRect();
      scene.setFrame(top, height);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scene]);

  return (
    <section ref={ref} className="relative -mx-4 min-h-0 flex-1">
      {children}
    </section>
  );
}

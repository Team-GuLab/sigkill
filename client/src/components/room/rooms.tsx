import { useEffect, useState, useTransition } from "react";
import { useRooms } from "@/hooks/room/use-rooms";
import RoomItem from "@/components/room/room-item";
import RoomListPagination from "./room-list-pagination";
import RoomGrid from "./room-grid";
import RoomTray from "./room-tray";
import { EmptyData } from "@/components/common/empty-data";
import { RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 6;

// 방 목록의 방 다건
export default function Rooms() {
  const [currentPage, setCurrentPage] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [isPageLoading, startTransition] = useTransition();

  const { data, refetch } = useRooms({
    page: currentPage,
    size: PAGE_SIZE,
  });

  const handlePageChange = (page: number) => {
    // 다음 페이지를 받는 동안 스켈레톤으로 바뀌지 않고 지금 목록을 유지한다
    startTransition(() => setCurrentPage(page));
  };

  const handleRefresh = async () => {
    setIsSpinning(true);
    const { error } = await refetch();
    if (error) toast.error(error.message, { id: "rooms-refresh" });
  };

  const { totalPages, rooms } = data;
  const lastPage = Math.max(0, totalPages - 1);

  useEffect(() => {
    // 보는 사이 방이 줄어 지금 페이지가 없어지면 마지막 페이지로 옮긴다
    if (currentPage > lastPage) startTransition(() => setCurrentPage(lastPage));
  }, [currentPage, lastPage]);

  // 들어갈 수 있는 방이 앞에 오므로, 첫 쪽에 없으면 어디에도 없다
  const hasNoOpenRoom = currentPage === 0 && !rooms.some(room => room.canJoin);

  return (
    <div className="flex flex-1 flex-col justify-between gap-2">
      {hasNoOpenRoom && (
        <EmptyData
          image={
            <RoomTray
              playerCount={0}
              className="wide:w-[min(18rem,60cqh)] w-[min(18rem,60cqh)]"
            />
          }
          title="지금 들어갈 수 있는 방이 없어요"
          buttonText="새로고침"
          buttonIcon={
            <span
              className={isSpinning ? "animate-[spin_0.6s_linear]" : ""}
              onAnimationEnd={() => setIsSpinning(false)}
            >
              <RefreshCwIcon />
            </span>
          }
          onButtonClick={handleRefresh}
        />
      )}

      {rooms.length > 0 && (
        <section
          aria-busy={isPageLoading}
          className={cn(
            "wide:my-auto transition-opacity aria-busy:opacity-50",
            // 들어갈 수 없는 방은 안내보다 작게 보여준다
            hasNoOpenRoom && "[&_img]:w-32",
          )}
        >
          {hasNoOpenRoom && (
            <h2 className="font-display text-muted-foreground wide:text-center mb-2 text-lg">
              진행 중인 방
            </h2>
          )}
          <RoomGrid>
            {rooms.map(room => (
              <RoomItem key={room.roomId} {...room} />
            ))}
          </RoomGrid>
        </section>
      )}

      {totalPages > 1 && (
        <RoomListPagination
          totalPages={totalPages}
          currentPage={currentPage}
          handlePageChange={handlePageChange}
        />
      )}
    </div>
  );
}

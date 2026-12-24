import { useState, useTransition } from "react";
import { useRooms } from "@/hooks/room/use-rooms";
import RoomItem from "@/components/room/room-item";
import RoomListPagination from "./room-list-pagination";
import RoomGrid from "./room-grid";
import RoomTray from "./room-tray";
import { EmptyData } from "@/components/common/empty-data";
import { RefreshCwIcon } from "lucide-react";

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

  const handleRefresh = () => {
    setIsSpinning(true);
    refetch();
  };

  const { totalPages, rooms } = data;

  return (
    <div className="flex flex-1 flex-col justify-between gap-2">
      <section
        aria-busy={isPageLoading}
        className="wide:my-auto transition-opacity aria-busy:opacity-50"
      >
        <RoomGrid>
          {rooms.map(room => (
            <RoomItem key={room.roomId} {...room} />
          ))}
        </RoomGrid>
      </section>

      {totalPages === 0 && rooms.length === 0 && (
        <EmptyData
          image={<RoomTray playerCount={0} className="w-[min(18rem,55vh)]" />}
          title="방이 없습니다"
          description="방을 만들면 봇과 게임할 수 있습니다"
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

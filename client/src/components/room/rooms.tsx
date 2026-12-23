import { useState, useTransition } from "react";
import { useRooms } from "@/hooks/room/use-rooms";
import RoomItem from "@/components/room/room-item";
import RoomListPagination from "./room-list-pagination";
import { ItemGroup } from "@/ui/item";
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
    <>
      <section
        aria-busy={isPageLoading}
        className="transition-opacity aria-busy:opacity-50"
      >
        <ItemGroup className="gap-3">
          {rooms.map(room => (
            <RoomItem key={room.roomId} {...room} />
          ))}
        </ItemGroup>
      </section>

      {totalPages === 0 && rooms.length === 0 && (
        <EmptyData
          title="방이 없습니다"
          description="현재 생성된 방이 없습니다. 새로운 방을 만들어보세요."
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

      {totalPages > 0 && (
        <div className="mt-8">
          <RoomListPagination
            totalPages={totalPages}
            currentPage={currentPage}
            handlePageChange={handlePageChange}
          />
        </div>
      )}
    </>
  );
}

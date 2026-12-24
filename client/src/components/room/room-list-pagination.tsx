import { cn } from "@/lib/utils";

// 방 목록 페이지네이션
interface RoomListPaginationProps {
  totalPages: number;
  currentPage: number;
  handlePageChange: (page: number) => void;
}

export default function RoomListPagination({
  totalPages,
  currentPage,
  handlePageChange,
}: RoomListPaginationProps) {
  // 첫 페이지, 마지막 페이지, 현재 페이지 주변만 보여준다
  const pages = Array.from({ length: totalPages }, (_, page) => page).filter(
    page =>
      totalPages <= 5 ||
      page === 0 ||
      page === totalPages - 1 ||
      Math.abs(page - currentPage) <= 1,
  );

  return (
    <nav
      aria-label="페이지"
      className="font-display text-muted-foreground flex justify-center text-[1.0625rem]"
    >
      {pages.map((page, index) => (
        <span key={page} className="flex items-center">
          {index > 0 && page - pages[index - 1] > 1 && "…"}
          <button
            type="button"
            aria-current={page === currentPage ? "page" : undefined}
            onClick={() => handlePageChange(page)}
            className={cn(
              "size-11 cursor-pointer",
              page === currentPage &&
                "text-primary underline decoration-3 underline-offset-6",
            )}
          >
            {page + 1}
          </button>
        </span>
      ))}
    </nav>
  );
}

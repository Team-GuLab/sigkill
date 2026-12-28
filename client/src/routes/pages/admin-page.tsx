import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { getAdminStats, markDeveloper } from "@/api/admin";
import { AppError } from "@/api/http";
import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { AdminLogin } from "@/components/admin/admin-login";
import ErrorFallback from "@/components/common/error-fallback";
import { Button } from "@/ui/button";

const isLoginRequired = (error: unknown) =>
  error instanceof AppError && (error.status === 401 || error.status === 403);

export default function AdminPage() {
  const [includesDevelopers, setIncludesDevelopers] = useState(false);
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ["admin", "stats", includesDevelopers],
    queryFn: () => getAdminStats(includesDevelopers),
    placeholderData: keepPreviousData,
    retry: false,
    // 기록 전체를 읽어 계산하므로 창을 오갈 때마다 다시 부르지 않는다
    refetchOnWindowFocus: false,
  });

  const handleMarkDeveloper = async (
    visitorId: string,
    isDeveloper: boolean,
  ) => {
    try {
      await markDeveloper(visitorId, isDeveloper);
      await refetch();
    } catch {
      toast.error("표시를 바꾸지 못했습니다. 잠시후 다시 시도해주세요.");
    }
  };

  const renderContent = () => {
    if (isLoginRequired(error)) return <AdminLogin onLogin={refetch} />;
    if (error) {
      return (
        <ErrorFallback
          title="통계를 불러오지 못했습니다"
          description="잠시후 다시 시도해주세요."
          onButtonClick={refetch}
        />
      );
    }
    if (!data) return null;

    return (
      <main className="mx-auto w-full max-w-6xl p-4 pb-10">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h1 className="font-display mr-auto text-2xl">관리자 페이지</h1>
          <label className="flex h-12 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={includesDevelopers}
              onChange={event => setIncludesDevelopers(event.target.checked)}
            />
            개발자 포함
          </label>
          <Button
            variant="secondary"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            새로고침
          </Button>
        </div>
        <AdminDashboard stats={data} onMarkDeveloper={handleMarkDeveloper} />
      </main>
    );
  };

  return (
    <div className="fixed inset-0 overflow-y-auto select-text">
      <meta name="robots" content="noindex" />
      {renderContent()}
    </div>
  );
}

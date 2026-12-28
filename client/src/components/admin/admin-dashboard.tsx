import type { ReactNode } from "react";
import type {
  AdminDaily,
  AdminErrorGroup,
  AdminFeedback,
  AdminStats,
  AdminSummary,
  AdminVisitor,
} from "@/api/admin/types";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/** 아직 아무도 하지 않았으면 0%가 아니라 값이 없는 것이다 */
const formatRate = (part: number, total: number) =>
  total === 0 ? "-" : `${Math.round((part / total) * 100)}%`;

interface AdminDashboardProps {
  stats: AdminStats;
  onMarkDeveloper: (visitorId: string, isDeveloper: boolean) => void;
}

export function AdminDashboard({
  stats,
  onMarkDeveloper,
}: AdminDashboardProps) {
  return (
    <div className="grid gap-5">
      <Summary summary={stats.summary} />
      <Section title="피드백" emptyText="아직 받은 피드백이 없습니다.">
        {stats.feedback.length > 0 && (
          <FeedbackList feedback={stats.feedback} />
        )}
      </Section>
      <Section title="날짜별 이용" emptyText="아직 이용 기록이 없습니다.">
        {stats.daily.length > 0 && <DailyTable daily={stats.daily} />}
      </Section>
      <Section title="방문자" emptyText="아직 방문자가 없습니다.">
        {stats.visitors.length > 0 && (
          <VisitorTable
            visitors={stats.visitors}
            onMarkDeveloper={onMarkDeveloper}
          />
        )}
      </Section>
      <Section title="오류" emptyText="수집된 오류가 없습니다.">
        {stats.errors.length > 0 && <ErrorList errors={stats.errors} />}
      </Section>
    </div>
  );
}

function Summary({ summary }: { summary: AdminSummary }) {
  const { visitors, players, firstGameCompleted, replayed, games } = summary;
  const items = [
    {
      label: "플레이한 사람",
      value: `${players}명`,
      note: `방문 ${visitors}명 중`,
    },
    { label: "시작한 게임", value: `${games}판`, note: "봇과 한 게임 포함" },
    {
      label: "첫 판 완료율",
      value: formatRate(firstGameCompleted, players),
      note: `${players}명 중 ${firstGameCompleted}명`,
    },
    {
      label: "재시작 비율",
      value: formatRate(replayed, firstGameCompleted),
      note: `첫 판 완료 ${firstGameCompleted}명 중 ${replayed}명`,
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ label, value, note }) => (
        <div key={label} className="bg-card shadow-soft rounded-2xl p-4">
          <dt className="text-muted-foreground text-sm">{label}</dt>
          <dd className="mt-1 text-2xl font-semibold">{value}</dd>
          <dd className="text-muted-foreground mt-1 text-xs break-keep">
            {note}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface SectionProps {
  title: string;
  emptyText: string;
  children: ReactNode;
}

function Section({ title, emptyText, children }: SectionProps) {
  return (
    <section className="bg-card shadow-soft min-w-0 rounded-2xl p-4">
      <h2 className="font-display mb-3 text-lg">{title}</h2>
      {children || <p className="text-muted-foreground text-sm">{emptyText}</p>}
    </section>
  );
}

function Table({ heads, children }: { heads: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm whitespace-nowrap tabular-nums [&_td]:py-2 [&_td]:pr-4 [&_th]:pr-4 [&_th]:pb-2">
        <thead className="text-muted-foreground">
          <tr>
            {heads.map(head => (
              <th key={head} className="font-normal">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-border divide-y">{children}</tbody>
      </table>
    </div>
  );
}

function DailyTable({ daily }: { daily: AdminDaily[] }) {
  const maxPlayers = Math.max(...daily.map(day => day.players), 1);

  return (
    <Table heads={["날짜", "방문", "게임", "플레이한 사람"]}>
      {daily.map(({ date, visitors, players, games }) => (
        <tr key={date}>
          <td>{date}</td>
          <td>{visitors}명</td>
          <td>{games}판</td>
          <td className="w-1/2 min-w-32">
            <div className="flex items-center gap-2">
              <span className="w-10 shrink-0">{players}명</span>
              <div className="flex-1">
                <div
                  className="bg-primary h-2 rounded-r"
                  style={{ width: `${(players / maxPlayers) * 100}%` }}
                />
              </div>
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}

interface VisitorTableProps {
  visitors: AdminVisitor[];
  onMarkDeveloper: AdminDashboardProps["onMarkDeveloper"];
}

function VisitorTable({ visitors, onMarkDeveloper }: VisitorTableProps) {
  return (
    <Table
      heads={[
        "닉네임",
        "시작/완료",
        "방문",
        "처음",
        "마지막",
        "IP",
        "기기",
        "",
      ]}
    >
      {visitors.map(visitor => (
        <tr key={visitor.visitorId}>
          <td>
            {visitor.nickname}{" "}
            {visitor.isDeveloper && <Badge variant="outline">개발자</Badge>}
            {visitor.sharesDeveloperIp && (
              <Badge variant="outline">개발자와 같은 IP</Badge>
            )}
          </td>
          <td>
            {visitor.started}판 / {visitor.completed}판
          </td>
          <td>{visitor.visits}회</td>
          <td>{formatTime(visitor.firstAt)}</td>
          <td>{formatTime(visitor.lastAt)}</td>
          <td>{visitor.ip}</td>
          <td>
            <span className="block max-w-56 truncate" title={visitor.userAgent}>
              {visitor.screen} {visitor.userAgent}
            </span>
          </td>
          <td>
            <Button
              variant="ghost"
              className="h-9 px-3 text-sm"
              onClick={() =>
                onMarkDeveloper(visitor.visitorId, !visitor.isDeveloper)
              }
            >
              {visitor.isDeveloper ? "개발자 해제" : "개발자로 표시"}
            </Button>
          </td>
        </tr>
      ))}
    </Table>
  );
}

function FeedbackList({ feedback }: { feedback: AdminFeedback[] }) {
  return (
    <ul className="divide-border max-h-96 divide-y overflow-y-auto text-sm">
      {feedback.map(({ at, nickname, message }) => (
        <li key={`${at}${nickname}`} className="py-2">
          <p className="break-words whitespace-pre-wrap">{message}</p>
          <p className="text-muted-foreground pt-1 text-xs">
            {nickname || "로그인 전"} · {formatTime(at)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function ErrorList({ errors }: { errors: AdminErrorGroup[] }) {
  return (
    <ul className="divide-border divide-y text-sm">
      {errors.map(({ source, message, detail, count, firstAt, lastAt }) => (
        <li key={`${source}${message}${firstAt}`} className="py-2">
          <details>
            <summary className="cursor-pointer">
              <Badge variant="outline">
                {source === "SERVER" ? "서버" : "화면"}
              </Badge>{" "}
              <span className="font-medium break-all">{message}</span>
              <span className="text-muted-foreground block pt-1 text-xs">
                {count}회 · 처음 {formatTime(firstAt)} · 마지막{" "}
                {formatTime(lastAt)}
              </span>
            </summary>
            <pre className="bg-muted mt-2 max-h-72 overflow-auto rounded-lg p-3 text-xs">
              {detail}
            </pre>
          </details>
        </li>
      ))}
    </ul>
  );
}

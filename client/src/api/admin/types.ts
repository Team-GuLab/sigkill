export interface AdminSummary {
  visitors: number;
  players: number;
  firstGameCompleted: number;
  replayed: number;
  games: number;
}

export interface AdminDaily {
  date: string;
  visitors: number;
  players: number;
  games: number;
}

export interface AdminVisitor {
  visitorId: string;
  nickname: string;
  ip: string;
  userAgent: string;
  screen: string;
  firstAt: string;
  lastAt: string;
  visits: number;
  started: number;
  completed: number;
  isDeveloper: boolean;
  /** 개발자로 표시한 브라우저와 IP가 겹치는지 */
  sharesDeveloperIp: boolean;
}

export interface AdminFeedback {
  at: string;
  nickname: string;
  message: string;
}

export interface AdminErrorGroup {
  source: "SERVER" | "CLIENT";
  message: string;
  detail: string;
  count: number;
  firstAt: string;
  lastAt: string;
}

export interface AdminStats {
  summary: AdminSummary;
  daily: AdminDaily[];
  visitors: AdminVisitor[];
  feedback: AdminFeedback[];
  errors: AdminErrorGroup[];
}

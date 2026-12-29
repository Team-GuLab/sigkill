/**
 * 정상 게임이 가능한 최대 동시 접속 인원(N)과 가장 먼저 막히는 구간(M)을 찾는다.
 *
 *   node scripts/load-test.mjs                                  dev 서버
 *   node scripts/load-test.mjs --url http://localhost:8080      로컬 서버
 *   옵션: --step 120 (한 번에 늘리는 인원, 60의 배수)  --max 1200 (여기까지만)
 *
 * 실제 클라이언트와 같은 요청을 보내므로 서버는 테스트인지 모른다. 10명 중 9명은 6명씩 방을 만들어
 * 게임을 반복하고, 1명은 방 목록만 본다. 인원을 늘릴 때마다 60초씩 재고, 두 번 연속 기준을 넘으면 멈춘다.
 * nginx가 로그인을 1분에 20명으로 제한하므로 dev에서는 120명을 늘리는 데 약 6분 걸린다.
 * Node.js 22 이상과 `pnpm install`만 있으면 된다.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { parseArgs } from "node:util";
import { Client } from "@stomp/stompjs";

// 결과를 전과 비교할 수 있도록 기준을 고정한다
const MEASURE_SECONDS = 60;
const SETTLE_SECONDS = 15;
const MAX_MOVE_DELAY_MS = 200; // 칸 이동이 남에게 보이기까지, 통신 거리를 뺀 95% 값
const MAX_FAILURE_RATE = 0.01; // 접속 인원 대비 오류와 끊김
const REQUEST_TIMEOUT_MS = 10_000;

const { values: options } = parseArgs({
  options: {
    url: { type: "string", default: "https://dev.sigkill-quiz.kr" },
    step: { type: "string", default: "120" },
    max: { type: "string", default: "1200" },
  },
});
const base = new URL(options.url).origin;
const step = Number(options.step);
const max = Number(options.max);
if (!(step > 0 && step % 60 === 0 && max >= step)) {
  throw new Error("--step은 60의 배수, --max는 --step 이상이어야 합니다");
}
if (/^(www\.)?sigkill-quiz\.kr$/.test(new URL(base).hostname)) {
  throw new Error("운영 서버에는 부하를 보내지 않습니다");
}
const isLocal = new URL(base).hostname === "localhost";
const origin = isLocal ? "http://localhost:5173" : base;

const correctTexts = new Map(
  JSON.parse(
    readFileSync(
      new URL(
        "../../sigkill-server/src/main/resources/quiz/quiz.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ).map(quiz => [
    quiz.quizId,
    quiz.choices.find(c => c.choiceId === quiz.correctChoiceId).text,
  ]),
);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const between = (min, limit) => min + Math.random() * (limit - min);
const randomChoice = () => 1 + Math.floor(Math.random() * 4);
const percentile = (values, ratio) =>
  values.length === 0
    ? null
    : [...values].sort((a, b) => a - b)[
        Math.min(values.length - 1, Math.floor(values.length * ratio))
      ];

let connected = 0;
let stats;
const resetStats = () => {
  stats = { moves: [], drops: 0, errors: {}, probes: {} };
};
resetStats();
const countError = name => {
  stats.errors[name] = (stats.errors[name] ?? 0) + 1;
};

const request = (url, { method = "GET", headers, body, agent } = {}) =>
  new Promise((resolve, reject) => {
    const payload = body && JSON.stringify(body);
    const req = (url.startsWith("https") ? https : http).request(
      url,
      {
        method,
        agent,
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          ...headers,
          ...(payload && { "Content-Type": "application/json" }),
          ...(method === "POST" && {
            "Content-Length": Buffer.byteLength(payload ?? ""),
          }),
        },
      },
      res => {
        let text = "";
        res.on("data", chunk => (text += chunk));
        res.on("error", reject);
        res.on("end", () =>
          resolve({ status: res.statusCode, headers: res.headers, text }),
        );
      },
    );
    req.on("timeout", () => req.destroy(new Error("시간 초과")));
    req.on("error", reject);
    req.end(payload);
  });
const newAgent = () =>
  new (base.startsWith("https") ? https : http).Agent({
    keepAlive: true,
    maxSockets: 1,
  });

// ── 가상 이용자 ─────────────────────────────────────────────

const callApi = async (user, method, path, body) => {
  try {
    const res = await request(`${base}/api/v1${path}`, {
      method,
      body,
      agent: user.agent,
      headers: { origin, ...(user.cookie && { cookie: user.cookie }) },
    });
    if (res.status < 400)
      return { ...res, result: JSON.parse(res.text).result };
    if (res.status !== 429) countError(`HTTP ${res.status}`);
    return res;
  } catch (error) {
    countError(`HTTP ${error.code ?? error.message}`);
    return { status: 0 };
  }
};

const login = async () => {
  const user = { agent: newAgent() };
  for (;;) {
    const res = await callApi(user, "POST", "/users/guest-login", {
      browserId: randomBytes(16).toString("hex"),
      screen: "390x844@3",
      language: "ko-KR",
      timezone: "Asia/Seoul",
    });
    if (res.status === 429) {
      await sleep(3000);
      continue;
    }
    if (!res.result) return null;
    user.id = res.result.userId;
    user.cookie = res.headers["set-cookie"]
      .map(cookie => cookie.split(";")[0])
      .join("; ");
    return user;
  }
};

const openSocket = user =>
  new WebSocket(`${base.replace(/^http/, "ws")}/ws`, {
    headers: { cookie: user.cookie, origin },
  });

const watchRooms = async user => {
  for (;;) {
    await callApi(user, "GET", "/rooms?page=0&size=6");
    await sleep(5000);
  }
};

const play = (user, room) => {
  const isHost = room.players[0] === user;
  let socket;
  let gameId;
  let quizId;
  let isUp = false;
  let isPlannedDrop = false;
  let needsGameRejoin = false;
  let hasReadied = false;

  const client = new Client({
    webSocketFactory: () => (socket = openSocket(user)),
    reconnectDelay: 5000,
    heartbeatIncoming: 5000,
    heartbeatOutgoing: 10_000,
    connectionTimeout: REQUEST_TIMEOUT_MS,
    discardWebsocketOnCommFailure: true,
  });
  const send = (destination, body) => {
    if (client.connected) {
      client.publish({ destination, body: JSON.stringify(body) });
    }
  };
  const subscribe = (destination, onMessage) =>
    client.subscribe(destination, message =>
      onMessage(JSON.parse(message.body)),
    );

  const move = (targetQuizId, choiceNumber) => {
    if (quizId !== targetQuizId || !client.connected) return;
    room.sentAt.set(`${user.id}:${quizId}:${choiceNumber}`, performance.now());
    send("/app/game/submit", { gameId, quizId, choiceNumber });
  };

  // 사람처럼 1~8초 고민하고 70%는 정답을 고른다. 일부는 마음을 바꾸거나 움직이지 않는다
  const answer = quiz => {
    if (Math.random() < 0.08) return;
    const correctText = correctTexts.get(quiz.quizId);
    const correct = quiz.choices.find(c => c.text === correctText)?.number;
    const pick = () =>
      correct && Math.random() < 0.7 ? correct : randomChoice();
    const delay = between(1000, 8000);
    setTimeout(() => move(quiz.quizId, pick()), delay);
    if (Math.random() < 0.35) {
      const secondDelay = Math.min(9200, delay + between(400, 1500));
      setTimeout(() => move(quiz.quizId, pick()), secondDelay);
    }
  };

  const onGame = ({ type, payload }) => {
    if (type === "QUIZ_START") {
      quizId = payload.quiz.quizId;
      answer(payload.quiz);
      // 가끔 연결이 끊겼다 돌아온다
      if (!isHost && Math.random() < 0.002) {
        isPlannedDrop = true;
        needsGameRejoin = true;
        socket.close(4001);
      }
    } else if (type === "CHOICE_SUBMIT") {
      const key = `${payload.actor.userId}:${payload.quiz.quizId}:${payload.choiceNumber}`;
      const sentAt = room.sentAt.get(key);
      if (sentAt && payload.actor.userId !== user.id) {
        stats.moves.push(performance.now() - sentAt);
      }
    } else if (type === "QUIZ_END") {
      quizId = null;
    } else if (type === "GAME_END") {
      quizId = null;
      if (isHost) room.sentAt.clear();
      else {
        setTimeout(
          () => send("/app/room/ready", { roomId: room.id }),
          between(3000, 6000),
        );
      }
    }
  };

  const joinGame = id => {
    gameId = id;
    subscribe(`/topic/game/${gameId}`, onGame);
    subscribe("/user/queue/game", () => {});
    send("/app/game/load", { gameId });
  };

  const onRoom = event => {
    if (event.type === "GAME_START") joinGame(event.gameId);
    if (event.type !== "PLAYER_READY" || !isHost || !event.allReady) return;
    if (room.readyCount < room.players.length - 1) return;
    setTimeout(
      () => send("/app/room/start", { roomId: room.id }),
      between(300, 1500),
    );
  };

  client.onConnect = () => {
    isUp = true;
    connected++;
    subscribe(`/topic/room/${room.id}`, onRoom);
    subscribe("/user/queue/room", ({ type }) => {
      if (type !== "ROOM_SNAPSHOT" || !needsGameRejoin) return;
      needsGameRejoin = false;
      joinGame(gameId);
    });
    subscribe("/user/queue/errors", ({ code }) => countError(code));
    send("/app/room/join", { roomId: room.id });
    send("/app/room/snapshot", { roomId: room.id });
    if (isHost || hasReadied) return;
    hasReadied = true;
    setTimeout(
      () =>
        send("/app/room/move", {
          roomId: room.id,
          choiceNumber: randomChoice(),
        }),
      between(500, 2000),
    );
    setTimeout(
      () => {
        room.readyCount++;
        send("/app/room/ready", { roomId: room.id });
      },
      between(2500, 4500),
    );
  };
  client.onWebSocketClose = () => {
    if (!isUp) return countError("웹소켓 연결 실패");
    isUp = false;
    connected--;
    if (!isPlannedDrop) stats.drops++;
    isPlannedDrop = false;
  };
  client.activate();
};

const openRoom = async players => {
  const [host, ...guests] = players;
  await Promise.all(
    players.map(user => callApi(user, "GET", "/rooms?page=0&size=6")),
  );
  const { result } = await callApi(host, "POST", "/rooms", {
    roomTitle: "부하 테스트",
    capacity: players.length,
  });
  if (!result) return;
  const room = {
    id: result.room.roomId,
    players,
    readyCount: 0,
    sentAt: new Map(),
  };
  await callApi(host, "POST", `/rooms/${room.id}/join`);
  play(host, room);
  for (const guest of guests) {
    await sleep(between(50, 300));
    await callApi(guest, "POST", `/rooms/${room.id}/join`);
    play(guest, room);
  }
};

let waiting = [];
const addUsers = async count => {
  let failuresInARow = 0;
  for (let i = 0; i < count && failuresInARow < 5; i++) {
    const user = await login();
    failuresInARow = user ? 0 : failuresInARow + 1;
    if (user && i % 10 === 9) watchRooms(user);
    else if (user) waiting.push(user);
    if (waiting.length === 6) {
      openRoom(waiting);
      waiting = [];
    }
    await sleep(200);
  }
};

// ── 구간별 응답 측정 ─────────────────────────────────────────

const startProbes = async () => {
  const record = (name, ms, isOk = true) => {
    const probe = (stats.probes[name] ??= { times: [], failures: 0 });
    if (isOk) probe.times.push(ms);
    else probe.failures++;
  };
  const probeHttp = (name, url, everyMs, agent) =>
    setInterval(async () => {
      const startedAt = performance.now();
      const res = await request(url, { agent }).catch(() => null);
      record(name, performance.now() - startedAt, !!res && res.status < 500);
    }, everyMs);
  probeHttp("파일(nginx만)", `${base}/robots.txt`, 1000, newAgent());
  probeHttp("API(게임 서버)", `${base}/api/v1/rooms`, 1000, newAgent());
  probeHttp("새 연결", `${base}/robots.txt`, 2000);
  probeHttp("다른 사이트", "https://github.com/robots.txt", 5000);

  const user = await login();
  if (!user) throw new Error("로그인하지 못했습니다. 서버 주소를 확인하십시오");
  let sentAt = null;
  const client = new Client({
    webSocketFactory: () => openSocket(user),
    reconnectDelay: 2000,
    onConnect: () =>
      client.subscribe("/user/queue/pong", () => {
        if (sentAt) record("웹소켓", performance.now() - sentAt);
        sentAt = null;
      }),
    onWebSocketClose: () => {
      record("웹소켓", 0, false);
      sentAt = null;
    },
  });
  client.activate();
  setInterval(() => {
    if (!client.connected) return;
    if (sentAt && performance.now() - sentAt < REQUEST_TIMEOUT_MS) return;
    if (sentAt) record("웹소켓", 0, false);
    sentAt = performance.now();
    client.publish({ destination: "/app/ping", body: "{}" });
  }, 500);
};

const measure = async seconds => {
  resetStats();
  let eventLoopDelay = 0;
  let checkedAt = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    eventLoopDelay = Math.max(eventLoopDelay, now - checkedAt - 100);
    checkedAt = now;
  }, 100);
  await sleep(seconds * 1000);
  clearInterval(timer);
  const probes = Object.fromEntries(
    Object.entries(stats.probes).map(([name, { times, failures }]) => [
      name,
      {
        p95: percentile(times, 0.95),
        median: percentile(times, 0.5),
        failures,
      },
    ]),
  );
  return { ...stats, probes, connected, eventLoopDelay };
};

// ── 판정 ────────────────────────────────────────────────────

const judge = (result, users, baseline) => {
  const target = users * 0.9; // 방 목록만 보는 사람은 웹소켓을 쓰지 않는다
  const moveDelay =
    percentile(result.moves, 0.95) - baseline.probes["웹소켓"].median;
  const failures =
    result.drops + Object.values(result.errors).reduce((a, b) => a + b, 0);
  const reasons = [
    result.connected < target * (1 - MAX_FAILURE_RATE) &&
      `접속 ${result.connected}/${target}`,
    result.moves.length === 0 && "게임이 진행되지 않음",
    moveDelay > MAX_MOVE_DELAY_MS && `이동 지연 ${Math.round(moveDelay)}ms`,
    failures > target * MAX_FAILURE_RATE && `오류와 끊김 ${failures}건`,
  ].filter(Boolean);
  return { moveDelay, failures, reasons };
};

/** 서버 안을 보지 않고, 어느 구간이 먼저 나빠졌는지로 좁힌 추정이다 */
const findBottleneck = (result, baseline) => {
  const isBad = name => {
    const now = result.probes[name];
    const before = baseline.probes[name];
    if (!now || !before) return !!before;
    return now.failures > 1 || now.p95 > before.p95 + MAX_MOVE_DELAY_MS;
  };
  if (isBad("다른 사이트") || result.eventLoopDelay > 200) {
    return "테스트하는 컴퓨터나 통신이 느려짐. 이 결과는 쓰지 말 것";
  }
  const [file, api, socket, fresh] = [
    "파일(nginx만)",
    "API(게임 서버)",
    "웹소켓",
    "새 연결",
  ].map(isBad);
  if (result.drops > result.connected * 0.5) {
    return file
      ? "서버 컴퓨터 전체 (nginx까지 멈춤)"
      : "게임 서버가 꺼졌다 켜짐 (메모리 부족 의심)";
  }
  // 이미 연결된 웹소켓은 멀쩡한데 새 요청만 거절된다
  const isRefusing = Object.values(result.probes).some((p) => p.failures > 1);
  if (!socket && (isRefusing || result.errors["웹소켓 연결 실패"])) {
    return "nginx (연결 수 한도)";
  }
  if (file && api) return "서버 컴퓨터 전체 (CPU나 네트워크 부족)";
  if (file || fresh) return "nginx";
  if (api && socket) return "게임 서버 전체 (CPU나 메모리 정리)";
  if (api) return "게임 서버의 HTTP 처리";
  if (socket || result.moves.length > 0) {
    return "게임 서버의 실시간 메시지 처리";
  }
  return "특정하지 못함";
};

const printStep = (users, result, { moveDelay, failures, reasons }) => {
  const probes = Object.entries(result.probes)
    .map(
      ([name, { p95, failures: failed }]) =>
        `${name} ${p95 === null ? "-" : Math.round(p95)}ms${failed ? `(실패 ${failed})` : ""}`,
    )
    .join(", ");
  console.log(
    `${users}명 ${reasons.length ? `실패: ${reasons.join(", ")}` : "통과"} | 이동 지연 ${Math.round(moveDelay)}ms, 오류와 끊김 ${failures}건\n   95% 응답: ${probes}`,
  );
  if (failures)
    console.log("   오류:", { 끊김: result.drops, ...result.errors });
};

console.log(`${base} 부하 테스트. ${step}명씩 최대 ${max}명까지 늘립니다`);
await startProbes();
await sleep(3000);
const baseline = await measure(20);

let passed = 0;
let bottleneck = null;
for (let users = step; users <= max && !bottleneck; users += step) {
  await addUsers(step);
  await sleep(SETTLE_SECONDS * 1000);
  // 통신이 잠깐 나빴을 수 있으니 한 번 더 잰다.
  // 구간은 처음 나빠진 순간으로 좁힌다. 그 뒤에는 다른 곳까지 함께 느려진다
  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await measure(MEASURE_SECONDS);
    const verdict = judge(result, users, baseline);
    printStep(users, result, verdict);
    if (verdict.reasons.length === 0) {
      passed = users;
      bottleneck = null;
      break;
    }
    bottleneck ??= findBottleneck(result, baseline);
  }
}

console.log(
  `\nN = ${passed}명${bottleneck ? "" : " 이상 (한계에 닿지 않음)"}\nM = ${bottleneck ?? "찾지 못함"}${bottleneck ? " (바깥에서 잰 값으로 좁힌 추정)" : ""}`,
);
process.exit();

# Repository Guidelines

## Project Overview

실시간 퀴즈 게임 플랫폼 서버.

- 기술 스택: Spring Boot 3.5.10, Java 21, Spring WebSocket, Spring Security
- 인증: 세션 기반 게스트 인증
- 실시간 통신: STOMP over WebSocket
- 데이터 저장: 인메모리 저장소(휘발성). 이용 기록만 파일(이벤트 로그)에 남긴다

## Project Structure & Module Organization

- `src/main/java/com/gulab/sigkillserver`: 메인 애플리케이션 코드
    - `config/`: Security/STOMP/WebSocket 설정
    - `common/`: 공통 응답, BaseEntity, 전역 예외 처리
    - `domain/user`: 사용자 도메인
    - `domain/room`: 방 도메인
    - `domain/game`: 게임 도메인
    - `domain/analytics`: 이용 기록, 피드백, 오류 수집
    - `domain/admin`: 관리자 로그인과 통계
- `src/main/resources/application.yml`: 런타임 설정
- `src/test/java/com/gulab/sigkillserver`: 테스트 코드
- `docs/STOMP_MESSAGE_SPEC.md`: STOMP 단일 계약 문서(SSOT)
- `docs/QUIZ_GUIDE.md`: 퀴즈 작성 원칙. `quiz.json`을 바꾸기 전에 읽는다

## Build, Test, and Development Commands

- `./gradlew bootRun`: 로컬 서버 실행
- `./gradlew bootTestRun`: Redis 없이 로컬 서버 실행
- `./gradlew test`: 전체 테스트 실행
- `./gradlew test -DrunStressTests=true`: 동시성 부하 테스트까지 실행. `sigkill-server/`를 바꾼 PR에서 자동으로 실행된다
- `./gradlew test --tests "com.gulab.sigkillserver.domain.room.service.RoomServiceTest"`: 단일 테스트 클래스 실행
- `./gradlew clean build`: 클린/빌드/테스트/패키징
- Swagger: `http://localhost:8080/swagger-ui/index.html`

## Architecture Notes

### 인증 및 보안

- `Spring Security + Session` 기반.
- 비로그인 사용자는 게스트 로그인으로 세션 생성 후 접근.
- `SecurityConfig` 기준:
    - CSRF 비활성화, CORS 허용
    - `/api/**`는 `ROLE_GUEST` 필요
    - `/api/v1/users/guest-login`, `/api/v1/client-errors`, `/ws/**`, Swagger는 인증 없이 접근 가능
    - `/api/v1/admin/**`는 게임 세션과 별개인 관리자 쿠키로 확인한다 (`AdminAuthService`)

### 세션 인증 흐름

1. `POST /api/v1/users/guest-login`
2. 세션 ID 기반 사용자 조회/생성
3. 신규 사용자면 닉네임 생성
4. `Authentication`을 `SecurityContext` 및 세션에 저장
5. 이후 요청에서 `Principal.getName()`으로 세션 ID 조회

### 인메모리 저장소

- 저장소는 `ConcurrentHashMap` 기반
- 서버 재시작 시 데이터 초기화
- 방 하나당 게임 하나이므로 상태를 변경하는 모든 연산(방 입장/퇴장/준비/이동, 게임 시작/로드/퀴즈 시작/제출/종료)은 `roomId` 단위 락으로 직렬화 (`RoomLockManager`)
- `RoomLockManager`는 roomId(1000~9999)를 인덱스로 변환한 `ReentrantLock` 배열로 구현

## Coding Style & Naming Conventions

- Java 21, 4-space indentation, wildcard import 금지
- 도메인 경계 유지, 공통 로직은 `common`에 배치
- 클래스 명명:
    - `*Controller`, `*Service`, `*Repository`
    - DTO: `*Request`, `*Response`, STOMP payload는 `dto/stomp/*`
    - 에러 enum: `*ErrorCode`, 비즈니스 예외는 `CustomException`
- DTO는 가능한 `record` 등 불변 모델 선호

## Logging Policy

- Use channel-based MDC for log separation:
    - REST: `channel=REST` via `RestMdcFilter`
    - WebSocket/STOMP: `channel=WS` via `StompHandler` and `StompEventListener`
- Use metrics-first for performance measurement:
    - REST RPS/RPM: use Actuator `http.server.requests` metrics
    - WS traffic: use `sigkill.stomp.frames.total{command=...}` counter
    - Prometheus scrape endpoint: `/actuator/prometheus`
- Do not emit per-request `INFO` logs from REST controllers for polling/read APIs.
- Log level guideline:
    - Success: `INFO` only for state-changing operations (create/join/leave/ready/start/end)
    - Validation/business failure (`CustomException`, access denied): `WARN`
    - Unexpected runtime failure: `ERROR`
    - Polling/read success traces: `DEBUG` only when needed
- Keep REST/WS logs separated with `logback-spring.xml` channel-based sifting appenders (`/var/log/sigkill/REST.log`,
  `/var/log/sigkill/WS.log`).

## Testing Guidelines

- JUnit 5 + Spring Boot Test + AssertJ
- `@Nested`, 명시적 Given/When/Then 주석
- 테스트명은 서술형(이 저장소는 underscore + 한국어 스타일 사용)
- 핵심 비즈니스 로직의 정상/예외/경계 케이스 모두 커버

## Analytics & Admin Rules

- 이용 기록은 `EventLog`가 `app.event-log-path` 파일에 한 줄에 하나씩 JSON으로 덧붙인다. 집계는 저장하지 않고 관리자 페이지를 열 때 `AdminStatsService`가 계산한다
- 기록은 지우지 않는다. 예전 줄도 읽어야 하므로 `EventType`과 `data`의 이름을 바꾸지 말고 더하기만 한다
- 게임을 막지 않게 쓰기는 별도 스레드가 맡고, 실패해도 `WARN`만 남긴다
- 사람은 브라우저 쿠키(`SIGKILL_VISITOR`)로 구분한다. 봇은 기록하지 않는다
- 게임 완료는 결과가 나올 때 접속해 있는 사람만 센다. 탈락 여부는 상관없다
- 피드백(`POST /api/v1/feedback`)도 이벤트 로그에 남기고 관리자 페이지에서 본다
- `ERROR` 로그는 `ServerErrorRecorder`가 자동으로 수집하므로 따로 기록하지 않는다
- 수집 항목을 바꾸면 개인정보처리방침도 함께 고친다

## User Domain Rules

- 내 정보 수정은 `PATCH /api/v1/users/me` 하나로 한다. 항목이 늘면 `UserUpdateRequest`에 더한다
- 이름은 앞뒤 공백을 뺀 1~12자이고 `[봇]`으로 시작할 수 없다
- 외형(`Look`)은 색과 장신구의 조합이고 가입할 때 임의로 정한다. `ANTENNA`는 봇 전용이라 사람이 고를 수 없다
- 이름과 외형은 방에 입장할 때 `Player`로, 게임이 시작할 때 `GamePlayer`로 복사한다. 이미 들어간 방에는 다시 입장할 때 반영된다

## Room Domain Rules

### 방 생성

- 4자리 랜덤 방 번호(1000~9999), 중복 체크
- 방 제목: 1~20자 (공백만으로 구성 불가)
- 정원: `RoomConstants` 범위 검증
- 방장 권한의 단일 소스는 `Room.hostId`

### 방 조회/입장

- 목록 조회는 전체 방 반환, 입장 가능 방(WAITING + 정원 미달) 우선 정렬
- `INGAME` 상태 방은 입장 불가
- 정원 초과 시 입장 불가
- 방장이 내보낸 사람은 같은 방에 다시 입장 불가 (`Room.kickedUserIds`)

## Game Domain Working Memory

- 게임 시작 시 `Game`, `GamePlayer` 생성
- `GamePlayer`: `score=0`, `status=ALIVE`로 시작
- `Game`은 문제 순서 `quizIds`(불변 리스트) 보유. 생성 시 `List.copyOf(...)`로 고정
- 라운드 시작 시 `currentQuizIndex` 증가, `quizStartTime = Instant.now().toEpochMilli()` 기록
- 라운드 제한시간은 `GameConstants.QUIZ_COUNTDOWN_MILLIS = 10_000L`
- 답은 `Player.choiceNumber`(서 있는 칸) 하나로 판정한다. 입장할 때 1~4 중 임의로 정하고, 대기방 이동과 제한시간 내 제출로 바뀌며, 다음 문제에도 유지된다
- 라운드 종료 시 생존자 중 정답자는 `+1점`, 오답자와 방을 떠난 사람은 `DEAD`
- `DEAD` 플레이어도 게임이 끝날 때까지 문제를 풀고 정답 여부를 받는다. 점수는 오르지 않고 부활도 없다
- 종료 조건: 생존자 0명 또는 모든 문제 소진. 생존자가 1명이면 계속 진행한다
- 난이도는 0(입문)~5이고 쉬운 순으로 낸다. 안 낸 0단계 퀴즈가 있으면 하나는 꼭 뽑아 첫 문제로 낸다
- 낸 퀴즈는 `Room.askedQuizIds`에 남겨 같은 방의 다음 게임에서 뺀다. 남은 퀴즈가 모자라면 기록을 비우고 다시 돈다
- 게임 종료 후 결과(score 기반) 노출 후 `Game`, `GamePlayer` 삭제
- 종료 후 또는 마감 후 지연 제출은 `status`, `quizId`, `deadline` 검증에서 무시

## Data Model (In-Memory / Redis-Style Key Design)

### User

- Key: `user:{userId}`
- Fields:
    - `userId` (BIGINT, Key)
    - `sessionId` (STRING)
    - `nickname` (STRING)
    - `look` (색 + 장신구)
    - `role` (GUEST / BOT / USER / ADMIN)
- TTL: 세션 만료 시 자동 삭제

### Room

- Key: `room:{roomId}`
- Fields:
    - `roomId` (STRING, Key)
    - `roomTitle` (STRING)
    - `capacity` (INT)
    - `hostId` (BIGINT)
    - `status` (WAITING / INGAME)
- TTL: 방 폭파 시 명시적 삭제

### Player

- Key: `player:{userId}`
- Fields:
    - `userId` (BIGINT, Key)
    - `roomId` (STRING)
    - `nickname` (STRING)
    - `look` (색 + 장신구)
    - `readyStatus` (NOT_READY / READY)
    - `choiceNumber` (INT, 서 있는 칸 1~4)
- TTL: 방 폭파 시 명시적 삭제

### GamePlayer

- Key: `gamePlayer:{gameId}:{userId}`
- Fields:
    - `userId` (BIGINT, Key)
    - `gameId` (BIGINT)
    - `nickname` (STRING)
    - `look` (색 + 장신구)
    - `score` (INT)
    - `isLoaded` (BOOLEAN)
    - `gamePlayerStatus` (ALIVE / DEAD)
- TTL: 게임 종료 후 명시적 삭제

### Game

- Key: `game:{gameId}`
- Fields:
    - `gameId` (BIGINT)
    - `roomId` (STRING)
    - `quizIds` (List<BIGINT>)
    - `currentQuizIndex` (INT)
    - `quizStartTime` (LONG, epoch ms)
- TTL: 게임 종료 후 명시적 삭제(필요 시 결과 조회 유예)

### Static Quiz Data

DB 저장 없이 JSON/하드코딩으로 관리하며 서버 시작 시 1회 로드 후 불변 참조.

## STOMP Documentation Rule

- STOMP 경로(`@MessageMapping`), 토픽/큐 목적지, 이벤트 type/필드, 에러 코드 계약 변경 시 같은 PR에서 `docs/STOMP_MESSAGE_SPEC.md`를 함께 수정
- STOMP 문서는 단일 파일로 유지. 중복 가이드 문서 추가 금지

## Known Issues / TODO

- 플레이어의 다중 방 접속 처리 로직 보강 필요
- 방 목록 정렬 로직 개선 필요

## Commit & Pull Request Guidelines

- 커밋 포맷: `feat|fix|refactor|test|docs|chore: #<issue_number> <summary>`
- 예시: `refactor: #8 RoomService 메서드의 sessionId를 userId로 변경`
- PR 필수 포함:
    - 변경 요약 및 이유
    - 연동 이슈(`#8` 등)
    - 테스트 증거(`./gradlew test` 핵심 결과)
    - API/WebSocket 요청-응답 예시(동작 변경 시)

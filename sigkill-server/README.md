# sigkill-server

실시간 방(룸) 기반 게임 로비를 위한 Spring Boot 서버입니다.

## 빠른 시작

### 요구 사항

- Java 21
- Gradle Wrapper 사용 (`./gradlew`)

### 실행

```bash
./gradlew bootTestRun
```

로컬 화면(`http://localhost:*`)에서 접속할 수 있는 dev 설정으로 켭니다. 클라이언트 e2e 테스트도 이 서버를 씁니다.
배포와 같은 컨테이너로 띄우려면 아래를 사용합니다.

```bash
./gradlew clean build
docker compose up --build
```

방, 게임, 사용자, 로그인 세션은 모두 서버 메모리에 있습니다. 서버를 다시 켜면 사라지므로 접속해 있던 사람은 다시 로그인합니다.
서버를 여러 대로 늘리려면 이 저장소들을 먼저 밖으로 옮겨야 합니다.

### 테스트

```bash
./gradlew test
```

입장, 퇴장, 연결 끊김을 바꿨다면 실제로 접속해 확인하는 테스트를 반복해서 돌려 봅니다.

```bash
./gradlew test --rerun --tests '*RoomLifecycleStompTest'
```

## 주요 링크

- Swagger UI: [http://localhost:8080/swagger-ui/index.html#/](http://localhost:8080/swagger-ui/index.html#/)
- STOMP 계약 문서: [docs/STOMP_MESSAGE_SPEC.md](docs/STOMP_MESSAGE_SPEC.md)

## 정적 퀴즈 데이터

- 파일 위치: `src/main/resources/quiz/quiz.json`
- 작성 원칙: [docs/QUIZ_GUIDE.md](docs/QUIZ_GUIDE.md)
- 로딩 시점: 애플리케이션 시작 시 1회 로딩
- 관리 방식: `QuizRepository`가 시작 시 메모리 `Map` 인덱스로 로드 후 조회
- 로딩 실패/스키마 오류: 시작 단계에서 예외를 발생시켜 fail-fast
- 예외 코드: 로드/검증 실패는 `QuizErrorCode` 기반 `CustomException` 사용

## REST 기능

### 인증

- `POST /api/v1/users/guest-login`
  - HTTP 세션 게스트 로그인

### 관리자

- `POST /api/v1/admin/login`: 공유 비밀번호(`ADMIN_PASSWORD`)로 로그인. 비어 있으면 막는다
- `GET /api/v1/admin/stats`: 이용 통계와 오류
- `PUT /api/v1/admin/visitors/{visitorId}/developer`: 통계에서 뺄 개발자 기기 표시·해제

통계의 원본은 서버의 `/var/log/sigkill/events.jsonl`이다. 이 파일을 지우면 통계도 사라진다.

### 방 관리

- `GET /api/v1/rooms`
  - 방 목록 조회 (페이징)
- `POST /api/v1/rooms`
  - 방 생성
  - 응답 `result` 예시:

```json
{
  "room": {
    "roomId": "5340",
    "roomTitle": "새 퀴즈방",
    "hostId": 69,
    "capacity": 6,
    "status": "WAITING"
  }
}
```

- `POST /api/v1/rooms/{roomId}/join`
  - 방 입장
  - 응답 `result` 형식은 방 생성과 동일하게 `{"room": {...}}`

## STOMP 기능

### 연결 규칙

- Endpoint: `/ws`
- App Prefix: `/app`
- Broker Prefix: `/topic`, `/queue`
- 인증 기준 쿠키: `JSESSIONID`

### Room 명령

- `SEND /app/room/join`
- `SEND /app/room/bot`
- `SEND /app/room/leave`
- `SEND /app/room/ready`
- `SEND /app/room/unready`

### 구독 채널

- Room 브로드캐스트: `SUBSCRIBE /topic/room/{roomId}`
- 사용자 에러: `SUBSCRIBE /user/queue/errors`
- 사용자 pong: `SUBSCRIBE /user/queue/pong`

### 이벤트 타입

- `PLAYER_JOIN`
- `PLAYER_LEFT`
- `HOST_CHANGED`
- `PLAYER_READY`
- `PLAYER_UNREADY`
- `PONG`
- `ERROR` (예외 응답 type)

## 최근 추가된 실시간 안정성 기능

### 1) STOMP Heartbeat

- `SimpleBroker` heartbeat 활성화
- 값: `10000ms / 10000ms` (server->client / client->server)

### 2) Ping / Pong

- `SEND /app/ping` -> `SUBSCRIBE /user/queue/pong`
- 응답 필드: `type`, `userId`, `serverTime(epoch milliseconds)`

### 3) 비정상 종료 자동 퇴장 처리

- 클라이언트가 `leave` 없이 연결이 끊기면 30초 동안 재연결을 기다린 뒤 서버가 자동으로 퇴장 처리
- 필요 시 `PLAYER_LEFT`, `HOST_CHANGED`를 기존 room topic으로 브로드캐스트
- 이 경로에서는 game topic synthetic `GAME_LOADED`를 만들지 않음

### 4) SUBSCRIBE 인가 강화

- `/topic/room/{roomId}` 구독 허용:
  - 현재 해당 방 멤버
- `/topic/room/{roomId}` 구독 거부:
  - 현재 해당 방 멤버가 아닌 사용자(미참가/다른 방 참가)
- 사용자 큐는 허용 목록만 구독 가능:
  - `/user/queue/errors`
  - `/user/queue/room`
  - `/user/queue/game`
  - `/user/queue/pong`

### 5) 게임 타이머 전용 TaskScheduler

- 게임 라운드 타이머 용도로 별도 스케줄러 빈 사용
- 빈 이름: `gameTaskScheduler`
- 구현 클래스: `ThreadPoolTaskScheduler`
- 설정값:
  - `poolSize = 4`
  - `threadNamePrefix = game-task-`

### 6) 봇 가상 플레이어

- `/app/room/bot`은 방장만 호출 가능하며, 성공 시 room topic에 `PLAYER_JOIN` 뒤 지연된 `PLAYER_READY`가 순서대로 브로드캐스트됩니다.
- 봇은 별도 규칙 객체가 아니라 기존 `joinRoom`, `confirmJoin`, `readyPlayer`, `loadGame`, `submitChoice`, `leaveRoom` 서비스 경로를 그대로 호출합니다.
- `GAME_LOADED`는 사람/봇의 실제 `loadGame()` 결과만 브로드캐스트되며, 퇴장/연결 종료 후 보정용 synthetic 이벤트는 없습니다.
- 마지막 사람이 나가거나 `GAME_END` 후 사람 없이 봇만 남으면 방은 내부적으로 closing 상태가 되고, 새 입장은 `ROOM_CLOSING`으로 거부됩니다.
- `GAME_END` 후 사람이 남아 있으면 봇은 다시 `PLAYER_READY`를 브로드캐스트하고, 사람이 없으면 bot-only waiting room을 기존 `leaveRoom()` 경로로 정리합니다.

## Docker 실행 기본값

JVM 옵션은 [`Dockerfile`](./Dockerfile) 한 곳에서 정합니다.

- 힙 `-Xmx384m`, `SerialGC`, 컨테이너 제한 `768m`. 40개 방(사람과 봇 240명)이 동시에 플레이할 때 약 220MB를 씁니다
- 로그 폴더: `/var/log/sigkill`

## 자동배포(GitHub Actions) 메모

- 워크플로 파일:
  - dev: [`../.github/workflows/deploy-sigkill-server-develop.yml`](../.github/workflows/deploy-sigkill-server-develop.yml)
  - prod: [`../.github/workflows/deploy-sigkill-server-main.yml`](../.github/workflows/deploy-sigkill-server-main.yml)
- 배포용 compose 폴더:
  - dev: [`./deploy/dev/docker-compose.yml`](./deploy/dev/docker-compose.yml)
  - prod app: [`./deploy/prod/app/docker-compose.yml`](./deploy/prod/app/docker-compose.yml)
- Docker 이미지 태그:
  - 공통: `sha-<git sha>`
  - `develop` 브랜치: `develop`
  - `main` 브랜치: `latest`

### `develop` 브랜치

- 대상 인스턴스: 테스트용 dev 인스턴스
- 업로드 파일: [`./deploy/dev/docker-compose.yml`](./deploy/dev/docker-compose.yml)
- 배포 방식: `SPRING_PROFILES_ACTIVE=dev`를 명시한 뒤 `docker compose up -d --remove-orphans`
- 기동 서비스:
  - `sigkill-server`

필요 GitHub Secrets:

- `OCI_DEV_HOST`
- `OCI_USER`
- `OCI_SSH_KEY`
- `ADMIN_PASSWORD_DEV`
  - 관리자 페이지 비밀번호. 영문과 숫자만 쓴다. 없으면 관리자 로그인만 막힌다
- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`

### `main` 브랜치

- 대상 인스턴스:
  - Spring Boot 앱: `was-1`
- 업로드 파일: [`./deploy/prod/app/docker-compose.yml`](./deploy/prod/app/docker-compose.yml)
- 배포 방식:
  - 앱은 `was-1`에서 단독 기동
  - 앱 컨테이너는 원격 `docker login` 후 `SPRING_PROFILES_ACTIVE=prod docker compose up --pull always --remove-orphans`로 갱신

필요 GitHub Secrets:

- `PROD_WAS_HOST`
- `OCI_USER`
- `OCI_SSH_KEY`
- `ADMIN_PASSWORD_PROD`
- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`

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

## Docker 실행 기본값

JVM 옵션은 [`Dockerfile`](./Dockerfile) 한 곳에서 정합니다.

- 힙 `-Xmx384m`, `SerialGC`, 컨테이너 제한 `768m`. 40개 방(사람과 봇 240명)이 동시에 플레이할 때 약 220MB를 씁니다
- 로그 폴더: `/var/log/sigkill`

## 자동 배포

[`deploy-sigkill-server.yml`](../.github/workflows/deploy-sigkill-server.yml)이 이미지를 만들고 [`deploy/docker-compose.yml`](./deploy/docker-compose.yml)로 서버를 다시 켭니다. 8080 포트는 같은 서버의 nginx만 접속할 수 있습니다.

| 브랜치 | 서버 | 이미지 태그 | 필요한 GitHub Secrets |
|---|---|---|---|
| `develop` | dev | `develop`, `sha-<git sha>` | `OCI_DEV_HOST`, `ADMIN_PASSWORD_DEV` |
| `main` | 운영 | `latest`, `sha-<git sha>` | `PROD_WAS_HOST`, `ADMIN_PASSWORD_PROD` |

`OCI_USER`, `OCI_SSH_KEY`, `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`은 함께 씁니다.
관리자 페이지 비밀번호(`ADMIN_PASSWORD_*`)는 영문과 숫자만 씁니다. 없으면 관리자 로그인만 막힙니다.

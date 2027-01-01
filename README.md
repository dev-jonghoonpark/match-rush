# 매치 러시

같은 그림 찾기 실시간 멀티플레이 카드 게임 (방당 최대 4명). Node.js + Socket.IO.

- [로컬 실행 매뉴얼](docs/LOCAL_SETUP.md) — 설치부터 같은 Wi-Fi에서 여럿이 플레이하기까지

```bash
npm install
npm start          # http://localhost:3000
npm test
```

## 규칙
- 카드 57장, 장당 그림 8개. 어떤 두 카드든 같은 그림이 **정확히 하나** (7차 유한 사영평면).
- 각자 카드 1장을 받고 나머지는 가운데 더미. 내 카드와 가운데 카드의 공통 그림을 먼저 누르면
  가운데 카드를 가져와 그게 새 내 카드가 된다.
- 틀리면 1.5초 잠금. 더미가 바닥나면 가장 많이 모은 사람이 승리.

## 구조
- `server/deck.js` — 덱 생성 (사영평면)
- `server/game.js` — `Room`: 입장·시작·판정·라운드 진행. 소켓과 분리된 순수 로직이라 단위 테스트 대상
- `server/index.js` — Express 정적 서빙 + Socket.IO 이벤트, 방/세션 관리
- `public/` — 바닐라 JS 클라이언트

판정은 서버가 한다. 클릭에는 라운드 번호가 붙어 있어 동시에 눌러도 먼저 도착한 정답 하나만 인정되고
나머지는 `stale`로 버려진다. 재접속용 비밀 토큰은 sessionStorage에 두어 새로고침해도 같은 자리로 돌아온다
(공개 playerId와 분리돼 있어 남의 자리를 가로챌 수 없다).

### 소켓 이벤트
| 클라 → 서버 | 설명 |
|---|---|
| `room:create {name}` | 방 생성, ack `{ok, code, token, playerId}` |
| `room:join {code, name, token?}` | 입장/재접속 |
| `game:start` | 방장만 |
| `game:claim {round, symbol}` | ack `{ok}` 또는 `{error: wrong/locked/stale/not-playing}` |
| `game:lobby` | 종료 후 방장이 로비로 |
| `room:leave` | 나가기 |

서버 → 클라: `state` (방 전체 스냅샷, 변경 시마다 브로드캐스트)

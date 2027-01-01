# 로컬 실행 매뉴얼

내 컴퓨터에 서버를 띄우고, 같은 컴퓨터의 브라우저 탭이나 같은 Wi-Fi에 있는 폰·노트북으로 최대 4명이 함께 플레이하는 방법입니다.

## 1. 준비물

| 항목 | 버전 | 확인 명령 |
|---|---|---|
| Node.js | 18 이상 (권장 24) | `node -v` |
| npm | Node에 포함 | `npm -v` |
| Git | 아무 버전 | `git --version` |

### Node.js가 없다면

**macOS / Linux** — [nvm](https://github.com/nvm-sh/nvm) 사용을 권장합니다.

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
# 터미널을 새로 연 뒤
nvm install 24
```

저장소에 `.nvmrc`가 있으므로 프로젝트 폴더에서 `nvm use`만 해도 맞는 버전으로 바뀝니다.

**Windows** — https://nodejs.org 에서 LTS 설치 파일을 받아 설치하거나, `winget install OpenJS.NodeJS.LTS`.

## 2. 받아서 설치하기

```bash
git clone https://github.com/dev-jonghoonpark/match-rush.git
cd match-rush
npm install
```

## 3. 서버 실행

```bash
npm start
```

아래처럼 나오면 성공입니다. 서버를 끄려면 터미널에서 `Ctrl + C`.

```
http://localhost:3000
```

### 포트 바꾸기

3000번을 이미 쓰고 있다면 `PORT` 환경변수로 바꿉니다.

```bash
PORT=4000 npm start            # macOS / Linux
$env:PORT=4000; npm start      # Windows PowerShell
set PORT=4000 && npm start     # Windows cmd
```

## 4. 혼자 여러 명으로 테스트하기

같은 브라우저에서 **탭마다 다른 플레이어**로 취급됩니다 (재접속 정보를 탭 단위 sessionStorage에 저장하기 때문).

1. 탭 1에서 http://localhost:3000 → 닉네임 입력 → **방 만들기**
2. 로비의 **초대 링크 복사** → 탭 2~4에 붙여넣기 → 닉네임 입력 → **입장**
3. 탭 1(방장)에서 **게임 시작**

혼자서도 시작할 수 있습니다 (연습 모드처럼 동작).

## 5. 같은 Wi-Fi의 다른 기기와 함께 하기

서버는 모든 네트워크 인터페이스에서 접속을 받습니다. 다른 기기에서는 `localhost` 대신 **서버 컴퓨터의 내부 IP**로 들어오면 됩니다.

1. 서버 컴퓨터의 내부 IP 확인
   - macOS: `ipconfig getifaddr en0`
   - Linux: `hostname -I`
   - Windows: `ipconfig` → "IPv4 주소"
2. 예를 들어 IP가 `192.168.0.12`라면, 다른 기기 브라우저에서 `http://192.168.0.12:3000` 접속
3. 방장이 방을 만든 뒤 초대 링크를 메신저로 보내면 됩니다.
   방장이 `localhost`로 접속해 있으면 초대 링크도 `localhost`로 만들어지므로,
   **방장도 `http://192.168.0.12:3000`으로 접속**해서 방을 만드는 게 편합니다.

> 외부(다른 네트워크)에서 접속하게 하려면 공유기 포트포워딩이나 ngrok·Cloudflare Tunnel 같은 터널이 필요합니다.
> 이 매뉴얼의 범위는 같은 네트워크까지입니다.

## 6. 테스트 실행

```bash
npm test
```

덱 수학(모든 카드 쌍이 그림 정확히 1개 공유), 최대 인원, 오답 잠금, 동시 클릭 처리, 게임 종료를 검사합니다.

## 7. 문제 해결

| 증상 | 원인 / 해결 |
|---|---|
| `EADDRINUSE: address already in use :::3000` | 3000번 포트를 다른 프로그램이 사용 중. `PORT=4000 npm start`로 바꾸거나, 점유 프로세스 확인: `lsof -i :3000` (Windows: `netstat -ano \| findstr :3000`) |
| `npm start` 시 `Cannot find module 'express'` | `npm install`을 안 했거나 실패. 프로젝트 폴더에서 다시 `npm install` |
| 문법 오류·`SyntaxError` | Node 버전이 너무 낮음. `node -v`가 18 이상인지 확인 |
| 다른 기기에서 접속이 안 됨 | ① 같은 Wi-Fi인지 확인 (게스트 Wi-Fi는 기기 간 통신이 막혀 있는 경우가 많음) ② 서버 컴퓨터 방화벽에서 Node 허용 (Windows는 첫 실행 때 뜨는 방화벽 창에서 "개인 네트워크" 허용, macOS는 시스템 설정 → 네트워크 → 방화벽) ③ IP를 다시 확인 |
| "방을 찾을 수 없습니다" | 서버를 재시작하면 방이 모두 사라집니다 (메모리 저장). 방을 새로 만드세요 |
| "이미 게임이 진행 중입니다" | 게임 중에는 새 사람이 들어올 수 없습니다. 판이 끝나고 방장이 **로비로**를 누른 뒤 입장 |
| "방이 가득 찼습니다" | 방당 최대 4명 |
| 새로고침했더니 처음 화면 | 탭을 닫았다 열면 재접속 정보가 사라집니다. 같은 탭에서 새로고침하면 자리로 복귀합니다 |

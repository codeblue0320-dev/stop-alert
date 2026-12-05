# stop-alert

버스·전철에서 내릴 곳을 지나치지 않게, 하차 정류장 직전에 전체화면 알림과 진동으로 알려 주는 앱입니다.

- 기획서: https://claude.ai/artifact/8ocuzoCCXFKsfHiF974kjk
- 화면 프로토타입: https://claude.ai/artifact/HGbQAZmNDjtNTErDZ33qKr

## 지금 되는 것과 아직 안 되는 것

| 구분 | 상태 |
| --- | --- |
| 여섯 화면(주변 정류장 → 노선 → 하차 지점 → 확인 → 이동 중 → 알림) | 동작. 예시 데이터 기준 |
| 알림 판정 로직(몇 정거장 전, GPS 끊김 복구, 짧은 여정 처리) | 동작. 단위 테스트 있음 |
| 이동 중 화면의 진행 | 시험 주행 버튼으로만 진행. 실제 GPS 추적은 다음 단계 |
| 알림 화면의 진동 | 앱이 열려 있을 때만 동작. 화면이 꺼진 상태의 전체화면 알림은 다음 단계 |
| 이어폰 알림음 | 아직 없음 |
| TAGO 버스 API 호출 | 여섯 기능 모두 실제 인증키로 정상 응답 확인(2026-12-05) |
| 지원 지역 | TAGO 도시코드에 대전, 대구, 경기 시군이 있음. 서울은 없어서 서울시 API를 따로 붙여야 함 |
| 앱에서 실제 데이터로 화면 확인 | 아직 안 해 봄 |
| 서울 API, 전철, 아이폰 | 아직 없음 |

## 폴더 구성

```
mobile/   앱 (Expo SDK 58, React Native, TypeScript, Expo Router)
  src/app/          화면. 파일 하나가 화면 하나
  src/components/   화면 공통 부품
  src/state/        화면을 넘어가며 고른 내용(정류장, 노선, 하차 지점, 알림 시점)
  src/lib/          화면과 무관한 로직
    alertEngine.ts    현재 위치로 "알림을 울릴지" 판정
    transit/          교통 데이터. tago.ts(실제 API), sample.ts(예시 데이터)
server/   중계 서버. 인증키를 보관하고 TAGO를 대신 호출
  src/relay.mjs       허용된 기능과 인자만 통과시키는 핵심 로직
  api/tago.mjs        서버리스 함수 진입점
  scripts/check-tago.mjs  인증키로 각 기능을 실제 호출해 보는 점검 스크립트
```

## 실행 방법

Node.js 22 이상이 필요합니다.

### 1. 앱을 예시 데이터로 실행

```bash
cd mobile
npm install
npx expo start
```

폰에 Expo Go 앱을 설치하고 터미널에 나오는 QR 코드를 찍으면 실행됩니다. 브라우저에서 보려면 `npx expo start --web`을 씁니다.

### 2. API 점검 (인증키 필요)

```bash
cd server
cp .env.example .env     # .env 를 열어 DATA_GO_KR_SERVICE_KEY 에 인증키(Decoding)를 넣는다
npm run check
```

각 기능이 정상인지, TAGO 도시코드에 서울·경기·대전·대구가 있는지, 지역별로 실시간 정보가 실제로 오는지 출력됩니다. 인증키는 출력되지 않습니다.

### 3. 앱을 실제 데이터로 실행

```bash
cd server && npm run dev          # 중계 서버가 8787 포트에서 실행된다
```

`mobile/.env.example`을 `mobile/.env`로 복사하고, 중계 서버 주소를 넣은 뒤 앱을 다시 시작합니다. 폰에서 실행할 때는 `localhost` 대신 컴퓨터의 IP 주소를 씁니다(폰과 컴퓨터가 같은 와이파이에 있어야 합니다).

```
EXPO_PUBLIC_RELAY_URL=http://192.168.0.10:8787
```

## 검사

```bash
cd mobile && npm run typecheck && npm test
cd server && npm test
```

## 인증키 다루기

- 인증키는 `server/.env`에만 둡니다. `.env` 파일은 저장소에 올라가지 않도록 설정돼 있습니다.
- 앱(`mobile/`)에는 인증키를 넣지 않습니다. 앱은 중계 서버 주소만 압니다.
- 중계 서버에는 아직 호출 횟수 제한이 없습니다. 외부에 배포하기 전에 추가해야 합니다.

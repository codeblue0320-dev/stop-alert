# stop-alert

버스·전철에서 내릴 곳을 지나치지 않게, 하차 정류장 직전에 전체화면 알림과 진동으로 알려 주는 앱입니다.

- 기획서: https://claude.ai/artifact/8ocuzoCCXFKsfHiF974kjk
- 화면 프로토타입: https://claude.ai/artifact/HGbQAZmNDjtNTErDZ33qKr

## 지금 되는 것과 아직 안 되는 것

| 구분 | 상태 |
| --- | --- |
| 여섯 화면(주변 정류장 → 노선 → 하차 지점 → 확인 → 이동 중 → 알림) | 동작. 예시 데이터 기준, 웹 실행으로 확인 |
| 알림 판정 로직(몇 정거장 전, GPS 끊김 복구, 짧은 여정 처리) | 동작. 단위 테스트 있음 |
| 실제 위치 추적(안드로이드) | 코드 작성됨. 앱을 닫거나 화면을 꺼도 추적이 이어지도록 포그라운드 서비스를 씀. 실제 폰에서 확인 필요 |
| 하차 알림(안드로이드) | 코드 작성됨. 화면이 꺼져 있으면 잠금화면 위 전체화면, 폰을 쓰는 중이면 화면 위쪽 배너로 표시. 해제할 때까지 진동. 실제 폰에서 확인 필요 |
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
  src/services/     기기 기능. tracking.ts(위치 추적), alarm.ts(알림과 진동)
  src/lib/          화면과 무관한 로직
    alertEngine.ts    현재 위치로 "알림을 울릴지" 판정
    tripRuntime.ts    진행 중인 탑승 상태. 화면과 백그라운드 작업이 함께 본다
    transit/          교통 데이터. tago.ts(실제 API), sample.ts(예시 데이터)
server/   중계 서버. 인증키를 보관하고 TAGO를 대신 호출
  src/relay.mjs       허용된 기능과 인자만 통과시키는 핵심 로직
  api/tago.js         서버리스 함수 진입점
  scripts/check-tago.mjs  인증키로 각 기능을 실제 호출해 보는 점검 스크립트
```

## 실행 방법

Node.js 22 이상이 필요합니다.

### 1. 앱 실행

위치 추적과 알림은 Expo Go에서 동작하지 않습니다. 전용 설치 파일(개발 빌드)을 한 번 만들어 폰에 설치해야 합니다.

```bash
cd mobile
npm install
npx eas-cli@latest login                                         # expo.dev 계정으로 로그인
npx eas-cli@latest build --profile development --platform android
```

빌드가 끝나면 나오는 QR 코드나 주소로 폰에 APK를 설치합니다. 그다음 컴퓨터에서 개발 서버를 켜고, 폰에서 설치한 앱을 열어 연결합니다(같은 와이파이).

```bash
npx expo start --dev-client
```

화면만 빠르게 보려면 `npx expo start --web`으로 브라우저에서 볼 수 있습니다. 이때는 위치 추적과 알림 없이 시험 버튼으로만 진행됩니다.

#### 폰에서 확인할 것

1. 정류장, 노선, 하차 지점을 고르고 "알림 시작"을 누른다. 위치와 알림 권한을 허용한다.
2. 상단바에 "하차 알림 켜짐" 표시가 생기는지 본다.
3. "시험: 10초 뒤 알림"을 누르고 바로 화면을 끈다. 10초 뒤 화면이 켜지며 알림 화면이 뜨고 진동이 이어지는지 본다.
4. 다시 시작한 뒤, 이번에는 "시험: 10초 뒤 알림"을 누르고 다른 앱을 연다. 화면 위쪽에 알림 배너가 뜨고 진동이 이어지는지 본다.
5. "알림 해제"를 누르면 진동이 멈추고 상단바 표시가 사라지는지 본다.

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

## 중계 서버 배포 (Vercel)

폰이 집 와이파이 밖에서도 실제 데이터를 받으려면 중계 서버가 인터넷에 떠 있어야 합니다.

1. vercel.com 에서 **Add New > Project**를 누르고 이 저장소를 가져온다.
2. **Root Directory**를 `server`로 바꾼다. Framework Preset은 `Other`로 둔다.
3. **Environment Variables**에 이름 `DATA_GO_KR_SERVICE_KEY`, 값에 인증키(Decoding)를 넣는다.
4. **Deploy**를 누른다.
5. 배포된 주소 뒤에 `/api/tago?op=cityCodes`를 붙여 브라우저로 열어, 도시 목록이 보이는지 확인한다.

기본 브랜치(`main`)의 배포만 누구나 접근할 수 있는 주소를 받는다. 다른 브랜치의 배포는 로그인이 필요해 앱에서 쓸 수 없다.

## 검사

```bash
cd mobile && npm run typecheck && npm test
cd server && npm test
```

## 인증키 다루기

- 인증키는 `server/.env`에만 둡니다. `.env` 파일은 저장소에 올라가지 않도록 설정돼 있습니다.
- 앱(`mobile/`)에는 인증키를 넣지 않습니다. 앱은 중계 서버 주소만 압니다.
- 중계 서버에는 아직 호출 횟수 제한이 없습니다. 외부에 배포하기 전에 추가해야 합니다.

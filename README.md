# GLOBAL WATCH — 글로벌 재난·안보 종합관제

전 세계 지진·태풍·홍수·산불·화산·가뭄·감염병(+선택: 분쟁·공습·시위) 이벤트를 **2D 지도 / 3D 지구본**에 모으고,
주요 매체 헤드라인을 하단 전광판으로 흘려 보여주는 대시보드입니다. 자동 수집기가 10분마다 데이터를 모아 저장하고 일별 기록을 쌓습니다.

## 데이터 소스
| 소스 | 레이어 | 키 |
|---|---|---|
| USGS | 지진 (M4.5+) | 불필요 |
| GDACS | 태풍·홍수·화산·산불·가뭄 (유형별 분할 수집, 기본 200건) | 불필요 |
| NASA EONET | 산불·화산·폭풍·홍수 | 불필요 |
| WHO Disease Outbreak News | 감염병 (국가 중심점) | 불필요 |
| ACLED | 무력충돌·공습·시위 | `ACLED_EMAIL`, `ACLED_PASSWORD` |
| RSS 6종 | 뉴스 티커 | 불필요 (`NEWS_FEEDS`로 교체 가능) |

## 구조
```
public/            화면 (index.html, app.css, app.js, 세계 지도)
api/events.js      GET  /api/events   저장된 스냅샷 (10분 지나면 새로 수집)
api/news.js        GET  /api/news     뉴스 헤드라인
api/collect.js     POST /api/collect  자동 수집 실행 (크론·버튼)
api/status.js      GET  /api/status   수집기 상태
api/history.js     GET  /api/history  일별 누적 기록 (최대 400일)
lib/               수집기·소스·저장소 (Vercel Blob, 없으면 메모리)
.github/workflows/collect.yml  10분마다 /api/collect 호출
test/run.mjs       네트워크 없이 수집기 검증 (npm test)
```

## 환경변수 (Vercel → Settings → Environment Variables)
| 변수 | 용도 |
|---|---|
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob 저장소 (Storage에서 Blob 연결 시 자동 생성) |
| `CRON_SECRET` | 크론 인증. 있으면 간격 제한 없이 수집 |
| `ACLED_EMAIL`, `ACLED_PASSWORD` | ACLED 분쟁 데이터 |
| `GDACS_MAX` | GDACS 최대 건수 (기본 200) |
| `NEWS_FEEDS` | 뉴스 RSS 목록 `이름|URL,이름|URL` |

## 자동 배포
이 저장소를 Vercel 프로젝트에 연결하면 `main`에 push할 때마다 자동 배포됩니다.

## 단축키
`Ctrl+K` 검색·명령 · `G` 2D↔3D · `R` 자동 회전 · `[` `]` `B` 패널 · `P` 재생 · `F` 관제 모드 · `T` 테마 · `1` `2` `3` 기간 · `?` 도움말

## 로컬 실행
```
npm install
node dev-server.mjs   # http://localhost:3000
npm test
```

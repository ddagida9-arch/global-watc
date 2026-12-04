# GLOBAL WATCH — 글로벌 재난·안보 종합관제

전 세계 지진·태풍·홍수·산불·화산·가뭄·감염병(+선택: 분쟁·공습·시위) 이벤트를 **2D 지도 / 3D 지구본**에 모으고,
주요 매체 헤드라인을 하단 전광판으로 흘려 보여주는 대시보드입니다. 자동 수집기가 10분마다 데이터를 모아 저장하고 일별 기록을 쌓습니다.

## v4 새 기능
- **언어별 실시간 뉴스**: 오른쪽 위에서 언어를 바꾸면 하단 티커가 그 언어의 뉴스(Google 뉴스 언어판: 재난 키워드 + 세계 헤드라인, 2:1 비율)로 바뀌고, GDACS 경보는 언어와 관계없이 함께 흐릅니다. 티커 왼쪽 배지에 언어 코드 표시 (`/api/news?lang=ja`)
- **내 위치 주변** (왼쪽 패널): GPS 또는 지도 중심을 기준으로 반경 300~2000km 안의 이벤트 요약·가까운 순 목록, 지도에 반경 링 표시, 반경 안에 주의 이상 새 이벤트가 생기면 알림(화면·소리·브라우저)
- **현장 날씨** (이벤트 상세 카드): Open-Meteo로 기온·습도·풍속·돌풍·3일 최대 돌풍·3일 강수 합계를 보여 주고, 산불 확산·추가 강우·강풍 위험을 자동 표시 (키 불필요)
- 새 문구 20개 언어 번역 (`public/i18n-v4.js`), 관심 지역을 그릴 때 다른 지도 표시가 지워지던 문제 수정

## v3 새 기능
- **아이콘 레일**: 왼쪽 패널을 접으면 12개 위험 레이어 아이콘이 세로 레일로 남아 바로 켜고 끌 수 있고, 오른쪽 패널을 접으면 심각·경계·주의 건수 카운터가 남습니다
- **색상 스튜디오** (🎨 버튼): 강조 색상 6종 + 직접 선택, 레이어별 색상 직접 지정, 강조 색상 기준 팔레트 **자동 생성**(분쟁·공습은 붉은 계열 유지)
- **밀도 히트맵** 레이어 (`H`): 심각도 가중 밀도를 2D·3D 모두에 표시
- **상황 브리핑** (`I`): 현재 조건의 KPI·직전 기간 대비 증감·주요 이벤트·피해 국가·관심 지역 요약, 복사·인쇄
- **이벤트 공유 링크**: 상세 카드에서 `?ev=` 링크 복사, 주변 500km 이벤트 목록
- **앱 설치(PWA)**: 홈 화면/데스크톱 앱으로 설치, 오프라인일 때 마지막 데이터 표시
- 새 문구는 모두 20개 언어로 번역 (`public/i18n-v3.js`)

## 데이터 소스
| 소스 | 레이어 | 키 |
|---|---|---|
| USGS | 지진 (M4.5+) | 불필요 |
| GDACS | 태풍·홍수·화산·산불·가뭄 (유형별 분할 수집, 기본 200건) | 불필요 |
| NASA EONET | 산불·화산·폭풍·홍수 | 불필요 |
| WHO Disease Outbreak News | 감염병 (국가 중심점) | 불필요 |
| ACLED | 무력충돌·공습·시위 | `ACLED_EMAIL`, `ACLED_PASSWORD` |
| RSS 6종 | 뉴스 티커 | 불필요 (`NEWS_FEEDS`로 교체 가능) |
| Google 뉴스 언어판 (20개 언어) | 선택 언어 뉴스 티커 | 불필요 |
| Open-Meteo | 이벤트 현장 날씨 (브라우저에서 직접 호출) | 불필요 |

## 구조
```
public/            화면 (index.html, app.css, app.js, i18n.js·i18n-v3.js 20개 언어, sw.js·manifest PWA, 세계 지도)
api/events.js      GET  /api/events   저장된 스냅샷 (10분 지나면 새로 수집)
api/news.js        GET  /api/news?lang=xx  선택 언어 뉴스 + GDACS 경보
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

## 자동 배포 (GitHub → Vercel)
한 번만 연결하면 `main`에 push할 때마다 자동으로 프로덕션 배포됩니다.
1. Vercel 대시보드 → `global-watch` 프로젝트 → **Settings → Git**
2. **Connect Git Repository** → GitHub → `ddagida9-arch/global-watc` 선택
3. Production Branch가 `main`인지 확인
이후에는 `git push` 만 하면 배포됩니다 (CLI로 다시 배포할 필요 없음).

## 단축키
`Ctrl+K` 검색·명령 · `G` 2D↔3D · `R` 자동 회전 · `[` `]` `B` 패널 · `P` 재생 · `H` 히트맵 · `I` 브리핑 · `F` 관제 모드 · `T` 테마 · `1` `2` `3` 기간 · `?` 도움말

## 로컬 실행
```
npm install
node dev-server.mjs   # http://localhost:3000
npm test
```

# subway-underwater

서울시 공공데이터(지하철 유출지하수)를 지도 위에 시각화하는 웹 서비스. Cloudflare에서 서비스한다.

## 목적

서울 열린데이터광장의 지하철 유출지하수 데이터를 주기적으로 수집해, 지도 위에 역별/건물별 유출지하수량을 마커로 표시한다.

## 데이터 소스

- **서울시 지하철 유출지하수 현황** (`OA-15610`, 서비스명 `VTsOutflowSubwayOu`)
  https://data.seoul.go.kr/dataList/OA-15610/S/1/datasetView.do
  실제 인증키로 호출해 살아있음을 확인했다 (전체 약 9,000여 행, 역별/조사년도별 이력 포함). 필드: `SBWY_STNS_NM`(역명), `LINE_NM`(호선/구간명), `EXMN_YR`(조사년도), `AVG_OCRN_QY`(일평균 발생량, 톤/일).
  `서울시 건축물 유출지하수 현황`(`OA-15607`)도 검토했으나 건물명/주소만 있고 지하철역·호선 필드가 없어 이 서비스의 데이터 모델과 맞지 않아 사용하지 않는다.
- 갱신주기는 **"수시"**(비정기)로 표기되어 있지만 실제로는 역당 조사년도 단위(연 1회 내외로 추정)로만 값이 바뀌는 것으로 보인다. 시간 단위로 자주 수집할 실익이 없다고 판단해 Cron은 하루 1회로 설정했다(`wrangler.toml`). 그래서 이 서비스는 마커에 수집 시각을 노출하지 않고, **몇 년도 조사 데이터인지(조사년도)**만 보여준다.
- 서울 Open API 인증키는 https://data.seoul.go.kr 회원가입 후 마이페이지에서 발급받는다. 로컬 개발 시 `.dev.vars`의 `SEOUL_API_KEY`에, 운영 배포 시 `wrangler secret put SEOUL_API_KEY`로 등록한다. 이 값은 절대 커밋하지 않는다.
- 원본 데이터에 위경도 좌표가 없어, 역명 기준 정적 좌표 매핑을 `data/station-coordinates.json`에 별도로 유지하고 수집 시점에 조인한다. API의 역명 표기("강남역")와 매핑 파일의 표기("강남")가 달라도 매칭되도록 `scheduled.ts`에서 끝의 "역"과 괄호 주석을 제거해 정규화한 뒤 비교한다. 같은 역이 조사년도별로 여러 행 존재하며, `leak_records`는 `(station_id, survey_year)` 복합키로 **모든 연도 이력을 보존**한다 — 이를 이용해 프런트엔드가 역별 유출량 시계열(최대 10년치)을 팝업에 스파크라인으로 표시한다.

## 아키텍처

단일 Cloudflare Worker 프로젝트로 정적 자산 + API + 배치 수집 + DB를 모두 관리한다.

```
브라우저 (Leaflet + OSM 타일)
   │  GET /api/leaks
   ▼
Cloudflare Worker (assets + fetch handler)
   │  읽기
   ▼
D1 (stations, leak_records)
   ▲  주기적 upsert
   │
Cron Trigger → scheduled 핸들러 → 서울시 Open API 호출 (OA-15610, 페이지네이션으로 전체 수집)
                                  → station-coordinates.json과 정규화 매칭 후 조인
```

- 프런트엔드는 서울시 API를 직접 호출하지 않는다 (CORS, 인증키 노출, 호출 횟수 제한 보호를 위해 Worker가 대신 호출하고 D1에 캐싱).
- `/api/leaks`는 역별 최신 조사년도 값과 함께 `history`(조사년도 오름차순 이력) 배열을 JSON으로 반환한다. 수집 시각은 응답에 포함하지 않는다.

## 배포 대상

Cloudflare Workers (`wrangler` CLI). Pages를 별도로 쓰지 않고 Worker의 정적 자산 서빙 기능으로 프런트엔드까지 함께 배포한다.

## 폴더 구조

```
subway-underwater/
├── wrangler.toml
├── package.json
├── tsconfig.json
├── .dev.vars                      # SEOUL_API_KEY (git-ignored, 로컬 전용)
├── migrations/
│   └── 0001_init.sql              # D1 스키마
├── data/
│   └── station-coordinates.json   # 역명/호선 -> 위도/경도 정적 매핑
└── src/
    ├── worker/
    │   ├── index.ts               # fetch 핸들러: /api/* 라우팅 + 정적 자산 서빙
    │   ├── scheduled.ts           # cron 핸들러: 서울시 API 수집 -> D1 upsert
    │   ├── seoulApi.ts            # 서울시 Open API 클라이언트 (OA-15610, VTsOutflowSubwayOu)
    │   └── db.ts                  # D1 쿼리 헬퍼
    └── frontend/
        ├── index.html
        ├── main.ts                # 지도 초기화, /api/leaks 폴링, 마커 렌더링
        ├── map.ts                 # Leaflet 설정 (OSM 타일)
        └── style.css
```

## 로컬 개발

```
pnpm install
pnpm exec wrangler d1 execute subway-underwater-db --local --file=migrations/0001_init.sql
pnpm dev              # wrangler dev
```

## 배포

```
pnpm exec wrangler d1 execute subway-underwater-db --remote --file=migrations/0001_init.sql
pnpm exec wrangler secret put SEOUL_API_KEY
pnpm deploy           # wrangler deploy
```

## 패키지 매니저

이 프로젝트는 **pnpm**을 사용한다 (`npm`/`yarn` 대신). `packageManager` 필드로 버전을 고정한다.

## 문서 위치 규칙

`CLAUDE.md`와 `README.md`는 관례/툴링상 저장소 루트에 있어야 하므로 루트에 유지한다 (Claude Code는 루트의 CLAUDE.md를 자동으로 읽고, GitHub은 루트의 README.md를 저장소 메인 화면에 표시한다). 그 외 모든 마크다운 문서는 `docs/` 아래에 둔다.

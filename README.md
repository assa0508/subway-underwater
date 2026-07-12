# subway-underwater

서울 지하철 유출지하수 현황을 지도에 표시하는 서비스. 상세 아키텍처와 데이터 소스 설명은 [CLAUDE.md](./CLAUDE.md) 참고.

## 현재 상태

- 배포됨: https://subway-underwater.assa0508.workers.dev
- Cloudflare 계정 연결, D1 생성/마이그레이션, `SEOUL_API_KEY` 시크릿 등록까지 완료
- `data/station-coordinates.json`에 수도권 전철 전 노선 784개 역 좌표가 채워져 있음 (서울시 "서울시 역사마스터 정보" `OA-21232` 기준, 상세는 [docs/station-coordinates.md](./docs/station-coordinates.md) 참고)
- 아직 git 커밋이 없는 상태 (전체 파일이 untracked)

아래는 처음부터 다시 세팅할 때 필요한 전체 절차다.

## 0. 사전 준비 (최초 1회)

1. **Node.js 설치** (LTS 버전 권장): https://nodejs.org
2. **git 설치**: https://git-scm.com
3. **pnpm 설치** (Node.js에 내장된 corepack 사용을 권장, 관리자 권한 문제가 있으면 `npm install -g pnpm`)
   ```
   corepack enable
   corepack prepare pnpm@latest --activate
   ```
4. **Cloudflare 계정**과 `wrangler` 로그인
   ```
   pnpm exec wrangler login
   ```
5. **서울 열린데이터광장 인증키 발급**
   - https://data.seoul.go.kr 회원가입 → 마이페이지 → 인증키 신청
   - 서비스명(`VTsOutflowSubwayOu`)은 이미 `src/worker/seoulApi.ts`에 반영되어 있으므로 키만 발급받으면 된다.

## 1. 로컬 개발

```bash
git init
pnpm install

cp .dev.vars.example .dev.vars   # 실제 인증키로 SEOUL_API_KEY 값 채우기

pnpm exec wrangler d1 create subway-underwater-db
# 출력된 database_id를 wrangler.toml의 REPLACE_WITH_D1_DATABASE_ID 자리에 붙여넣기

pnpm db:migrate:local
pnpm dev
```

`pnpm dev`는 프런트엔드를 빌드하고 `wrangler dev`로 로컬 서버를 띄운다. 브라우저에서 표시되는 로컬 주소로 접속해 지도가 뜨는지 확인한다.

cron을 로컬에서 수동으로 한번 실행해 데이터가 D1에 채워지는지 확인하려면, `wrangler dev` 실행 중에 다른 터미널에서:

```bash
curl "http://127.0.0.1:8787/cdn-cgi/handler/scheduled"
```

## 2. Cloudflare 배포

```bash
pnpm db:migrate:remote
pnpm exec wrangler secret put SEOUL_API_KEY
pnpm deploy
```

배포 후 Cloudflare가 부여한 `*.workers.dev` 주소(또는 연결한 커스텀 도메인)로 접속해 지도와 데이터가 정상 표시되는지 확인한다. Cron은 `wrangler.toml`의 `[triggers]` 설정(`0 * * * *`, 매시 정각)에 따라 자동 실행된다.

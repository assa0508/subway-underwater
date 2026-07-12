-- 역/건물 위치(정적 매핑에서 로드)
CREATE TABLE IF NOT EXISTS stations (
  station_id TEXT PRIMARY KEY,        -- 예: "2호선-강남"
  name       TEXT NOT NULL,           -- 역명
  line       TEXT NOT NULL,           -- 호선
  lat        REAL NOT NULL,
  lon        REAL NOT NULL
);

-- 서울시 API에서 수집한 유출지하수 관측값. 역당 조사년도별로 이력을 모두 보존해
-- 시계열(최대 10년치)을 그릴 수 있게 한다 (station_id, survey_year) 복합키로 upsert.
CREATE TABLE IF NOT EXISTS leak_records (
  station_id       TEXT NOT NULL REFERENCES stations(station_id),
  source_dataset   TEXT NOT NULL,     -- 'OA-15610' | 'OA-15607'
  survey_year      TEXT NOT NULL,     -- 조사년도 (원본 데이터 기준, 없으면 빈 문자열)
  amount_ton_per_day REAL NOT NULL,   -- 해당 연도 일평균 유출지하수량 (톤/일)
  collected_at     TEXT NOT NULL,     -- 이 Worker가 마지막으로 이 행을 갱신한 시각 (ISO 8601, UTC, 운영 디버깅용 — 화면에는 표시하지 않음)
  PRIMARY KEY (station_id, survey_year)
);

CREATE INDEX IF NOT EXISTS idx_leak_records_station ON leak_records(station_id);

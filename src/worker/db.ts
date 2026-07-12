export interface StationCoord {
  station_id: string;
  name: string;
  line: string;
  lat: number;
  lon: number;
}

export interface LeakUpsertInput {
  station_id: string;
  source_dataset: string;
  survey_year: string;
  amount_ton_per_day: number;
  collected_at: string;
}

export interface LeakHistoryPoint {
  survey_year: string;
  amount_ton_per_day: number;
}

// 지도 마커용 역별 최신 조사년도 값 + 시계열용 전체 이력(연도 오름차순).
export interface LeakRecord {
  station_id: string;
  name: string;
  line: string;
  lat: number;
  lon: number;
  amount_ton_per_day: number;
  survey_year: string;
  history: LeakHistoryPoint[];
}

export async function upsertStations(db: D1Database, stations: StationCoord[]): Promise<void> {
  if (stations.length === 0) return;
  const stmt = db.prepare(
    `INSERT INTO stations (station_id, name, line, lat, lon) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(station_id) DO UPDATE SET
       name = excluded.name, line = excluded.line, lat = excluded.lat, lon = excluded.lon`
  );
  await db.batch(stations.map((s) => stmt.bind(s.station_id, s.name, s.line, s.lat, s.lon)));
}

export async function upsertLeakRecords(db: D1Database, records: LeakUpsertInput[]): Promise<void> {
  if (records.length === 0) return;
  const stmt = db.prepare(
    `INSERT INTO leak_records (station_id, source_dataset, survey_year, amount_ton_per_day, collected_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(station_id, survey_year) DO UPDATE SET
       source_dataset = excluded.source_dataset,
       amount_ton_per_day = excluded.amount_ton_per_day,
       collected_at = excluded.collected_at`
  );
  await db.batch(
    records.map((r) =>
      stmt.bind(r.station_id, r.source_dataset, r.survey_year, r.amount_ton_per_day, r.collected_at)
    )
  );
}

interface LeakRow {
  station_id: string;
  name: string;
  line: string;
  lat: number;
  lon: number;
  survey_year: string;
  amount_ton_per_day: number;
}

// 역별로 조사년도 오름차순 이력을 모으고, 가장 최신 연도 값을 마커 표시값으로 둔다.
export async function getLatestLeaks(db: D1Database): Promise<LeakRecord[]> {
  const { results } = await db
    .prepare(
      `SELECT s.station_id, s.name, s.line, s.lat, s.lon,
              l.survey_year, l.amount_ton_per_day
       FROM leak_records l
       JOIN stations s ON s.station_id = l.station_id
       ORDER BY s.station_id, l.survey_year ASC`
    )
    .all<LeakRow>();

  const byStation = new Map<string, LeakRecord>();
  for (const row of results ?? []) {
    let record = byStation.get(row.station_id);
    if (!record) {
      record = {
        station_id: row.station_id,
        name: row.name,
        line: row.line,
        lat: row.lat,
        lon: row.lon,
        survey_year: row.survey_year,
        amount_ton_per_day: row.amount_ton_per_day,
        history: [],
      };
      byStation.set(row.station_id, record);
    }
    record.history.push({ survey_year: row.survey_year, amount_ton_per_day: row.amount_ton_per_day });
    // 연도 오름차순으로 순회하므로 마지막에 덮어써진 값이 최신 연도 값이다.
    record.survey_year = row.survey_year;
    record.amount_ton_per_day = row.amount_ton_per_day;
  }

  return [...byStation.values()].sort((a, b) => b.amount_ton_per_day - a.amount_ton_per_day);
}

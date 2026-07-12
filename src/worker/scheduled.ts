import stationCoordinates from "../../data/station-coordinates.json";
import { fetchLeakData } from "./seoulApi";
import { upsertStations, upsertLeakRecords, type StationCoord, type LeakUpsertInput } from "./db";

export interface Env {
  DB: D1Database;
  SEOUL_API_KEY: string;
}

// API의 SBWY_STNS_NM("강남역")과 station-coordinates.json의 name("강남" 또는 "서울역")이
// 표기 방식이 달라도 매칭되도록 정규화한다: 괄호 주석 제거 + 끝의 "역" 제거.
function normalizeStationName(name: string): string {
  return name.replace(/\(.*?\)/g, "").replace(/역$/u, "").trim();
}

export async function handleScheduled(env: Env): Promise<void> {
  const stations = stationCoordinates as StationCoord[];
  await upsertStations(env.DB, stations);

  const byNormalizedName = new Map<string, StationCoord>();
  for (const station of stations) {
    byNormalizedName.set(normalizeStationName(station.name), station);
  }

  const { rows, source } = await fetchLeakData(env.SEOUL_API_KEY);
  const collectedAt = new Date().toISOString();

  // 역당 조사년도별 이력을 모두 보존한다 (시계열 표시용). (station_id, survey_year) 조합으로 중복만 제거.
  const byStationYear = new Map<string, LeakUpsertInput>();
  let skipped = 0;

  for (const row of rows) {
    const station = byNormalizedName.get(normalizeStationName(row.stationName));
    if (!station) {
      skipped += 1; // station-coordinates.json에 없는 역/구간(본선 등) -> 좌표가 없어 지도에 표시 불가
      continue;
    }

    const surveyYear = row.surveyYear ?? "";
    byStationYear.set(`${station.station_id}|${surveyYear}`, {
      station_id: station.station_id,
      source_dataset: source,
      survey_year: surveyYear,
      amount_ton_per_day: row.amountTonPerDay,
      collected_at: collectedAt,
    });
  }

  if (skipped > 0) {
    console.warn(
      `${skipped}개 행이 station-coordinates.json에 없는 역이라 건너뛰었습니다. 데이터 커버리지를 늘리려면 docs/station-coordinates.md를 참고하세요.`
    );
  }

  const records = [...byStationYear.values()];
  if (records.length === 0) {
    console.warn("수집된 데이터 중 좌표 매핑과 일치하는 항목이 없습니다.");
    return;
  }

  await upsertLeakRecords(env.DB, records);
  console.log(`[${source}] ${records.length}개 역 수집 완료 (${collectedAt})`);
}

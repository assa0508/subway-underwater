import "leaflet/dist/leaflet.css";
import "./style.css";
import { createMap, renderLeaks, type LeakPoint } from "./map";

interface LeaksResponse {
  leaks: LeakPoint[];
}

const REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5분마다 서버 캐시를 다시 조회

async function loadAndRender(map: ReturnType<typeof createMap>): Promise<void> {
  const statusEl = document.querySelector<HTMLElement>("#status");
  try {
    const res = await fetch("/api/leaks");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: LeaksResponse = await res.json();
    renderLeaks(map, data.leaks);
    if (statusEl) {
      if (data.leaks.length === 0) {
        statusEl.textContent = "아직 수집된 데이터가 없습니다. Cron 수집이 최초 실행되면 표시됩니다.";
      } else {
        const latestYear = data.leaks.reduce(
          (max, leak) => (leak.survey_year > max ? leak.survey_year : max),
          data.leaks[0].survey_year
        );
        statusEl.textContent = `역 ${data.leaks.length}곳 표시 중 · 최신 조사년도 ${latestYear}년`;
      }
    }
  } catch (err) {
    console.error(err);
    if (statusEl) statusEl.textContent = "데이터를 불러오지 못했습니다.";
  }
}

const map = createMap("map");
loadAndRender(map);
setInterval(() => loadAndRender(map), REFRESH_INTERVAL_MS);

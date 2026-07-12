import L from "leaflet";

const SEOUL_CENTER: [number, number] = [37.5665, 126.978];

export function createMap(containerId: string): L.Map {
  const map = L.map(containerId).setView(SEOUL_CENTER, 11);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(map);
  addLegend(map);
  return map;
}

// colorFor()와 같은 기준을 공유해서 범례와 마커 색상이 어긋나지 않게 한다.
const COLOR_LEVELS: { threshold: number; color: string; label: string }[] = [
  { threshold: 500, color: "#d73027", label: "500 이상" },
  { threshold: 200, color: "#fc8d59", label: "200 ~ 499" },
  { threshold: 50, color: "#fee08b", label: "50 ~ 199" },
  { threshold: 0, color: "#91cf60", label: "50 미만" },
];

function addLegend(map: L.Map): void {
  const legend = new L.Control({ position: "bottomright" });
  legend.onAdd = () => {
    const div = L.DomUtil.create("div", "legend");
    const rows = COLOR_LEVELS.map(
      (level) => `<div class="legend-row"><span class="legend-swatch" style="background:${level.color}"></span>${level.label}</div>`
    ).join("");
    div.innerHTML = `<strong>유출지하수량 (톤/일)</strong>${rows}`;
    L.DomEvent.disableClickPropagation(div);
    return div;
  };
  legend.addTo(map);
}

export interface LeakHistoryPoint {
  survey_year: string;
  amount_ton_per_day: number;
}

export interface LeakPoint {
  station_id: string;
  name: string;
  line: string;
  lat: number;
  lon: number;
  amount_ton_per_day: number;
  survey_year: string;
  history: LeakHistoryPoint[];
}

function colorFor(amount: number): string {
  for (const level of COLOR_LEVELS) {
    if (amount >= level.threshold) return level.color;
  }
  return COLOR_LEVELS[COLOR_LEVELS.length - 1].color;
}

function radiusFor(amount: number): number {
  return Math.min(30, 6 + Math.sqrt(amount));
}

const SPARKLINE_WIDTH = 220;
const SPARKLINE_HEIGHT = 46;

// 팝업에 넣을 연도별 유출량 미니 라인차트 (외부 차트 라이브러리 없이 인라인 SVG로 그린다).
function sparklineSvg(history: LeakHistoryPoint[]): string {
  if (history.length < 2) return "";

  const values = history.map((h) => h.amount_ton_per_day);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const points = history
    .map((h, i) => {
      const x = (i / (history.length - 1)) * SPARKLINE_WIDTH;
      const y = SPARKLINE_HEIGHT - ((h.amount_ton_per_day - min) / range) * SPARKLINE_HEIGHT;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    `<div class="sparkline">` +
    `<svg viewBox="0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}" width="100%" height="${SPARKLINE_HEIGHT}" preserveAspectRatio="none">` +
    `<polyline points="${points}" fill="none" stroke="#2563eb" stroke-width="2" />` +
    `</svg>` +
    `<div class="sparkline-labels"><span>${history[0].survey_year}</span><span>${history[history.length - 1].survey_year}</span></div>` +
    `</div>`
  );
}

let markerLayer: L.LayerGroup | null = null;

export function renderLeaks(map: L.Map, leaks: LeakPoint[]): void {
  if (markerLayer) markerLayer.remove();
  markerLayer = L.layerGroup();

  for (const leak of leaks) {
    const marker = L.circleMarker([leak.lat, leak.lon], {
      radius: radiusFor(leak.amount_ton_per_day),
      color: colorFor(leak.amount_ton_per_day),
      fillColor: colorFor(leak.amount_ton_per_day),
      fillOpacity: 0.6,
      weight: 1,
    });
    marker.bindPopup(
      `<strong>${leak.name} (${leak.line})</strong><br/>` +
        `유출지하수량: ${leak.amount_ton_per_day.toLocaleString("ko-KR")} 톤/일 (${leak.survey_year}년 조사)<br/>` +
        sparklineSvg(leak.history),
      { maxWidth: 280 }
    );
    marker.addTo(markerLayer);
  }

  markerLayer.addTo(map);
}

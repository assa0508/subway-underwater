# station-coordinates.json

역명/호선 기준으로 지하철역의 위도/경도를 담는 정적 매핑 파일이다 (`data/station-coordinates.json`). 서울시 유출지하수 데이터(`VTsOutflowSubwayOu`)에는 좌표가 없어, 수집 시점(`scheduled.ts`)에 이 파일과 정규화된 역명 기준으로 조인한다.

## 현재 상태

서울 열린데이터광장 **"서울시 역사마스터 정보"**(`OA-21232`, 서비스명 `subwayStationMaster`)에서 전체 784개 역(호선별로 별도 집계, 환승역은 호선 수만큼 행이 나뉨)을 가져와 채워 넣었다. 유출지하수 데이터와 **같은 `SEOUL_API_KEY`**로 호출 가능하다.

```
http://openapi.seoul.go.kr:8088/{SEOUL_API_KEY}/json/subwayStationMaster/1/1000/
```

응답 필드: `BLDN_NM`(역명), `ROUTE`(호선), `LAT`(위도), `LOT`(경도 — 오타 아님, 실제 필드명이 `LOT`).

## 갱신이 필요할 때

노선 연장/신규 역 개통 등으로 최신화가 필요하면 위 API를 다시 호출해 `station_id`(`호선-역명`), `name`, `line`, `lat`, `lon` 형식으로 변환 후 이 파일 전체를 교체하면 된다.

## 형식

```json
{
  "station_id": "호선-역명",   // leak_records와 조인할 때 쓰는 고유 키
  "name": "역명",
  "line": "호선",
  "lat": 37.0,
  "lon": 127.0
}
```

동일 역명이 여러 호선에 걸친 환승역(예: 시청역이 1호선/2호선)은 호선별로 별도 항목이 있다.

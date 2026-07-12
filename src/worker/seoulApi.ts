// 서울 열린데이터광장 Open API 클라이언트.
// URL 패턴: http://openapi.seoul.go.kr:8088/{인증키}/{xml|json}/{서비스명}/{시작인덱스}/{종료인덱스}/
//
// 서비스명(VTsOutflowSubwayOu)과 응답 필드는 실제 인증키로 호출해 확인한 값이다
// (data.seoul.go.kr/dataList/openApiView.do?infId=OA-15610&srvType=A 안의 `var svcNm = '...'` 참고).
// 참고로 OA-15607(건축물 유출지하수)은 건물명/주소만 있고 지하철역·호선 필드가 없어
// 이 서비스의 데이터 모델과 맞지 않아 폴백으로 쓰지 않는다.
const SERVICE_NAME = "VTsOutflowSubwayOu"; // 서울시 지하철 유출지하수 현황 (OA-15610)
const PAGE_SIZE = 1000;
const BASE_URL = "http://openapi.seoul.go.kr:8088";

export interface RawLeakRow {
  stationName: string;
  line: string;
  surveyYear?: string;
  amountTonPerDay: number;
}

export interface FetchLeakDataResult {
  rows: RawLeakRow[];
  source: "OA-15610";
}

interface ApiRow {
  SBWY_STNS_NM: string; // 지하철역명 (예: "강남역")
  LINE_NM: string; // 호선/구간명 (예: "9호선 2단계") — 표시용이 아니라 참고용. 실제 표시 호선은 station-coordinates.json 기준.
  EXMN_YR: string; // 조사년도
  AVG_OCRN_QY: number; // 일평균 발생량 (톤/일)
}

async function fetchPage(
  apiKey: string,
  start: number,
  end: number
): Promise<{ rows: ApiRow[]; totalCount: number }> {
  const url = `${BASE_URL}/${apiKey}/json/${SERVICE_NAME}/${start}/${end}/`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    throw new Error(`Seoul API 요청 실패: HTTP ${res.status} ${res.statusText}`);
  }

  const text = await res.text();
  let json: Record<string, any>;
  try {
    json = JSON.parse(text);
  } catch {
    // 오류 상황에서는 json 경로로 요청해도 XML(<RESULT><CODE>...) 로 응답이 오는 경우가 있다.
    const codeMatch = text.match(/<CODE>(.*?)<\/CODE>/);
    const messageMatch = text.match(/<MESSAGE>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/MESSAGE>/);
    if (codeMatch || messageMatch) {
      throw new Error(`Seoul API 오류(XML): ${codeMatch?.[1] ?? "?"} ${messageMatch?.[1]?.trim() ?? ""}`);
    }
    throw new Error(`Seoul API 응답을 파싱할 수 없습니다: ${text.slice(0, 300)}`);
  }

  const body = json[SERVICE_NAME];
  if (!body) {
    throw new Error(`예상치 못한 응답 형식입니다. 응답 키: ${Object.keys(json).join(", ")}`);
  }

  const code = body.RESULT?.CODE;
  if (code && code !== "INFO-000") {
    throw new Error(`Seoul API 오류: ${code} ${body.RESULT?.MESSAGE ?? ""}`);
  }

  return { rows: (body.row ?? []) as ApiRow[], totalCount: body.list_total_count ?? 0 };
}

// 전체 결과를 페이지 단위(최대 1000건)로 순회하며 모두 가져온다.
export async function fetchLeakData(apiKey: string): Promise<FetchLeakDataResult> {
  const rows: ApiRow[] = [];
  let start = 1;
  let totalCount = Infinity;

  while (start <= totalCount) {
    const end = start + PAGE_SIZE - 1;
    const page = await fetchPage(apiKey, start, end);
    if (page.rows.length === 0) break;
    rows.push(...page.rows);
    totalCount = page.totalCount;
    start += PAGE_SIZE;
  }

  return {
    source: "OA-15610",
    rows: rows.map((r) => ({
      stationName: r.SBWY_STNS_NM,
      line: r.LINE_NM,
      surveyYear: r.EXMN_YR,
      amountTonPerDay: Number(r.AVG_OCRN_QY),
    })),
  };
}

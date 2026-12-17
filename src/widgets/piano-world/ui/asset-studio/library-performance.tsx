import { useRef, useState } from "react";
import { Activity, FileUp } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { readProfile, type Profile } from "./library-profile";
import type { Catalog, LibraryModel } from "./library-render";

type Props = { locale: "ko" | "en"; profile?: Profile };
function avg(total: number, frames: number) {
  const n = total / frames;
  return n > 0 && n < 0.1 ? "<0.1" : n.toLocaleString("en-US", { maximumFractionDigits: 1 });
}
const share = (value: number, total: number) => total ? avg(value * 100, total) + "%" : "—";
const ms = (duration: number) => duration.toFixed(1) + " ms";

export function PerformanceImport({ catalog, locale, profile, onChange }: Props & {
  catalog: Catalog; onChange: (next?: Profile) => void;
}) {
  const ko = locale === "ko";
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const report = profile?.report;
  async function open(file: File) {
    setError(false);
    setBusy(true);
    try { onChange(await readProfile(file, catalog)); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <section className="space-y-2 rounded-card border border-border bg-muted/40 px-3 py-2 text-xs tabular-nums">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <h3 className="flex items-center gap-1.5 font-medium"><Activity size={15} />
        {ko ? "게임 렌더링 실측" : "In-game rendering"}
      </h3>
      <span className="min-w-0 flex-auto text-muted-foreground">
        {report ? <>{catalog.regions[locale][report.region] ?? report.region} · {report.quality} · {report.players}
          {ko ? "명(최대)" : " players (peak)"} · DPR {report.dpr} · {(report.elapsedMs / 1000).toFixed(1)}s · {report.frames}
          {ko ? "프레임" : " frames"}</> :
          ko ? "게임에서 F3 → 에셋 측정 (3초) → 에셋 JSON 저장 후 이 탭에서 열어 보세요." :
            "In game, press F3 → Record assets (3s) → Save asset JSON. Open the file here."}
      </span>
      <div className="flex items-center gap-1">
        <input ref={input} hidden type="file" accept=".json,application/json" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void open(file);
        }} />
        <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          <FileUp />{ko ? "F3 기록 열기" : "Open F3 recording"}
        </Button>
        {profile && <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setError(false); onChange(); }}>
          {ko ? "기록 닫기" : "Close recording"}
        </Button>}
      </div>
    </div>
    {error && <p role="alert" className="text-destructive">{ko ?
      "F3의 에셋 JSON 파일을 확인해 주세요. 끊김 기록은 열 수 없습니다." :
      "Choose a valid F3 asset JSON file. Frame spike logs are unsupported."}</p>}
    {profile && report && <>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-2">
        <span>{ko ? "장면 평균" : "Scene average"} <b>{ms(report.elapsedMs / report.frames)}</b></span>
        <span>CPU {ms(report.cpuMs / report.frames)}</span>
        <span>{ko ? "최근 GPU" : "Latest GPU"} {report.recentGpuMs === null ? "—" : ms(report.recentGpuMs)}</span>
        <span>{ko ? "삼각형/프레임" : "Triangles/frame"} {avg(report.triangles, report.frames)}</span>
        <span>{ko ? "드로우콜/프레임" : "Calls/frame"} {avg(report.calls, report.frames)}</span>
      </div>
      <p className="text-muted-foreground">
        {ko ? "경로가 일치하는 GLB" : "Matching GLBs"} {profile.models.size}/{report.assets.length} ·
        {" "}{ko ? "장면 전체 삼각형의" : "Share of triangles"} {share(profile.triangles, report.triangles)} ·
        {" "}{ko ? "드로우콜의" : "Share of calls"} {share(profile.calls, report.calls)}.
        {" "}{ko ? "모델이 바뀌면 다시 측정하세요. 시간은 장면 전체 기준입니다." :
          "Record again after model changes. Timings cover the entire scene."}
      </p>
      {!profile.models.size && <p>{ko ? "이 장면에서 라이브러리와 연결할 수 있는 GLB가 없습니다." :
        "No GLBs in this recording matched the library."}</p>}
    </>}
  </section>;
}

export function MeasuredCard({ profile, path, locale, byCalls }: Props & { path: string; byCalls: boolean }) {
  if (!profile) return null;
  const row = profile.models.get(path);
  const ko = locale === "ko";
  const { frames } = profile.report;
  const key = byCalls ? "calls" : "triangles";
  const total = profile.report[key];
  return <span className="block space-y-1 border-t border-border pt-2 text-xs tabular-nums">
    {row ? <>
      <span className="flex flex-wrap justify-between gap-x-1 font-medium">
        <span>{byCalls ? ko ? "드로우콜 비중" : "Call share" : ko ? "삼각형 비중" : "Triangle share"}</span>
        <span>{share(row[key], total)}</span>
      </span>
      <span className="block h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span className="block h-full bg-foreground" style={{ width: (total ? 100 * row[key] / total : 0) + "%" }} />
      </span>
      <span className="flex flex-wrap justify-between gap-x-1">
        <span>{ko ? "프레임당" : "Per frame"} {avg(row.triangles, frames)} △</span>
        <span>{avg(row.calls, frames)} {ko ? "콜" : "calls"}</span>
      </span>
    </> : <span className="text-muted-foreground">{ko ? "이 기록에 없음" : "Absent from recording"}</span>}
  </span>;
}

export function ModelPerformance({ model, locale, profile }: Props & { model: LibraryModel }) {
  const ko = locale === "ko";
  const row = profile?.models.get(model.path);
  return <>
    <p>{ko ? "원본 삼각형 " : "Source triangles "}{model.triangles.toLocaleString(locale)}
      {model.geometryBytes != null && <> · {ko ? "원본 지오메트리 버퍼 " : "Source geometry buffers "}
        {(model.geometryBytes / 1024).toFixed(1)} KiB</>}
    </p>
    {profile && row ? <div className="space-y-2 border-t border-border pt-2 tabular-nums">
      <h4 className="font-medium text-foreground">{ko ? "프레임당 평균" : "Average per frame"}</h4>
      <table className="w-full text-right">
        <thead><tr><th className="text-left">{ko ? "렌더링" : "Pass"}</th>
          <th>{ko ? "삼각형" : "Triangles"}</th><th>{ko ? "드로우콜" : "Draw calls"}</th></tr></thead>
        <tbody>{([
          [ko ? "화면" : "Screen", row.screen], [ko ? "그림자" : "Shadows", row.shadow],
          [ko ? "반사 등 보조 카메라" : "Mirrors & other cameras", row.secondary], [ko ? "합계" : "Total", row],
        ] as const).map(([label, pass]) => <tr key={label} className="last:border-t last:border-border last:text-foreground">
          <th scope="row" className="py-0.5 text-left font-normal">{label}</th>
          <td>{avg(pass.triangles, profile.report.frames)}</td><td>{avg(pass.calls, profile.report.frames)}</td>
        </tr>)}</tbody>
      </table>
      <p>{ko ? "화면에 그린 메시 인스턴스 최대 " : "Peak on-screen mesh instances "}{row.peakInstances}
        {row.high + row.low > 0 && <> · {ko ? "LOD 부품 평균 (상세 / 간소화)" : "Avg. LOD parts (high / low)"}
          {" "}{avg(row.high, profile.report.frames)} / {avg(row.low, profile.report.frames)}</>}
      </p>
    </div> : <p>{profile ? ko ? "이 기록에 없음" : "Absent from recording" :
      ko ? "게임 렌더링 미측정" : "In-game rendering unmeasured"}</p>}
  </>;
}

import { useEffect, useRef, useState } from "react";
import messages from "@/shared/config/messages/ko.json";
import { Button } from "@/shared/ui/button";
import { ChoiceField } from "@/shared/ui/choice-field";
import { adminApi, type ActivityPage, type VisitSummary } from "./api";

const time = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "medium",
});
const { regions } = messages.home.world;
const warpStones = { ...messages.home.world.warpStones, pipes: "파이프 숲" };
const sites = { north: messages.neonFishing.pier, front: messages.neonFishing.frontPier, stream: messages.neonFishing.streamPier };

function label(labels: Record<string, unknown>, key: string) {
  const value = labels[key];
  return typeof value === "string" ? value : key;
}

function describe({ kind, region, detail }: ActivityPage["events"][number]) {
  switch (kind) {
    case "region": return label(regions, region) + " 입장";
    case "wake": return label(warpStones, detail) + " 워프석 활성화";
    case "warp": return label(warpStones, detail) + " 워프석으로 이동";
    case "cast": return label(sites, detail) + "에서 낚시 시작";
    case "catch": return label(messages.neonFishing, detail) + " 획득";
    default: return kind;
  }
}

type Props = { recent: VisitSummary[]; onError: (error: unknown) => boolean };

export function GuestActivity({ recent, onError }: Props) {
  const [visits, setVisits] = useState(recent);
  const [olderAvailable, setOlderAvailable] = useState(recent.length === 20);
  const [selected, setSelected] = useState("");
  const [events, setEvents] = useState<ActivityPage["events"]>([]);
  const [moreEvents, setMoreEvents] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState(false);
  const [olderStatus, setOlderStatus] = useState<"idle" | "pending" | "error">("idle");
  const request = useRef<AbortController | null>(null);
  const olderRequest = useRef<AbortController | null>(null);
  useEffect(() => () => { request.current?.abort(); olderRequest.current?.abort(); }, []);

  async function load(visit: string, after?: string) {
    request.current?.abort();
    setSelected(visit);
    if (!after) { setEvents([]); setMoreEvents(false); }
    setFailure(false);
    if (!visit) { setLoading(false); return; }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const page = await adminApi.activity(visit, after ?? "0", controller.signal);
      if (controller.signal.aborted) return;
      setEvents((prior) => after ? [...prior, ...page.events] : page.events);
      setMoreEvents(page.hasMore);
    } catch (error) {
      if (!controller.signal.aborted && !onError(error)) setFailure(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  async function loadOlder() {
    const before = visits.at(-1)?.visitId;
    if (!before || olderStatus === "pending") return;
    const controller = new AbortController();
    olderRequest.current = controller;
    setOlderStatus("pending");
    try {
      const page = await adminApi.olderVisits(before, controller.signal);
      if (controller.signal.aborted) return;
      setVisits((prior) => [...prior, ...page]);
      setOlderAvailable(page.length === 20);
      setOlderStatus("idle");
    } catch (error) {
      if (!controller.signal.aborted && !onError(error)) setOlderStatus("error");
    }
  }

  return <div className="mt-4 grid justify-items-start gap-3">
    <h3>방문별 행동 기록</h3>
    {visits.length ? <ChoiceField inline label="방문 선택" value={selected}
      options={[{ value: "", label: "방문을 선택하세요" }, ...visits.map(({ visitId, enteredAt }) => ({
        value: visitId, label: time.format(new Date(enteredAt)) + " · " + visitId.slice(0, 8),
      }))]} onChange={(visit) => void load(visit)} /> : <p>기록된 방문이 없어요.</p>}
    {olderAvailable && <Button type="button" variant="outline" size="sm" disabled={olderStatus === "pending"} onClick={() => void loadOlder()}>이전 방문 불러오기</Button>}
    {olderStatus === "error" && <p role="alert">이전 방문을 불러오지 못했어요. 다시 시도해 주세요.</p>}
    {events.length > 0 && <ol className="grid gap-2" aria-label="시간순 행동 기록">
      {events.map((event) => <li key={event.id}><time className="text-muted-foreground" dateTime={event.at}>{time.format(new Date(event.at))}</time> · {describe(event)}</li>)}
    </ol>}
    {loading && <p role="status">행동 기록을 불러오는 중…</p>}
    {selected && !events.length && !loading && !failure && <p role="status">이 방문에 저장된 행동이 없어요.</p>}
    {failure && <p role="alert">행동 기록을 불러오지 못했어요.</p>}
    {(moreEvents || failure) && <Button type="button" variant="outline" size="sm" disabled={loading}
      onClick={() => void load(selected, events.at(-1)?.id)}>{failure ? "다시 시도" : "다음 행동 보기"}</Button>}
  </div>;
}

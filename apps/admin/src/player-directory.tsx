import { ArrowLeft, ArrowRight, ChevronRight, Search } from "lucide-react";
import { useRef, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { DataTable, DataTableScroll } from "@/shared/ui/data-table";
import { ChoiceField } from "@/shared/ui/choice-field";
import { Input } from "@/shared/ui/input";
import { MonoCard } from "@/shared/ui/mono-card";
import { GuestActivity } from "./guest-activity";
import type { Overview, PlayerOrder, PlayerPage } from "./api";

const number = new Intl.NumberFormat("ko-KR");
const day = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" });
const timestamp = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "short", timeStyle: "short", timeZone: "Asia/Seoul",
});

export type DirectoryQuery = { filter: string; order: PlayerOrder; cursors: (string | null)[] };
export type Directory = { query: DirectoryQuery } & (
  | { kind: "pending" }
  | { kind: "error"; message: string; field?: boolean }
  | { kind: "ready"; data: PlayerPage }
);

export const firstPage: DirectoryQuery = { filter: "", order: "RECENT", cursors: [null] };

type Metric = { title: string; value: number; note: string };

function OverviewMetrics({ metrics, unit }: { metrics: Metric[]; unit: string }) {
  return <dl className="kordi-ops-metrics">
    {metrics.map(({ title, value, note }) => (
      <div key={title} className="kordi-ops-metric">
        <dt>{title}</dt>
        <dd>{number.format(value)} <small>{unit}</small></dd>
        <dd className="kordi-ops-metric-note">{note}</dd>
      </div>
    ))}
  </dl>;
}

export function PlayerOverview({ data, onError }: { data: Overview; onError: (error: unknown) => boolean }) {
  const visits = data.guestWorldVisits;
  return <>
    <section aria-labelledby="ops-metrics-title">
      <div className="kordi-ops-metrics-header">
        <h2 id="ops-metrics-title">가입 현황</h2>
        <p className="kordi-ops-muted"><time dateTime={data.asOf}>{timestamp.format(new Date(data.asOf))}</time> KST 기준</p>
      </div>
      <OverviewMetrics unit="명" metrics={[
        { title: "전체 플레이어", value: data.totalPlayers, note: "현재 등록된 계정" },
        { title: "오늘 가입", value: data.joinedToday, note: "한국 시간 자정부터" },
        { title: "최근 7일 가입", value: data.joinedLastSevenDays, note: "오늘 포함" },
      ]} />
    </section>
    {visits ? <section aria-labelledby="ops-guest-world-title">
      <div className="kordi-ops-metrics-header">
        <h2 id="ops-guest-world-title">비회원 3D 월드 방문</h2>
        <p className="kordi-ops-muted">월드를 새로 열면 1회로 집계해요. 지역 이동과 재연결은 같은 방문이에요.</p>
      </div>
      <OverviewMetrics unit="회" metrics={[
        { title: "오늘 방문", value: visits.today, note: "한국 시간 자정부터" },
        { title: "최근 7일 방문", value: visits.lastSevenDays, note: "오늘 포함" },
        { title: "누적 방문", value: visits.total, note: "기록을 시작한 날부터" },
      ]} />
      {data.recentGuestVisits && <GuestActivity recent={data.recentGuestVisits} onError={onError} />}
    </section> : null}
  </>;
}

export function PlayerDirectory({ data, onLoad, onOpen }: {
  data: Directory;
  onLoad: (query: DirectoryQuery) => void;
  onOpen: (id: string, trigger: HTMLButtonElement) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  const { query } = data;
  const page = data.kind === "ready" ? data.data : null;
  const fieldError = data.kind === "error" && data.field;
  const pending = data.kind === "pending";
  const nextCursor = page?.hasMore ? page.players.at(-1)?.id : undefined;
  const hasPrevious = query.cursors.length > 1;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filter = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    onLoad({ ...query, filter, cursors: [null] });
  }

  return (
    <MonoCard as="section" className="kordi-ops-directory" aria-labelledby="ops-players-title">
      <div className="kordi-ops-directory-header">
        <h2 id="ops-players-title">플레이어</h2>
        <div className="kordi-ops-toolbar">
          <form role="search" aria-label="플레이어 검색" onSubmit={submit} onReset={() => {
            field.current?.focus();
            onLoad({ ...query, filter: "", cursors: [null] });
          }}>
            <label className="sr-only" htmlFor="ops-player">닉네임 또는 유저 번호</label>
            <Input ref={field} id="ops-player" name="name" type="search" maxLength={100} autoComplete="off"
              placeholder="닉네임 또는 #123" aria-invalid={fieldError || undefined}
              aria-describedby={fieldError ? "ops-search-error ops-search-hint" : "ops-search-hint"} />
            <span id="ops-search-hint" className="sr-only">닉네임 앞부분이나 #123 형식의 유저 번호를 입력하세요.</span>
            <Button type="submit" variant="outline"><Search aria-hidden="true" strokeWidth={1.5} />검색</Button>
            {query.filter && <Button type="reset" variant="ghost">검색 지우기</Button>}
          </form>
          <ChoiceField<PlayerOrder> inline label="등록 순서" value={query.order}
            options={[{ value: "RECENT", label: "최근 등록순" }, { value: "OLDEST", label: "오래된 등록순" }]}
            onChange={(order) => onLoad({ ...query, order, cursors: [null] })} />
        </div>
      </div>

      <DataTableScroll className="kordi-ops-directory-scroll" label="플레이어 표 스크롤">
        <DataTable className="kordi-ops-directory-table" aria-busy={pending}>
          <caption className="sr-only">플레이어 목록</caption>
          <thead><tr>
            <th scope="col">닉네임</th>
            <th scope="col" aria-sort={query.order === "RECENT" ? "descending" : "ascending"}>유저 번호</th>
            <th scope="col">게임 권한</th>
            <th scope="col">가입일 (KST)</th>
            <th scope="col"><span className="sr-only">작업</span></th>
          </tr></thead>
          <tbody>
            {page?.players.map((player) => (
              <tr key={player.id}>
                <th scope="row">{player.nickname}</th>
                <td className="kordi-ops-id">#{player.id}</td>
                <td><span className="kordi-ops-role">{player.role === "ADMIN" ? "관리자" : "일반"}</span></td>
                <td>{player.createdAt ? <time dateTime={player.createdAt}>{day.format(new Date(player.createdAt))}</time> : "—"}</td>
                <td><Button type="button" variant="ghost" size="sm" aria-label={`${player.nickname} 상세 보기`}
                  onClick={(event) => onOpen(player.id, event.currentTarget)}>
                  상세 보기 <ChevronRight aria-hidden="true" strokeWidth={1.5} />
                </Button></td>
              </tr>
            ))}
            {!page?.players.length && <tr><td colSpan={5} className="kordi-ops-directory-message">
              {pending && <p>플레이어를 불러오는 중이에요.</p>}
              {data.kind === "error" && <>
                <p id="ops-search-error" role="alert">{data.message}</p>
                {!data.field && <Button type="button" size="sm" variant="outline" onClick={() => onLoad(query)}>다시 시도</Button>}
              </>}
              {page && <p>{query.filter ? "일치하는 플레이어가 없어요." : "이 페이지에 표시할 플레이어가 없어요."}</p>}
            </td></tr>}
          </tbody>
        </DataTable>
      </DataTableScroll>

      <div className="kordi-ops-table-footer">
        <p className="kordi-ops-muted" role="status">
          {pending ? "목록 불러오는 중" : page ? `${number.format(page.players.length)}명 표시${query.filter ? " · 검색 결과" : ""}` : "목록 로드 실패"}
        </p>
        <nav className="kordi-ops-pagination" aria-label="플레이어 목록 페이지 이동">
          <Button type="button" variant="outline" size="sm" aria-disabled={pending || !hasPrevious}
            onClick={() => { if (!pending && hasPrevious) onLoad({ ...query, cursors: query.cursors.slice(0, -1) }); }}>
            <ArrowLeft aria-hidden="true" strokeWidth={1.5} /> 이전
          </Button>
          <span className="kordi-ops-page-number" aria-current="page">{query.cursors.length}페이지</span>
          <Button type="button" variant="outline" size="sm" aria-disabled={pending || !nextCursor}
            onClick={() => { if (!pending && nextCursor) onLoad({ ...query, cursors: [...query.cursors, nextCursor] }); }}>
            다음 <ArrowRight aria-hidden="true" strokeWidth={1.5} />
          </Button>
        </nav>
      </div>
    </MonoCard>
  );
}

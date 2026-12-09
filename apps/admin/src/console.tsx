"use client";

import { ArrowLeft, ChevronRight, Search, ShieldCheck, Users } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { Input } from "@/shared/ui/input";
import { adminApi, AdminRequestError, type Operator, type PlayerDetail, type SearchResult } from "./api";
import { PlayerDetails } from "./player-detail";
import "./admin.css";

type Access = { kind: "loading" | "signed-out" | "forbidden" | "offline" } | { kind: "ready"; operator: Operator };
type Query<T> = { kind: "idle" | "pending" } | { kind: "error"; message: string; field?: boolean } | { kind: "ready"; data: T };

function status(error: unknown) {
  return error instanceof AdminRequestError ? error.status : 0;
}

function blocked(error: unknown): "signed-out" | "forbidden" | null {
  const code = status(error);
  return code === 401 ? "signed-out" : code === 403 ? "forbidden" : null;
}

export function AdminConsole({ gameHref, loginError }: {
  gameHref: string; loginError?: "invalid" | "limited" | "unavailable";
}) {
  const [access, setAccess] = useState<Access>({ kind: "loading" });
  const [search, setSearch] = useState<Query<SearchResult>>({ kind: "idle" });
  const [detail, setDetail] = useState<Query<PlayerDetail>>({ kind: "idle" });
  const [activeId, setActiveId] = useState<string>();
  const searchRequest = useRef<AbortController | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  const playerTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const request = new AbortController();
    void adminApi.session(request.signal).then(
      (operator) => { if (!request.signal.aborted) setAccess({ kind: "ready", operator }); },
      (error: unknown) => {
        if (request.signal.aborted) return;
        setAccess({ kind: blocked(error) ?? "offline" });
      },
    );
    return () => {
      request.abort();
      searchRequest.current?.abort();
      detailRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (detail.kind === "ready") playerTitle.current?.focus();
  }, [detail]);

  function handleRejection(error: unknown) {
    const state = blocked(error);
    if (!state) return false;
    searchRequest.current?.abort();
    detailRequest.current?.abort();
    setSearch({ kind: "idle" });
    setDetail({ kind: "idle" });
    setActiveId(undefined);
    setAccess({ kind: state });
    return true;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    searchRequest.current?.abort();
    detailRequest.current?.abort();
    setDetail({ kind: "idle" });
    setActiveId(undefined);
    if (!name || (name.startsWith("#") && !/^#[1-9]\d{0,18}$/.test(name))) {
      setSearch({ kind: "error", field: true, message: "닉네임이나 #123 형식의 유저 번호를 입력해 주세요." });
      return;
    }
    const request = new AbortController();
    searchRequest.current = request;
    setSearch({ kind: "pending" });
    try {
      const data = await adminApi.search(name, request.signal);
      if (!request.signal.aborted) setSearch({ kind: "ready", data });
    } catch (error) {
      if (request.signal.aborted || handleRejection(error)) return;
      const message = status(error) === 400 ? "검색어 형식을 다시 확인해 주세요." : "검색하지 못했어요. 잠시 후 다시 시도해 주세요.";
      setSearch({ kind: "error", field: status(error) === 400, message });
    }
  }

  async function openPlayer(id: string) {
    detailRequest.current?.abort();
    const request = new AbortController();
    detailRequest.current = request;
    setActiveId(id);
    setDetail({ kind: "pending" });
    try {
      const data = await adminApi.player(id, request.signal);
      if (!request.signal.aborted) setDetail({ kind: "ready", data });
    } catch (error) {
      if (request.signal.aborted || handleRejection(error)) return;
      const message = status(error) === 404 ? "이 유저가 더 이상 존재하지 않아요." : "유저 정보를 불러오지 못했어요.";
      setDetail({ kind: "error", message });
    }
  }

  const invalidQuery = search.kind === "error" && search.field;
  const loginMessage = loginError === "invalid" ? "이메일 또는 비밀번호가 올바르지 않아요."
    : loginError === "limited" ? "로그인 시도가 너무 많아요. 잠시 후 다시 시도해 주세요."
    : loginError === "unavailable" ? "로그인 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." : null;

  return (
    <div className="kordi-ops" lang="ko">
      <header className="kordi-ops-bar">
        <div className="kordi-ops-bar-inner">
          <div className="kordi-ops-brand"><ShieldCheck aria-hidden="true" size={19} /> <span>Kordi <strong>운영</strong></span></div>
          <a className={buttonVariants({ variant: "ghost", size: "sm" })} href={gameHref}>
            <ArrowLeft aria-hidden="true" /> 게임으로 돌아가기
          </a>
        </div>
      </header>
      <main className="kordi-ops-main">
        <div className="kordi-ops-heading">
          <div>
            <p className="kordi-ops-kicker">운영 콘솔</p>
            <h1>플레이어 조회</h1>
            <p className="kordi-ops-muted">닉네임으로 플레이어를 찾고, 서버에 저장된 재화와 인벤토리를 확인해요.</p>
          </div>
          {access.kind === "ready" && <div className="kordi-ops-operator">
            <span className="kordi-ops-tag">조회 전용</span><span>{access.operator.nickname}</span>
            <form action="/api/auth/logout" method="post"><Button type="submit" size="sm" variant="outline">로그아웃</Button></form>
          </div>}
        </div>

        {access.kind !== "ready" ? (
          <section className="kordi-ops-block kordi-ops-access" aria-live="polite">
            {access.kind === "loading" ? <p role="status">관리자 권한을 확인하는 중이에요.</p> : (
              <>
                <h2>{access.kind === "offline" ? "권한을 확인하지 못했어요" : "관리자 로그인"}</h2>
                {access.kind === "offline" ? (
                  <>
                    <p className="kordi-ops-muted">서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.</p>
                    <Button type="button" variant="outline" onClick={() => window.location.reload()}>다시 시도</Button>
                  </>
                ) : (
                  <form action="/api/auth/login" method="post" className="kordi-ops-login">
                    <p className="kordi-ops-muted">관리자 전용 계정으로 로그인하세요.</p>
                    <label htmlFor="admin-email">이메일</label>
                    <Input id="admin-email" name="email" type="email" autoComplete="username" required maxLength={254}
                      aria-describedby={loginMessage ? "admin-login-error" : undefined} />
                    <label htmlFor="admin-password">비밀번호</label>
                    <Input id="admin-password" name="password" type="password" autoComplete="current-password" required maxLength={256}
                      aria-describedby={loginMessage ? "admin-login-error" : undefined} />
                    {loginMessage && <p id="admin-login-error" role="alert">{loginMessage}</p>}
                    <Button type="submit">로그인</Button>
                  </form>
                )}
              </>
            )}
          </section>
        ) : (
          <div className="kordi-ops-grid">
            <section className="kordi-ops-block kordi-ops-search" aria-labelledby="search-title">
              <h2 id="search-title">유저 검색</h2>
              <form role="search" aria-labelledby="search-title" onSubmit={submit}>
                <label htmlFor="ops-player">닉네임 또는 유저 번호</label>
                <div className="kordi-ops-form-row">
                  <Input id="ops-player" name="name" type="search" required maxLength={100} autoComplete="off"
                    placeholder="닉네임 또는 #123" aria-invalid={invalidQuery || undefined}
                    aria-describedby={invalidQuery ? "ops-search-hint ops-search-error" : "ops-search-hint"} />
                  <Button type="submit"><Search aria-hidden="true" /> 검색</Button>
                </div>
                <p id="ops-search-hint" className="kordi-ops-muted">닉네임 앞부분이나 <code>#123</code> 형식의 유저 번호로 찾아요.</p>
              </form>

              <div className="kordi-ops-results" aria-busy={search.kind === "pending"}>
                <h3>검색 결과</h3>
                <div aria-live="polite">
                  {search.kind === "idle" && <p className="kordi-ops-muted">검색한 유저가 여기에 표시돼요.</p>}
                  {search.kind === "pending" && <p role="status">검색 중이에요.</p>}
                  {search.kind === "error" && <p id="ops-search-error" role="alert">{search.message}</p>}
                  {search.kind === "ready" && <p className="kordi-ops-muted" role="status">
                    {search.data.hasMore ? "처음 20명만 표시해요. 검색어를 더 구체적으로 입력해 주세요." : search.data.players.length ? `${search.data.players.length}명을 찾았어요.` : "일치하는 유저가 없어요."}
                  </p>}
                </div>
                {search.kind === "ready" && search.data.players.length > 0 && (
                  <ul className="kordi-ops-player-list">
                    {search.data.players.map((player) => (
                      <li key={player.id}><Button type="button" variant="ghost" aria-pressed={activeId === player.id}
                        className="kordi-ops-player-button" onClick={() => void openPlayer(player.id)}>
                        <span>{player.nickname}</span>
                        <small className="kordi-ops-id">#{player.id}</small>
                        <ChevronRight aria-hidden="true" />
                      </Button></li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <div className="kordi-ops-pane" aria-busy={detail.kind === "pending"}>
              {detail.kind === "ready" ? <PlayerDetails data={detail.data} titleRef={playerTitle} /> : (
                <section className="kordi-ops-block kordi-ops-placeholder" aria-live="polite">
                  <Users aria-hidden="true" size={25} />
                  <h2>{detail.kind === "pending" ? "유저 정보 불러오는 중" : detail.kind === "error" ? "조회 실패" : "플레이어를 선택해 주세요"}</h2>
                  <p className="kordi-ops-muted" role={detail.kind === "error" ? "alert" : undefined}>
                    {detail.kind === "pending" ? "서버에 저장된 정보를 확인하고 있어요." : detail.kind === "error" ? detail.message : "검색 결과에서 유저를 선택하면 자세한 정보가 여기에 표시돼요."}
                  </p>
                  {detail.kind === "error" && activeId && <Button type="button" variant="outline" onClick={() => void openPlayer(activeId)}>다시 시도</Button>}
                </section>
              )}
              <span className="sr-only" role="status">
                {detail.kind === "ready" ? `${detail.data.player.nickname}님의 정보를 불러왔어요.` : ""}
              </span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

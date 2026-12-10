"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { Input } from "@/shared/ui/input";
import { AdminNavigation } from "./admin-navigation";
import { AdminHeader } from "./admin-header";
import { adminApi, AdminRequestError, type Dashboard, type PlayerDetail } from "./api";
import { PlayerDirectory, PlayerOverview, firstPage, type Directory, type DirectoryQuery } from "./player-directory";
import { PlayerDetails } from "./player-detail";
import "./admin.css";

type Access = { kind: "loading" | "signed-out" | "forbidden" | "offline" }
  | { kind: "ready"; dashboard: Pick<Dashboard, "operator" | "overview"> };
type Detail = { kind: "idle" | "pending" } | { kind: "error"; message: string } | { kind: "ready"; data: PlayerDetail };
type LoginError = "invalid" | "limited" | "unavailable";

function status(error: unknown) {
  return error instanceof AdminRequestError ? error.status : 0;
}

function blocked(error: unknown): "signed-out" | "forbidden" | null {
  const code = status(error);
  return code === 401 ? "signed-out" : code === 403 ? "forbidden" : null;
}

function AdminAccess({ state, loginError, nextStudio }: {
  state: Exclude<Access["kind"], "ready">; loginError?: LoginError; nextStudio: boolean;
}) {
  const loginMessage = loginError === "invalid" ? "이메일 또는 비밀번호가 올바르지 않아요."
    : loginError === "limited" ? "로그인 시도가 너무 많아요. 잠시 후 다시 시도해 주세요."
    : loginError === "unavailable" ? "로그인 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." : null;

  return (
    <section className="kordi-ops-block kordi-ops-access" aria-live="polite">
      {state === "loading" ? <p role="status">운영 콘솔을 불러오는 중이에요.</p> : (
        <>
          <h2>{state === "offline" ? "대시보드를 불러오지 못했어요" : "관리자 로그인"}</h2>
          {state === "offline" ? (
            <>
              <p className="kordi-ops-muted">서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.</p>
              <Button type="button" variant="outline" onClick={() => window.location.reload()}>다시 시도</Button>
            </>
          ) : (
            <form action="/api/auth/login" method="post" className="kordi-ops-login">
              {nextStudio && <input type="hidden" name="next" value="studio" />}
              <p className="kordi-ops-muted">관리자 전용 계정으로 로그인하세요.</p>
              <label htmlFor="admin-email">이메일</label>
              <Input id="admin-email" name="email" type="email" autoComplete="username" required maxLength={254}
                aria-describedby={loginMessage ? "admin-login-error" : undefined} />
              <label htmlFor="admin-password">비밀번호</label>
              <Input id="admin-password" name="password" type="password" autoComplete="current-password" required maxLength={256}
                aria-describedby={loginMessage ? "admin-login-error" : undefined} />
              {loginMessage && <p id="admin-login-error" role="alert">{loginMessage}</p>}
              <Button type="submit">로그인</Button>
              {state === "forbidden" && <Link href="/studio" prefetch={false} className={buttonVariants({ variant: "outline" })}>3D 검사소로 이동</Link>}
            </form>
          )}
        </>
      )}
    </section>
  );
}

export function AdminConsole({ gameHref, loginError, nextStudio }: { gameHref: string; loginError?: LoginError; nextStudio: boolean }) {
  const [access, setAccess] = useState<Access>({ kind: "loading" });
  const [directory, setDirectory] = useState<Directory>({ kind: "pending", query: firstPage });
  const [detail, setDetail] = useState<Detail>({ kind: "idle" });
  const [activeId, setActiveId] = useState<string>();
  const listRequest = useRef<AbortController | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  const playerTitle = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const request = new AbortController();
    void adminApi.dashboard(request.signal).then(
      ({ operator, overview, players }) => {
        if (request.signal.aborted) return;
        setDirectory({ kind: "ready", query: firstPage, data: players });
        setAccess({ kind: "ready", dashboard: { operator, overview } });
      },
      (error: unknown) => {
        if (!request.signal.aborted) setAccess({ kind: blocked(error) ?? "offline" });
      },
    );
    return () => {
      request.abort();
      listRequest.current?.abort();
      detailRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (activeId) {
      playerTitle.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current.focus();
      returnFocus.current = null;
    }
  }, [activeId, detail.kind]);

  function handleRejection(error: unknown) {
    const state = blocked(error);
    if (!state) return false;
    listRequest.current?.abort();
    detailRequest.current?.abort();
    returnFocus.current = null;
    setDirectory({ kind: "pending", query: firstPage });
    setDetail({ kind: "idle" });
    setActiveId(undefined);
    setAccess({ kind: state });
    return true;
  }

  async function loadPlayers(query: DirectoryQuery) {
    listRequest.current?.abort();
    if (query.filter.startsWith("#") && !/^#[1-9]\d{0,18}$/.test(query.filter)) {
      setDirectory({ kind: "error", query, field: true, message: "#123 형식의 유저 번호를 입력해 주세요." });
      return;
    }
    const request = new AbortController();
    listRequest.current = request;
    setDirectory({ kind: "pending", query });
    try {
      const data = await adminApi.players(query.filter, query.order, query.cursors.at(-1) ?? null, request.signal);
      if (!request.signal.aborted) setDirectory({ kind: "ready", query, data });
    } catch (error) {
      if (request.signal.aborted || handleRejection(error)) return;
      const field = !!query.filter && status(error) === 400;
      const message = field ? "검색어 형식을 다시 확인해 주세요." : "플레이어 목록을 불러오지 못했어요.";
      setDirectory({ kind: "error", query, field, message });
    }
  }

  async function openPlayer(id: string, trigger?: HTMLButtonElement) {
    if (trigger) returnFocus.current = trigger;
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
      const message = status(error) === 404 ? "이 플레이어가 더 이상 존재하지 않아요." : "플레이어 상세를 불러오지 못했어요.";
      setDetail({ kind: "error", message });
    }
  }

  function closePlayer() {
    detailRequest.current?.abort();
    setDetail({ kind: "idle" });
    setActiveId(undefined);
  }

  return (
    <div className="kordi-ops" lang="ko">
      <AdminHeader>
        <a className={buttonVariants({ variant: "ghost", size: "sm" })} href={gameHref}>
          <ArrowLeft aria-hidden="true" strokeWidth={1.5} /> 게임으로 돌아가기
        </a>
      </AdminHeader>
      <div className={access.kind === "ready" ? "kordi-ops-workspace" : undefined}>
        {access.kind === "ready" && <AdminNavigation current="/" />}
        <main className="kordi-ops-main">
          <div className="kordi-ops-heading">
            <div>
              <h1>{nextStudio && access.kind !== "ready" ? "3D 검사소" : "플레이어 대시보드"}</h1>
              {(!nextStudio || access.kind === "ready") && <p className="kordi-ops-muted">가입 현황과 비회원 월드 활동, 플레이어별 재화와 인벤토리를 조회해요.</p>}
            </div>
            {access.kind === "ready" && <div className="kordi-ops-operator">
              <span>{access.dashboard.operator.nickname}</span>
              <span className="kordi-ops-tag">조회 전용</span>
              <form action="/api/auth/logout" method="post"><Button type="submit" size="sm" variant="outline">로그아웃</Button></form>
            </div>}
          </div>

          {access.kind !== "ready" ? <AdminAccess state={access.kind} loginError={loginError} nextStudio={nextStudio} /> : (
            <>
              <div className="kordi-ops-dashboard" hidden={Boolean(activeId)}>
                <PlayerOverview data={access.dashboard.overview} onError={handleRejection} />
                <PlayerDirectory data={directory} onLoad={(query) => void loadPlayers(query)} onOpen={(id, trigger) => void openPlayer(id, trigger)} />
              </div>
              {activeId && <section className="kordi-ops-detail-view" aria-label="플레이어 상세">
                <Button type="button" variant="ghost" className="kordi-ops-back" onClick={closePlayer}>
                  <ArrowLeft aria-hidden="true" strokeWidth={1.5} /> 플레이어 목록으로
                </Button>
                {detail.kind === "ready" ? <PlayerDetails data={detail.data} titleRef={playerTitle} /> : (
                  <section className="kordi-ops-block kordi-ops-placeholder">
                    <h2 ref={playerTitle} tabIndex={-1}>{detail.kind === "error" ? "조회 실패" : "플레이어 상세를 불러오는 중"}</h2>
                    {detail.kind === "error" ? <>
                      <p className="kordi-ops-muted" role="alert">{detail.message}</p>
                      <Button type="button" variant="outline" onClick={() => void openPlayer(activeId)}>다시 시도</Button>
                    </> : <p className="kordi-ops-muted" role="status">서버에 저장된 게임 데이터를 확인하고 있어요.</p>}
                  </section>
                )}
              </section>}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

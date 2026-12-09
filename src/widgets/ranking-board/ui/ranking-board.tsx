"use client";

import { useCallback, useState } from "react";
import { useQueryErrorResetBoundary, useSuspenseQuery } from "@tanstack/react-query";
import { ErrorBoundary, Suspense } from "@suspensive/react";
import { useLocale, useTranslations } from "next-intl";
import { Trophy } from "lucide-react";
import { rankingQueries, type RankingDifficulty, type RankingScope } from "@/entities/ranking";
import { adventureQueries } from "@/entities/chord-adventure";
import { GoogleLoginButton } from "@/features/auth";
import { getPathname } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { Avatar, AvatarImage, AvatarFallback } from "@/shared/ui/avatar";
import { MonoPill } from "@/shared/ui/mono-button";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { LoadingState } from "@/shared/ui/empty-state";
import { cn } from "@/shared/lib/utils";

const DIFFICULTIES: RankingDifficulty[] = ["EASY", "MEDIUM", "HARD"];
/** The quiz's three difficulties, plus Chord Adventure's endless run */
type Board = RankingDifficulty | "ADVENTURE";

export function RankingBoard({ isSignedIn = false, friendsDifficulty }: { isSignedIn?: boolean; friendsDifficulty?: string }) {
  const t = useTranslations("ranking");
  const returningTo = DIFFICULTIES.find((difficulty) => difficulty === friendsDifficulty);
  const [board, setBoard] = useState<Board>(returningTo ?? "EASY");
  const [selectedScope, setScope] = useState<RankingScope>(returningTo && isSignedIn ? "FRIENDS" : "ALL");
  const scope = isSignedIn ? selectedScope : "ALL";
  const { reset: resetQueryErrors } = useQueryErrorResetBoundary();

  return (
    <div className="w-full">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {DIFFICULTIES.map((d) => (
            <MonoPill key={d} active={board === d} onClick={() => setBoard(d)}>
              {t(d.toLowerCase())}
            </MonoPill>
          ))}
          <MonoPill active={board === "ADVENTURE"} onClick={() => setBoard("ADVENTURE")}>
            {t("adventure")}
          </MonoPill>
        </div>
        {/* the adventure board has no friends view */}
        {board === "ADVENTURE" ? null : (
          <div role="group" aria-label={t("scope")} className="flex gap-2">
            <MonoPill active={scope === "ALL"} onClick={() => setScope("ALL")}>{t("scopeAll")}</MonoPill>
            {isSignedIn ? (
              <MonoPill active={scope === "FRIENDS"} onClick={() => setScope("FRIENDS")}>{t("scopeFriends")}</MonoPill>
            ) : <FriendsSignIn difficulty={board} />}
          </div>
        )}
      </div>

      {/* a failed board must not stick to the other tabs, and must not read as "no records" */}
      <ErrorBoundary
        resetKeys={[board, scope]}
        onReset={resetQueryErrors}
        fallback={({ reset }) => (
          <div className="flex flex-col items-center gap-3 py-12 text-center text-sm">
            <span className="opacity-60">{t("error")}</span>
            <MonoPill onClick={reset}>{t("retry")}</MonoPill>
          </div>
        )}
      >
        {/* The friends board uses a browser-relative BFF URL, including after OAuth returns. */}
        <Suspense clientOnly fallback={<LoadingState label={t("loading")} />}>
          {board === "ADVENTURE" ? <AdventureList /> : <RankingList difficulty={board} scope={scope} />}
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

function FriendsSignIn({ difficulty }: { difficulty: RankingDifficulty }) {
  const t = useTranslations("ranking");
  const login = useTranslations("login");
  const locale = useLocale();
  const next = `${getPathname({ locale, href: ROUTES.RANKING })}?friends=${difficulty}`;
  const [contentPane, setContentPane] = useState<HTMLElement | null>(null);
  const attachTrigger = useCallback((trigger: HTMLButtonElement | null) => {
    if (trigger) setContentPane(trigger.closest<HTMLElement>('[data-slot="sidebar-inset"]'));
  }, []);

  return (
    <Dialog modal={contentPane ? "trap-focus" : true}>
      <DialogTrigger ref={attachTrigger} render={<MonoPill />}>{t("scopeFriends")}</DialogTrigger>
      <DialogContent
        showCloseButton={false}
        portalContainer={contentPane ?? undefined}
        backdropClassName={cn("bg-black/25 supports-backdrop-filter:backdrop-blur-none", contentPane && "absolute")}
        className={cn(
          "gap-5 transition-[opacity,scale] duration-150 ease-out data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0 motion-reduce:transition-none",
          contentPane && "absolute",
        )}
      >
        <div className="space-y-2">
          <DialogTitle>{t("friendsSignInTitle")}</DialogTitle>
          <DialogDescription>{t("friendsSignInDescription")}</DialogDescription>
        </div>
        <div className="grid gap-2">
          <GoogleLoginButton label={login("googleLogin")} next={next} />
          <DialogClose render={<Button variant="ghost" />}>{t("friendsSignInLater")}</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RankingList({
  difficulty,
  scope,
}: {
  difficulty: RankingDifficulty;
  scope: RankingScope;
}) {
  const t = useTranslations("ranking");
  const { data: rankings } = useSuspenseQuery(rankingQueries.list(difficulty, scope));

  if (rankings.length === 0) {
    return (
      <p className="py-12 text-center text-sm opacity-60">
        {t(scope === "FRIENDS" ? "emptyFriends" : "empty")}
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      {rankings.map((entry, i) => {
        const accuracy =
          entry.totalCount > 0
            ? Math.round((entry.correctCount / entry.totalCount) * 100)
            : 0;
        const isTopThree = i < 3;

        return (
          <div
            key={`${entry.nickname}-${i}`}
            className="flex items-center gap-4 border-b border-border px-4 py-3 last:border-b-0"
          >
            <div className="flex w-8 shrink-0 items-center justify-center">
              {isTopThree ? (
                <Trophy className="size-5 text-foreground" />
              ) : (
                <span className="font-heading text-sm font-semibold tabular-nums text-foreground">
                  {i + 1}
                </span>
              )}
            </div>

            <Avatar size="sm" className="ring-1 ring-ring">
              <AvatarImage
                src={entry.profileImageUrl ?? undefined}
                alt={entry.nickname}
              />
              <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                {entry.nickname.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>

            <span
              className={cn(
                // a long name gives way (…) so the score always stays on the row
                "min-w-0 flex-1 truncate text-sm",
                isTopThree ? "font-semibold text-foreground" : "text-foreground opacity-80",
              )}
            >
              {entry.nickname}
            </span>

            <span className="text-xs tabular-nums opacity-60">{accuracy}%</span>

            <span
              className={cn(
                "w-16 text-right font-heading text-sm tabular-nums",
                i === 0 ? "font-semibold" : "font-semibold",
              )}
            >
              {entry.totalScore}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Chord Adventure: the best score in one run. */
function AdventureList() {
  const t = useTranslations("ranking");
  const { data: rankings } = useSuspenseQuery(adventureQueries.rankings());

  if (rankings.length === 0) {
    return <p className="py-12 text-center text-t4 text-fg-neutral-muted">{t("empty")}</p>;
  }

  return (
    <div className="overflow-hidden rounded-card border border-stroke-neutral-subtle bg-bg-layer-default">
      {rankings.map((entry) => (
        <div key={`${entry.rank}-${entry.nickname}`} className="flex items-center gap-4 border-b border-stroke-neutral-subtle px-4 py-3 last:border-b-0">
          <div className="flex w-8 shrink-0 items-center justify-center">
            {entry.rank <= 3 ? (
              <Trophy className="size-5 text-fg-neutral" />
            ) : (
              <span className="text-t4 font-semibold tabular-nums text-fg-neutral">{entry.rank}</span>
            )}
          </div>
          <Avatar size="sm">
            <AvatarImage src={entry.profileImageUrl ?? undefined} alt={entry.nickname} />
            <AvatarFallback className="text-t1 font-semibold">{entry.nickname.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className={cn("min-w-0 flex-1 truncate text-t4 text-fg-neutral", entry.rank <= 3 && "font-semibold")}>{entry.nickname}</span>
          <span className="flex flex-col items-end">
            <span className="text-t4 font-semibold tabular-nums text-fg-neutral">{t("points", { score: entry.score })}</span>
            <span className="text-t1 tabular-nums text-fg-neutral-subtle">{t("monsters", { count: entry.defeated })}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

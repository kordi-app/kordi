"use client";

import { useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { HTTPError } from "ky";
import { useTranslations } from "next-intl";
import { Search, X } from "lucide-react";
import { friendshipQueries, type Friendship } from "@/entities/friendship";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { useSearchUser } from "../lib/use-search-user";
import { useSendRequest } from "../lib/use-send-request";
import { SearchResultCard, type SearchResultStatus } from "./search-result-card";

interface AddFriendSearchProps {
  currentUserId: number;
  friends: readonly Friendship[];
  sent: readonly Friendship[];
  received: readonly Friendship[];
}

export function AddFriendSearch({ currentUserId, friends, sent, received }: AddFriendSearchProps) {
  const t = useTranslations("friends");
  const hintId = useId();
  const input = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const [nickname, setNickname] = useState("");
  const canSearch = nickname.trim().length >= 2;
  const { data, error, isFetching, settled, refetch } = useSearchUser(nickname);
  const { mutate, isPending } = useSendRequest();

  const userId = data?.id;
  const isSelf = userId === currentUserId;
  let status: SearchResultStatus | undefined;
  if (userId !== undefined && !isSelf) {
    if (friends.some(({ senderId, receiverId }) => senderId === userId || receiverId === userId)) {
      status = "friends";
    } else if (sent.some(({ receiverId }) => receiverId === userId)) {
      status = "sent";
    } else if (received.some(({ senderId }) => senderId === userId)) {
      status = "received";
    }
  }

  function handleSend() {
    if (userId === undefined || !settled || isSelf || status || isPending) return;
    mutate(userId, {
      onSuccess: (request) => {
        queryClient.setQueryData(friendshipQueries.sent().queryKey, (previous = []) =>
          previous.some(({ id }) => id === request.id) ? previous : [...previous, request],
        );
      },
    });
  }

  return (
    <section aria-label={t("add")} className="rounded-card border border-stroke-neutral-subtle bg-bg-layer-default p-component">
      <h2 className="mb-3 text-t5 font-semibold text-foreground">{t("add")}</h2>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-neutral-subtle" />
        <Input
          ref={input}
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          aria-describedby={hintId}
          className="h-10 pr-10 pl-9"
        />
        {nickname ? (
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-1/2 right-1 -translate-y-1/2"
            aria-label={t("clearSearch")}
            onClick={() => {
              setNickname("");
              input.current?.focus();
            }}
          >
            <X />
          </Button>
        ) : null}
      </div>
      <p id={hintId} className="mt-2 text-t3 text-muted-foreground">{t("searchHint")}</p>

      {canSearch ? (
        <div className="mt-3 border-t border-stroke-neutral-subtle" aria-live="polite">
          {isFetching || !settled ? (
            <p className="pt-3 text-t3 text-muted-foreground">{t("searching")}</p>
          ) : error instanceof HTTPError && error.response.status === 404 ? (
            <p className="pt-3 text-t3 text-muted-foreground">{t("noResult")}</p>
          ) : error ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <p className="text-t3 text-fg-critical">{t("searchFailed")}</p>
              <Button size="sm" variant="outline" onClick={() => void refetch()}>{t("retrySearch")}</Button>
            </div>
          ) : isSelf ? (
            <p className="pt-3 text-t3 text-fg-critical">{t("error.cannotAddSelf")}</p>
          ) : data ? (
            <SearchResultCard user={data} status={status} onSend={handleSend} disabled={isPending} />
          ) : (
            <p className="pt-3 text-t3 text-muted-foreground">{t("noResult")}</p>
          )}
        </div>
      ) : null}
    </section>
  );
}

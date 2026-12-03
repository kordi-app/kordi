"use client";

import { useTranslations } from "next-intl";
import type { PublicUser } from "@/entities/user";
import { Button } from "@/shared/ui/button";
import { FriendAvatar } from "./friend-avatar";
import { FriendRow } from "./friend-row";

export type SearchResultStatus = "friends" | "sent" | "received";

interface SearchResultCardProps {
  user: PublicUser;
  onSend: () => void;
  disabled?: boolean;
  status?: SearchResultStatus;
}

export function SearchResultCard({ user, onSend, disabled, status }: SearchResultCardProps) {
  const t = useTranslations("friends");
  return (
    <FriendRow
      name={user.nickname}
      avatar={<FriendAvatar name={user.nickname} />}
      actions={status ? (
        <span className="rounded-full bg-muted px-3 py-1 text-t3 text-muted-foreground">
          {t(`relationship.${status}`)}
        </span>
      ) : (
        <Button size="sm" onClick={onSend} disabled={disabled}>
          {t("sendRequest")}
        </Button>
      )}
    />
  );
}

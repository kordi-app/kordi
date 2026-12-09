"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { GoogleLoginButton } from "./google-login-button";

export function GuestRecordAction({ next, remember }: { next: string; remember: () => boolean }) {
  const t = useTranslations("guestRecord");
  const login = useTranslations("login");
  const [storageFailed, setStorageFailed] = useState(false);

  return (
    <Dialog onOpenChange={() => setStorageFailed(false)}>
      <DialogTrigger render={<Button variant="secondary" />}>{t("save")}</DialogTrigger>
      <DialogContent showCloseButton={false} className="gap-5 transition-[opacity,scale] duration-150 ease-out data-starting-style:scale-[0.98] data-starting-style:opacity-0 data-ending-style:scale-[0.98] data-ending-style:opacity-0 motion-reduce:transition-none">
        <div className="space-y-2">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </div>
        <div className="grid gap-2">
          <GoogleLoginButton label={login("googleLogin")} next={next} beforeLogin={() => {
            const ready = remember();
            setStorageFailed(!ready);
            return ready;
          }} />
          {storageFailed ? <p role="alert" className="text-sm text-destructive">{t("storageError")}</p> : null}
          <DialogClose render={<Button variant="ghost" />}>{t("later")}</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function GuestRecordError({ failure, retry }: { failure: "retry" | "expired" | "grade"; retry: () => void }) {
  const t = useTranslations("guestRecord");
  return <div className="flex flex-wrap items-center gap-2 text-sm">
    <p role="alert" className="text-destructive">{t(failure === "expired" ? "expired" : failure === "grade" ? "gradeError" : "saveError")}</p>
    {failure !== "expired" ? <Button size="sm" variant="outline" onClick={retry}>{t(failure === "grade" ? "retryGrade" : "retry")}</Button> : null}
  </div>;
}

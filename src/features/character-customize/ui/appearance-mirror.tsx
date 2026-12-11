"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BODY_COLORS, BODY_IDS, EMPTY_TAILOR_LOOK, FACE_IDS, KordiFaceSample, type Appearance, type TailorLook } from "@/entities/character";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import { useMemberAppearance } from "../lib/use-member-appearance";
import { CharacterPortrait } from "./character-preview";
import styles from "./appearance-mirror.module.css";

interface Props {
  tailoring?: TailorLook;
  onClose: () => void;
}
interface EditorProps extends Props {
  appearance: Appearance;
  save: (next: Appearance) => void | Promise<unknown>;
}

function MirrorEditor({ appearance, tailoring, save, onClose }: EditorProps) {
  const t = useTranslations("character");
  const [body, setBody] = useState(appearance.body);
  const [face, setFace] = useState(appearance.face);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const next = { ...appearance, body, face };
  async function apply() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try { await save(next); onClose(); }
    catch { setFailed(true); setBusy(false); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent backdropClassName="bg-[#0a1221]/55 supports-backdrop-filter:backdrop-blur-none" className={styles.dialog} aria-describedby={undefined}>
      <DialogTitle className={styles.title}>{t("mirror")}</DialogTitle>
      <div className={styles.layout}>
        <div className={styles.glass}><CharacterPortrait appearance={next} tailoring={tailoring ?? EMPTY_TAILOR_LOOK} label={t("preview")} unavailable={t("previewUnavailable")} /></div>
        <div className={styles.options}>
          <fieldset disabled={busy}><legend>{t("sections.body")}</legend><div className={styles.colors}>
            {BODY_IDS.map(id => <button key={id} type="button" aria-label={t(`body.${id}`)} title={t(`body.${id}`)} aria-pressed={body === id} onClick={() => setBody(id)}>
              <span style={{ backgroundColor: BODY_COLORS[id] }} />
            </button>)}
          </div></fieldset>
          <fieldset disabled={busy}><legend>{t("sections.face")}</legend><div className={styles.faces}>
            {FACE_IDS.map(id => <button key={id} type="button" aria-pressed={face === id} onClick={() => setFace(id)}>
              <KordiFaceSample face={id} body={body} />{t(`face.${id}`)}
            </button>)}
          </div></fieldset>
        </div>
      </div>
      {failed && <p role="alert">{t("saveFailed")}</p>}
      <button className={styles.apply} type="button" disabled={busy || (body === appearance.body && face === appearance.face)} onClick={() => void apply()}>{t(busy ? "saving" : "applyLook")}</button>
    </DialogContent>
  </Dialog>;
}

function MemberMirror(props: Props) {
  const t = useTranslations("character");
  const { data, isError, mutation } = useMemberAppearance();
  if (data) return <MirrorEditor {...props} appearance={data.appearance} save={mutation.mutateAsync} />;
  return <Dialog open onOpenChange={open => { if (!open) props.onClose(); }}><DialogContent backdropClassName="bg-[#0a1221]/55 supports-backdrop-filter:backdrop-blur-none" className={styles.dialog} aria-describedby={undefined}>
    <DialogTitle>{t("mirror")}</DialogTitle><div aria-busy={!isError}>{isError && <p role="alert">{t("loadFailed")}</p>}</div>
  </DialogContent></Dialog>;
}

export function AppearanceMirror({ guest, ...props }: Props & { guest?: Pick<EditorProps, "appearance" | "save"> }) {
  return guest ? <MirrorEditor {...props} {...guest} /> : <MemberMirror {...props} />;
}

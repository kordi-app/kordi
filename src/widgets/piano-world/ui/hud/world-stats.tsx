"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  Droplet,
  Feather,
  Heart,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Sword,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { KordiFaceSample, type Appearance } from "@/entities/character";
import {
  attributes,
  calculateStats,
  comboRange,
  damageRange,
  initialGrowth,
  remaining,
  type Attribute,
  type CharacterGrowth,
} from "../../character-stats";
import { hasNoteWallet, type FishingAction } from "../../lib/neon-fishing";
import { fishingTransaction } from "../../lib/neon-fishing-store";
import { useHarborLedger } from "../hooks/use-harbor-ledger";
import type { Session } from "../meadow/session";
import styles from "./world-stats.module.css";

export type StatProfile = { name: string; appearance: Appearance; session?: Session };
const rows = {
  vigor: [Heart, "hp"],
  mind: [Droplet, "fp"],
  strength: [Sword, "attack"],
  dexterity: [Feather, "critChance"],
  intelligence: [Sparkles, "skillDamage"],
} as const;

function Portrait({ profile, growth }: { profile: StatProfile; growth: CharacterGrowth }) {
  const { appearance, name, session } = profile;
  const stats = calculateStats(growth.attributes);
  const live = session?.stats.get();
  return (
    <section className={styles.profile}>
      <div className={styles.seal} aria-hidden>
        <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth=".7">
          <circle cx="60" cy="60" r="53" opacity=".45" />
          <circle cx="60" cy="60" r="48" strokeDasharray="1 4.027" />
          {[0, 90, 180, 270].map((angle) => (
            <g key={angle} transform={`rotate(${angle} 60 60)`}>
              <path d="M60 0L62 6L67 7L62 8L60 14L58 8L53 7L58 6Z" fill="currentColor" stroke="none" />
              <path d="M72 10A51 51 0 0 1 110 48" opacity=".55" />
            </g>
          ))}
        </svg>
        <KordiFaceSample className={styles.face} face={appearance.face} body={appearance.body} />
      </div>
      <div className={styles.identity}>
        <span>Lv. {growth.level}</span>
        <h3 title={name}>{name}</h3>
      </div>
      <div className={styles.vitals}>
        {(["hp", "fp"] as const).map((key) => {
          const value = live?.[key] ?? stats[key];
          return (
            <div key={key}>
              <span>{key.toUpperCase()}</span>
              <strong>
                {value} <small>/ {stats[key]}</small>
              </strong>
              <div className={styles.track} aria-hidden>
                <div style={{ width: `${(100 * value) / stats[key]}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

type GrowthAction = Extract<FishingAction, { type: "allocateStats" }>;

type SheetProps = {
  profile: StatProfile;
  growth: CharacterGrowth;
  onApply?: (command: GrowthAction) => Promise<void>;
};

function StatSheet({ profile, growth, onApply }: SheetProps) {
  const t = useTranslations("home.world.attributes");
  const [draft, setDraft] = useState(growth.attributes);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const current = calculateStats(growth.attributes);
  const next = calculateStats(draft);
  const left = remaining(growth.level, draft);
  const changed = left < remaining(growth.level, growth.attributes);
  function adjust(stat: Attribute, amount: number) {
    setDraft((prev) => {
      const value = prev[stat] + amount;
      if (value < growth.attributes[stat] || (amount > 0 && remaining(growth.level, prev) < amount))
        return prev;
      return { ...prev, [stat]: value };
    });
  }
  async function submit() {
    if (!changed || !onApply || saving) return;
    if (!confirm) return setConfirm(true);
    setSaving(true);
    try {
      await onApply({ type: "allocateStats", attributes: draft });
    } finally {
      setSaving(false);
      setConfirm(false);
    }
  }
  return (
    <div className={styles.sheet}>
      <div className={styles.content}>
        <Portrait profile={profile} growth={growth} />
        <section className={styles.attributes}>
          <div className={styles.budget} role="status">
            <h3>{t("points")}</h3>
            <strong>{left}</strong>
          </div>
          {attributes.map((key) => {
            const [Icon, effect] = rows[key];
            const pending = draft[key] !== growth.attributes[key];
            const format = (value: number) => {
              if (effect === "attack" || effect === "skillDamage") {
                const { min, max } = effect === "attack" ? comboRange(value) : damageRange(value);
                return `${min}–${max}`;
              }
              return effect === "critChance" ? `${Number((value * 100).toFixed(2))}%` : value;
            };
            const stat = t(key);
            return (
              <div className={styles.row} key={key} data-changed={pending || undefined}>
                <Icon aria-hidden size={20} strokeWidth={1.6} />
                <div>
                  <h4>{stat}</h4>
                  <p>
                    {t(effect)} <span>{format(current[effect])}</span>
                    {pending && (
                      <strong>
                        <ArrowRight aria-hidden size={12} />
                        {format(next[effect])}
                      </strong>
                    )}
                  </p>
                </div>
                <div className={styles.stepper}>
                  <button
                    type="button"
                    aria-label={t("subtract", { stat })}
                    disabled={!pending || confirm}
                    onClick={() => adjust(key, -1)}
                  >
                    <Minus size={16} />
                  </button>
                  <strong>{draft[key]}</strong>
                  <button
                    type="button"
                    aria-label={t("add", { stat })}
                    disabled={!onApply || left < 1 || confirm}
                    onClick={() => adjust(key, 1)}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      </div>
      <footer className={styles.footer}>
        <p>{t(!onApply ? "guest" : confirm ? "lock" : "earn")}</p>
        {onApply && (
          <div>
            <button
              type="button"
              disabled={saving || !changed}
              onClick={() => (confirm ? setConfirm(false) : setDraft(growth.attributes))}
            >
              <RotateCcw size={14} aria-hidden />
              {t(confirm ? "cancel" : "reset")}
            </button>
            <button type="button" disabled={!changed || saving} onClick={() => void submit()}>
              <Check size={16} aria-hidden />
              {t(saving ? "saving" : confirm ? "confirm" : "apply")}
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}

function MemberStats({ owner, profile }: { owner: string; profile: StatProfile }) {
  const t = useTranslations("home.world.attributes");
  const snapshot = useHarborLedger(owner);
  const [message, setMessage] = useState<"failed" | "saved" | null>(null);
  if (!snapshot)
    return (
      <p className={styles.notice} role="status">
        {t("loading")}
      </p>
    );
  const ledger = snapshot.ledger;
  const growth = ledger?.growth;
  if (!ledger || !growth)
    return (
      <div className={styles.notice} role="alert">
        {t("unavailable")}
        <button type="button" onClick={() => void fishingTransaction(owner).catch(() => {})}>
          {t("retry")}
        </button>
      </div>
    );
  async function apply(command: GrowthAction) {
    setMessage(null);
    try {
      const { receipt } = await fishingTransaction(owner, command);
      setMessage(receipt?.type === "allocated" ? "saved" : "failed");
    } catch {
      setMessage("failed");
    }
  }
  // A different tab may have spent the points. Discard any draft based on an old allocation.
  const version = [growth.level, ...attributes.map((k) => growth.attributes[k])].join("-");
  return (
    <div className={styles.member}>
      {message && (
        <p className={styles.message} role="status">
          {t(message)}
        </p>
      )}
      <StatSheet key={version} profile={profile} growth={growth} onApply={apply} />
    </div>
  );
}

export function WorldStats({ owner, profile }: { owner: string; profile: StatProfile }) {
  return hasNoteWallet(owner) ? (
    <MemberStats owner={owner} profile={profile} />
  ) : (
    <StatSheet profile={profile} growth={initialGrowth} />
  );
}

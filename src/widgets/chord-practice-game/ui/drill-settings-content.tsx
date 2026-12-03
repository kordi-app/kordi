"use client";

import { ChoiceField } from "@/shared/ui/choice-field";
import { useTranslations } from "next-intl";
import {
  CHORD_TEMPLATES,
  ALL_KEYS,
  KEY_CYCLE,
  PROGRESSION_IDS,
  displaySuffix,
  majorKeyName,
  type ChordType,
} from "@/shared/lib/music";
import {
  DIFFICULTY_CHORD_TYPES,
  type DrillSettings,
  type Difficulty,
  type TimeSignature,
  type GameMode,
  type ChordSource,
} from "@/entities/chord-practice";
import { MonoPill } from "@/shared/ui/mono-button";
import { PillGroup, SettingsSection, Toggle } from "./settings-controls";

const GAME_MODES: readonly GameMode[] = ["practice", "timeattack"];
const DIFFICULTIES: readonly Difficulty[] = ["beginner", "intermediate", "advanced", "expert", "custom"];
const TIME_SIGNATURES: readonly TimeSignature[] = ["4/4", "3/4", "2/4", "6/8"];
const BARS_PER_CHORD = [1, 2, 3, 4] as const;
const ALL_CHORD_TYPES = Object.keys(CHORD_TEMPLATES) as ChordType[];
const ANY_KEY = "any";
const CHORD_SOURCES: readonly ChordSource[] = ["random", "progression"];
const ROTATE = "rotate";

interface DrillSettingsContentProps {
  ns: string;
  settings: DrillSettings;
  onChange: (settings: DrillSettings) => void;
}

export function DrillSettingsContent({
  ns,
  settings,
  onChange,
}: DrillSettingsContentProps) {
  const t = useTranslations(ns);
  const update = (partial: Partial<DrillSettings>) =>
    onChange({ ...settings, ...partial });
  const isPractice = settings.gameMode === "practice";
  const isProgression = settings.chordSource === "progression";

  const changeDifficulty = (difficulty: Difficulty) =>
    update({
      difficulty,
      customChordTypes:
        difficulty === "custom"
          ? settings.customChordTypes
          : DIFFICULTY_CHORD_TYPES[difficulty],
    });

  return (
    <div className="flex flex-col gap-5">
      <SettingsSection label={t("gameMode")}>
        <PillGroup
          options={GAME_MODES}
          value={settings.gameMode}
          onChange={(gameMode) => update({ gameMode })}
          renderLabel={(mode) => t(`mode_${mode}`)}
        />
      </SettingsSection>

      <SettingsSection label={t("chordSource")}>
        <PillGroup
          options={CHORD_SOURCES}
          value={settings.chordSource}
          onChange={(chordSource) => update({ chordSource })}
          renderLabel={(source) => t(`source_${source}`)}
        />
      </SettingsSection>

      {isProgression ? (
        <>
          <SettingsSection label={t("progression")}>
            <PillGroup
              wrap
              options={PROGRESSION_IDS}
              value={settings.progression}
              onChange={(progression) => update({ progression })}
              renderLabel={(id) => t(`progression_${id}`)}
            />
          </SettingsSection>

          <ChoiceField label={t("key")} value={settings.progressionKey}
            options={[{ value: ROTATE, label: t("rotateKeys") }, ...KEY_CYCLE.map(tonic => ({ value: tonic, label: majorKeyName(tonic) }))]}
            onChange={progressionKey => update({ progressionKey })}
          />
        </>
      ) : (
        <>
          <SettingsSection label={t("difficulty")}>
            <PillGroup
              wrap
              options={DIFFICULTIES}
              value={settings.difficulty}
              onChange={changeDifficulty}
              renderLabel={(difficulty) => t(`difficulty_${difficulty}`)}
            />
          </SettingsSection>

          {settings.difficulty === "custom" ? (
            <SettingsSection label={t("chordTypes")}>
              <CustomChordTypes
                selected={settings.customChordTypes}
                onChange={(customChordTypes) => update({ customChordTypes })}
              />
            </SettingsSection>
          ) : null}

          <ChoiceField label={t("key")} value={settings.keyFilter ?? ANY_KEY}
            options={[{ value: ANY_KEY, label: t("anyKey") }, ...ALL_KEYS.map(key => ({ value: key.name, label: key.name }))]}
            onChange={key => update({ keyFilter: key === ANY_KEY ? null : key })}
          />
        </>
      )}

      {!isPractice ? (
        <>
          <SettingsSection
            label={
              <>
                {t("tempo")}:{" "}
                <span className="font-heading text-sm text-foreground tabular-nums">
                  {settings.bpm}
                </span>{" "}
                BPM
              </>
            }
          >
            <input
              type="range"
              min={40}
              max={200}
              value={settings.bpm}
              onChange={(e) => update({ bpm: Number(e.target.value) })}
              className="w-full accent-foreground"
            />
          </SettingsSection>

          <SettingsSection label={t("barsPerChord")}>
            <PillGroup
              options={BARS_PER_CHORD}
              value={settings.barsPerChord as (typeof BARS_PER_CHORD)[number]}
              onChange={(barsPerChord) => update({ barsPerChord })}
            />
          </SettingsSection>

          <SettingsSection label={t("timeSignature")}>
            <PillGroup
              options={TIME_SIGNATURES}
              value={settings.timeSignature}
              onChange={(timeSignature) => update({ timeSignature })}
            />
          </SettingsSection>
        </>
      ) : null}

      <div className="flex flex-col gap-3">
        {!isPractice ? (
          <>
            <Toggle
              label={t("metronomeAudio")}
              checked={settings.metronomeAudioEnabled}
              onChange={(metronomeAudioEnabled) => update({ metronomeAudioEnabled })}
            />
            <Toggle
              label={t("metronomeVisual")}
              checked={settings.metronomeVisualEnabled}
              onChange={(metronomeVisualEnabled) => update({ metronomeVisualEnabled })}
            />
            <Toggle
              label={t("waitForMe")}
              checked={settings.waitForMe}
              onChange={(waitForMe) => update({ waitForMe })}
            />
          </>
        ) : null}
        <Toggle
          label={t("showNextChord")}
          checked={settings.showNextChord}
          onChange={(showNextChord) => update({ showNextChord })}
        />
        <Toggle
          label={t("showHints")}
          checked={settings.showHints}
          onChange={(showHints) => update({ showHints })}
        />
      </div>
    </div>
  );
}

/** Multi-select of chord types; at least one must stay selected. */
function CustomChordTypes({
  selected,
  onChange,
}: {
  selected: ChordType[];
  onChange: (next: ChordType[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ALL_CHORD_TYPES.map((type) => {
        const isSelected = selected.includes(type);
        return (
          <MonoPill
            key={type || "major"}
            active={isSelected}
            className="normal-case tracking-normal"
            onClick={() => {
              const next = isSelected
                ? selected.filter((ct) => ct !== type)
                : [...selected, type];
              if (next.length > 0) onChange(next);
            }}
          >
            {type === "" ? "Maj" : displaySuffix(type)}
          </MonoPill>
        );
      })}
    </div>
  );
}

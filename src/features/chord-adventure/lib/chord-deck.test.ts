import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { QuizChordItem } from "@/entities/chord-quiz";
import { ChordDeck } from "./chord-deck";

async function loadDeck(names: string[]) {
  const queryClient = new QueryClient();
  const cards: QuizChordItem[] = names.map((name, id) => ({
    id,
    name,
    chordKey: name,
    chordType: "MAJOR",
    difficulty: "EASY",
    notes: "",
  }));
  vi.spyOn(queryClient, "fetchQuery").mockResolvedValue(cards);
  const deck = new ChordDeck(queryClient);
  await deck.load();
  return deck;
}

describe("adventure chord deck", () => {
  it("deals a different progression when retrying a boss after the warm-up", async () => {
    const deck = await loadDeck(["C", "F", "G", "B"]);
    const chords = ["C", "F", "G"].map((name, id) => ({ id, name }));
    const retry = deck.drawStage(15, {
      stage: 15,
      chord: chords[1],
      boss: { chords, index: 1 },
    });
    expect(retry?.map(({ name }) => name)).toEqual(["C", "F", "B"]);
  });

  it("skips the boss's last chord when resuming the same warm-up bag", () => {
    const deck = new ChordDeck(new QueryClient());
    const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      expect(deck.drawFrom(["C", "D", "E"]).name).toBe("E");
      deck.named(["F", "G", "D"]);
      expect(deck.drawFrom(["C", "D", "E"]).name).toBe("C");
    } finally {
      random.mockRestore();
    }
  });

  it("uses the last visible chord when it differs from the last card dealt", async () => {
    const deck = await loadDeck(["C", "F", "G"]);
    deck.named(["C", "F", "G"]);
    expect(deck.draw("EASY", { previous: "C" })?.name).toBe("F");
  });

  it("avoids completing the previous progression when another chord is available", async () => {
    const deck = await loadDeck(["C", "F", "G"]);
    expect(deck.draw("EASY", { previous: "F", avoid: "C" })?.name).toBe("G");
  });

  it("uses an available chord when every candidate repeats", async () => {
    const deck = await loadDeck(["C"]);
    expect(deck.draw("EASY", { previous: "C", avoid: "C" })?.name).toBe("C");
  });
});

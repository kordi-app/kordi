import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { waitFor, expect, fn, screen, userEvent } from "storybook/test";
import { fishingTransaction } from "../../lib/neon-fishing-store";
import type { FishingAim } from "./aim";
import { NeonFishingPanel } from "./panel";

const owner = "storybook-fishing-other-shore";
const meta = {
  title: "Piano world/Fishing/Shared line",
  component: NeonFishingPanel,
  args: { kind: "hallFrontFishing", owner, onClose: fn() },
} satisfies Meta<typeof NeonFishingPanel>;
export default meta;

export const WatersideNotebook: StoryObj<typeof meta> = {
  args: { owner: "storybook-waterside-notebook" },
  play: async () => {
    const guide = await screen.findByRole("button", { name: /이곳의 어종|Local fish guide/ });
    await expect(guide).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(guide);
    await expect(screen.getByRole("button", { name: /낚시로 돌아가기|Back to fishing/ })).toHaveAttribute("aria-expanded", "true");
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("button", { name: /낚싯줄 던지기|Cast a line/ })).toBeEnabled();
  },
};

export const LineAtNorthPier: StoryObj<typeof meta> = {
  loaders: [
    async () => {
      const previous = (await fishingTransaction(owner)).ledger.cast;
      if (previous)
        await fishingTransaction(owner, { type: "reel", site: previous.site, id: previous.id, at: previous.end + 1 });
      await fishingTransaction(owner, {
        type: "cast",
        site: "north",
        id: crypto.randomUUID(),
        at: Date.now(),
        waitRoll: 1,
        fishRoll: 0,
      });
      return {};
    },
  ],
  play: async () => {
    const cast = await screen.findByRole("button", { name: /낚싯줄 던지기|Cast a line/ });
    await expect(cast).toBeDisabled();
    await expect(screen.getByRole("status")).toHaveTextContent(/종탑 북쪽 바다 낚시터|North Shore Pier/);
    await expect(
      await screen.findByText(/이전 낚시는 끝났어요|That cast has ended/, {}, { timeout: 14000 }),
    ).toBeVisible();
    await expect(cast).toBeEnabled();
  },
};


const streamOwner = "storybook-fishing-stream-shortcut";
export const SummitPond: StoryObj<typeof meta> = {
  args: { kind: "hallSpringFishing", owner: "storybook-summit" },
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: /이곳의 어종|Local fish guide/ }));
    await userEvent.click(await screen.findByRole("button", { name: /미발견 3번|Undiscovered species 3/ }));
    await expect(await screen.findByText(/두 줄 무늬|two stripes/)).toBeVisible();
    await expect(screen.queryByText(/금종송어|Bell trout/i)).not.toBeInTheDocument();
  },
};

export const StreamReelsWithR: StoryObj<typeof meta> = {
  args: { kind: "hallStreamFishing", owner: streamOwner },
  loaders: [
    async () => {
      const old = (await fishingTransaction(streamOwner)).ledger.cast;
      if (old) await fishingTransaction(streamOwner, { type: "reel", site: old.site, id: old.id, at: old.end + 1 });
      await fishingTransaction(streamOwner, {
        type: "cast", site: "stream", id: crypto.randomUUID(), at: Date.now() - 4600, waitRoll: 0, fishRoll: 0,
      });
      return {};
    },
  ],
  play: async () => {
    await screen.findByText(/입질이다|A bite/);
    await userEvent.keyboard("r");
    await expect(await screen.findByRole("img", { name: /피라미|Minnow/ })).toBeVisible();
  },
};

const pressArrow = fn<FishingAim["pressArrow"]>((arrow, report) => report(arrow === "ArrowUp" ? "valid" : "invalid"));
const releaseArrow = fn<FishingAim["releaseArrow"]>();
export const KeyboardAim: StoryObj<typeof meta> = {
  args: {
    kind: "hallStreamFishing",
    owner: "storybook-fishing-aim",
    aim: { current: { pressArrow, releaseArrow, preview: fn(), leave: fn(), target: fn(() => null), clear: fn() } },
  },
  play: async () => {
    const cast = await screen.findByRole("button", { name: /낚싯줄 던지기|Cast a line/ });
    const food = await screen.findByRole("combobox");
    await userEvent.selectOptions(food, "bottom");
    await waitFor(() => expect(food).toHaveValue("bottom"));
    cast.focus();
    await userEvent.keyboard("{ArrowUp}");
    await expect(pressArrow).toHaveBeenLastCalledWith("ArrowUp", expect.any(Function));
    await expect(releaseArrow).toHaveBeenLastCalledWith("ArrowUp");
    await expect(screen.getByText(/던질 수 있는 물 위|Aiming at water/)).toBeInTheDocument();
    await userEvent.keyboard("{ArrowLeft}");
    await expect(screen.getByText(/이곳에는 던질 수 없어요|You can't cast here/)).toBeInTheDocument();
    await userEvent.keyboard("r");
    await expect(screen.getByRole("status")).toHaveTextContent(/바위, 땅, 다리에는|nearby open water/);
  },
};

export const TackleShopPrices: StoryObj<typeof meta> = {
  args: { kind: "neonTackle", owner: "storybook-tackle-shopping" },
  play: async () => {
    const small = await screen.findByRole("button", { name: /떡밥 3개|3 bait/i });
    const bulk = await screen.findByRole("button", { name: /떡밥 12개|12 bait/i });
    await expect(small).toHaveAccessibleName(/9 (노트|Notes)/);
    await expect(bulk).toHaveAccessibleName(/32 (노트|Notes)/);
    await expect(bulk).toBeDisabled();
  },
};

export const HandheldFishing: StoryObj<typeof meta> = {
  args: { handheld: true, owner: "storybook-handheld-fishing", aim: {
    current: { pressArrow, releaseArrow, preview: fn(), leave: fn(), target: fn(() => ({ x: 0, z: 5 })), clear: fn() },
  } },
  play: async () => {
    const cast = await screen.findByRole("button", { name: /낚싯줄 던지기|Cast a line/ });
    await waitFor(() => expect(cast).toBeEnabled());
    await expect(screen.queryByRole("dialog")).toBeNull();
    const tools = screen.getByRole("button", { name: /낚시 도구와 도감|Fishing tools and guide/ });
    await userEvent.keyboard("{ArrowLeft}");
    await expect(screen.getByRole("status")).toHaveTextContent(/이곳에는 던질 수 없어요|You can.t cast here/);
    tools.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("button", { name: /이곳의 어종|Local fish guide/ })).toBeVisible();
    await userEvent.keyboard("{Enter}");
    await expect(screen.getByRole("status")).not.toHaveTextContent(/이곳에는 던질 수 없어요|You can.t cast here/);
    await waitFor(() => expect(cast).toBeEnabled());
  },
};

const challengeOwner = "storybook-touch-challenge";
export const HandheldChallenge: StoryObj<typeof meta> = {
  args: { handheld: true, owner: challengeOwner },
  loaders: [async () => {
    const previous = (await fishingTransaction(challengeOwner)).ledger.tourney;
    if (previous) await fishingTransaction(challengeOwner, { type: "claimTourney", at: previous.end });
    await fishingTransaction(challengeOwner, { type: "startTourney", site: "front", at: Date.now() });
    return {};
  }],
  play: async () => {
    const timer = await screen.findByRole("timer");
    await expect(timer).toHaveTextContent(/0마리|0 catches/);
    const tools = screen.getByRole("button", { name: /낚시 도구와 도감|Fishing tools and guide/ });
    await userEvent.click(tools);
    await expect(timer).toBeVisible();
    await expect(tools).toHaveAttribute("aria-expanded", "true");
  },
};

const emptyOwner = "storybook-fishing-empty";
export const EmptyLine: StoryObj<typeof meta> = {
  args: { owner: emptyOwner },
  loaders: [async () => {
    const old = (await fishingTransaction(emptyOwner)).ledger.cast;
    if (old) await fishingTransaction(emptyOwner, { type: "reel", site: old.site, id: old.id, at: Date.now() });
    await fishingTransaction(emptyOwner, {
      type: "cast", site: "front", id: crypto.randomUUID(), at: Date.now(), waitRoll: 0, fishRoll: 0,
      target: { x: 30, z: 50 }, hunt: true, localWater: () => false,
    });
    return {};
  }],
  play: async () => {
    await waitFor(() => expect(screen.getByRole("status")).toHaveAttribute("data-phase", "emptyWater"), { timeout: 6000 });
    await userEvent.keyboard("r");
    await expect(await screen.findByRole("button", { name: /낚싯줄 던지기|Cast a line/ })).toBeEnabled();
  },
};

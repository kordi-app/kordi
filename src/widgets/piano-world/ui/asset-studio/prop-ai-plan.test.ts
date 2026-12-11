import { describe, expect, it } from "vitest";
import { AI_PART_LIMIT, AI_PROMPT_LIMIT, modelingPrompt, parseAiPlan, parseAiRequest } from "./prop-ai-plan";

const part = { label: "황동 받침", shape: "cylinder", color: "#ac7134", finish: "metal", position: [0,.1,0], rotation: [0,0,0], scale: [.7,.2,.7] };
const plan = { title: "부두 랜턴", parts: [part] };
const parse = (value: unknown) => parseAiPlan(JSON.stringify(value));

describe("Codex prop plans", () => {
  it("converts a compact plan to editable studio nodes with stable IDs", () => {
    const recipe = parse({ ...plan, parts: [part, { ...part, label: "푸른 불빛", finish: "glow" }] });
    expect(recipe).toMatchObject({ title: plan.title, version: 1, kind: "assembled-prop", nodes: [
      { id: 1, kind: "part", shape: "cylinder", finish: "metal", transform: { position: part.position, rotation: part.rotation, scale: part.scale } },
      { id: 2, kind: "part", finish: "glow" },
    ] });
  });

  it("rejects unsupported shapes, invalid sizes, blank names, extra payloads and oversized recipes", () => {
    expect(parse({ ...plan, title: "  " })).toBeNull();
    expect(parse({ ...plan, parts: [] })).toBeNull();
    expect(parse({ ...plan, parts: Array.from({ length: AI_PART_LIMIT + 1 }, () => part) })).toBeNull();
    expect(parse({ ...plan, parts: [{ ...part, shape: "url" }] })).toBeNull();
    expect(parse({ ...plan, parts: [{ ...part, scale: [-1, 1, 1] }] })).toBeNull();
    expect(parse({ ...plan, parts: [{ ...part, position: [0,50,0,0] }] })).toBeNull();
    expect(parse({ ...plan, parts: [{ ...part, source: "/tmp/model.glb" }] })).toBeNull();
    expect(parseAiPlan("not JSON")).toBeNull();
  });

  it("accepts provider choices and rejects unsupported combinations", () => {
    const prompt = "make a lamp";
    expect(parseAiRequest({ prompt, provider: "claude", model: "opus" })).toEqual({ prompt, provider: "claude", model: "opus" });
    expect(parseAiRequest({ prompt, provider: "missing" })).toBeNull();
    expect(parseAiRequest({ prompt, model: "--bad-option" })).toBeNull();
    expect(parseAiRequest({ prompt, provider: "meshy", previous: parse(plan) })).toBeNull();
  });

  it("accepts exactly one geometry reference for Meshy image jobs", () => {
    const request = { provider: "meshy", prompt: "desk lamp" };
    const photo = { ...request, shapeInput: "photo", referenceJpeg: "/9j/AAAA" };
    const concept = { ...request, shapeInput: { taskId: "concept-2" } };
    expect(parseAiRequest(photo)).toEqual(photo);
    expect(parseAiRequest(concept)).toEqual(concept);
    expect(parseAiRequest({ ...request, shapeInput: "photo" })).toBeNull();
    expect(parseAiRequest({ ...concept, referenceJpeg: photo.referenceJpeg })).toBeNull();
    expect(parseAiRequest({ ...concept, provider: "codex" })).toBeNull();
  });

  it("sends a clean prompt and validated draft for a revision", () => {
    const previous = parse(plan)!;
    const request = parseAiRequest({ prompt: "  유리 색을 바꿔  ", previous });
    expect(request).toEqual({ prompt: "유리 색을 바꿔", previous });
    const modelInput = modelingPrompt(request!);
    expect(modelInput).toContain(JSON.stringify(request));
    expect(modelInput).toContain("Do not use tools");
    expect(parseAiRequest({ prompt: "  " })).toBeNull();
    expect(parseAiRequest({ prompt: "x".repeat(AI_PROMPT_LIMIT + 1) })).toBeNull();
    expect(parseAiRequest({ prompt: "유리 색을 바꿔", previous: { kind: "mesh", path: "/tmp/model.glb" } })).toBeNull();
  });
});

describe("lathed AI parts", () => {
  const request = { prompt: "램프 만들어줘", lathe: true } as const;
  const shade = { ...part, id: 17, shape: "lathe", segments: 32,
    profile: [[.12,.22],[.4,-.2],[.38,-.2],[.1,.22]] };
  const convert = (value: object) => parseAiPlan(JSON.stringify({ ...plan, parts: [value] }), request);

  it("preserves the part ID across reordering and accepts lathe only for a capable renderer", () => {
    const recipe = parseAiPlan(JSON.stringify({ ...plan, parts: [shade, { ...part, id: 2 }] }), request);
    expect(recipe?.nodes.map(node => node.id)).toEqual([17, 2]);
    expect(parse({ ...plan, parts: [shade] })).toBeNull();
    expect(parseAiRequest({ ...request, previous: recipe })).toMatchObject({ lathe: true, previous: recipe });
  });

  it("rejects invalid profiles before allocating geometry", () => {
    for (const profile of [[], [[0,0],[1,1]], [[.2,0],[.4,0],[.6,0]], [[.2,0],[-1,.1],[.1,.5]],
      [[.2,0],[.4,"1"],[.1,.5]], [[.2,0],[.4,0],[.2,0]], [[.1,0],[.7,1],[.1,1],[.4,0]],
      Array.from({ length: 25 }, (_, i) => [i / 25, .4])]) {
      expect(convert({ ...shade, profile })).toBeNull();
    }
    for (const segments of [7, 65, 16.5]) expect(convert({ ...shade, segments })).toBeNull();
  });
});

import type { XYZ, Transform } from "./scene-editor";

export const PROP_SHAPES = ["box", "cylinder", "sphere", "cone", "ring"] as const;
export const PROP_FINISHES = ["matte", "metal", "glow"] as const;
export type PropShape = (typeof PROP_SHAPES)[number];
export type PropFinish = (typeof PROP_FINISHES)[number];
type BaseNode = { id: number; label: string; transform: Transform };
export type LatheProfile = [radius: number, height: number][];
export type PropGeometry = { shape: PropShape } | { shape: "lathe"; profile: LatheProfile; segments: number };
export type PropPart = BaseNode & PropGeometry & { kind: "part"; color: string; finish: PropFinish };
export type PropGroup = BaseNode & { kind: "group"; children: PropNode[] };
export type PropNode = PropPart | PropGroup;
export type PropRecipe = { kind: "assembled-prop"; version: 1; title: string; nodes: PropNode[] };
export type PropHistory = { recipe: PropRecipe; undo: PropRecipe[]; redo: PropRecipe[] };
export const PROP_LIMIT = 100;
export const PROP_DEPTH = 8;
export const MAX_FILE_BYTES = 128 * 1024;
export const PROP_TRANSFORM_LIMITS = {
  position: { min: -50, max: 50 },
  rotation: { min: -180, max: 180 },
  scale: { min: .04, max: 25 },
} as const;

export const newPropRecipe = (): PropRecipe => ({ version: 1, kind: "assembled-prop", title: "", nodes: [] });
export const newPropHistory = (): PropHistory => ({ recipe: newPropRecipe(), undo: [], redo: [] });
const identity = (position: XYZ = [0,0,0]): Transform => ({ position, rotation: [0,0,0], scale: [1,1,1] });

export function changeProp(history: PropHistory, recipe: PropRecipe): PropHistory {
  if (history.recipe === recipe) return history;
  return { recipe, undo: [...history.undo.slice(-39), history.recipe], redo: [] };
}

export function undoProp(history: PropHistory): PropHistory {
  const previous = history.undo.at(-1);
  return previous ? { recipe: previous, undo: history.undo.slice(0,-1), redo: [history.recipe, ...history.redo] } : history;
}

export function redoProp(history: PropHistory): PropHistory {
  const next = history.redo[0];
  return next ? { recipe: next, undo: [...history.undo, history.recipe], redo: history.redo.slice(1) } : history;
}

export function flattenProp(nodes: readonly PropNode[], depth = 0): { node: PropNode; depth: number }[] {
  return nodes.flatMap((node) => [{ node, depth }, ...(node.kind === "group" ? flattenProp(node.children, depth + 1) : [])]);
}

export function findProp(nodes: readonly PropNode[], id: number) {
  return flattenProp(nodes).find((entry) => entry.node.id === id)?.node;
}

function mapProp(nodes: PropNode[], transform: (node: PropNode) => PropNode | null): PropNode[] {
  return nodes.flatMap<PropNode>((node) => {
    const next = transform(node);
    if (next?.kind === "group") {
      const children = mapProp(next.children, transform);
      return children.length ? [{ ...next, children }] : [];
    }
    return next ? [next] : [];
  });
}

export function replacePropNode(recipe: PropRecipe, id: number, change: (node: PropNode) => PropNode): PropRecipe {
  return { ...recipe, nodes: mapProp(recipe.nodes, (node) => node.id === id ? change(node) : node) };
}

export function deletePropNodes(recipe: PropRecipe, ids: readonly number[]): PropRecipe {
  return { ...recipe, nodes: mapProp(recipe.nodes, (node) => ids.includes(node.id) ? null : node) };
}

function nextPropId(nodes: PropNode[]) {
  const used = new Set(flattenProp(nodes).map(({ node }) => node.id));
  const max = Math.max(0, ...used);
  if (max < 1_000_000) return max + 1;
  let id = 1;
  while (used.has(id)) id++;
  return id;
}

export function addPropPart(recipe: PropRecipe, shape: PropShape, label: string) {
  if (flattenProp(recipe.nodes).length >= PROP_LIMIT) return null;
  const id = nextPropId(recipe.nodes);
  const count = recipe.nodes.length;
  const ring = Math.floor(Math.sqrt(count));
  const offset = count ? ((count % 2 ? 1 : -1) * Math.ceil(count / 2)) % 4 : 0;
  const part: PropPart = {
    kind: "part", id, shape, label, color: "#b5a488", finish: "matte",
    transform: identity([offset * 0.85, .5, ring > 2 ? (ring - 2) * .9 : 0]),
  };
  return { recipe: { ...recipe, nodes: [...recipe.nodes, part] }, id };
}

function includesGroup(nodes: readonly PropNode[], ids: readonly number[], depth = 0): boolean {
  if (ids.length < 2 || depth + 1 >= PROP_DEPTH) return false;
  if (ids.every((id) => nodes.some((node) => node.id === id))) {
    const selected = nodes.filter((node) => ids.includes(node.id));
    return flattenProp(selected, depth + 1).every((entry) => entry.depth < PROP_DEPTH);
  }
  return nodes.some((node) => node.kind === "group" && includesGroup(node.children, ids, depth + 1));
}

export function canGroupProp(recipe: PropRecipe, ids: readonly number[]) {
  return new Set(ids).size === ids.length && flattenProp(recipe.nodes).length < PROP_LIMIT && includesGroup(recipe.nodes, ids);
}

/** Group siblings around their average origin without moving any of their meshes. */
export function groupPropNodes(recipe: PropRecipe, ids: readonly number[], label: string) {
  if (!canGroupProp(recipe, ids)) return null;
  const id = nextPropId(recipe.nodes);
  const walk = (nodes: PropNode[]): PropNode[] => {
    const selected = nodes.filter((node) => ids.includes(node.id));
    if (selected.length !== ids.length) return nodes.map((node) => node.kind === "group"
      ? { ...node, children: walk(node.children) } : node);
    const center = [0,1,2].map((axis) => selected.reduce((sum, node) => sum + node.transform.position[axis], 0) / selected.length) as XYZ;
    if (selected.some(({ transform }) => transform.position.some((value, axis) =>
      Math.abs(value - center[axis]) > PROP_TRANSFORM_LIMITS.position.max))) return nodes;
    const group: PropGroup = { id, kind: "group", label, transform: identity(center), children: selected.map((node) => ({
      ...node, transform: { ...node.transform, position: node.transform.position.map((value, axis) => value - center[axis]) as XYZ },
    })) };
    let emitted = false;
    return nodes.flatMap((node) => {
      if (!ids.includes(node.id)) return [node];
      if (emitted) return [];
      emitted = true;
      return [group];
    });
  };
  const result = { ...recipe, nodes: walk(recipe.nodes) };
  return findProp(result.nodes, id) ? { id, recipe: result } : null;
}

export function normalizePropAxis(field: keyof Transform, n: number) {
  const { min, max } = PROP_TRANSFORM_LIMITS[field];
  const bounded = field === "rotation" ? ((n + 180) % 360 + 360) % 360 - 180 : Math.max(min, Math.min(max, n));
  return Number(bounded.toFixed(3));
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const hex = /^#[a-f\d]{6}$/i;
const isShape = (value: unknown): value is PropShape => (PROP_SHAPES as readonly unknown[]).includes(value);
const isFinish = (value: unknown): value is PropFinish => (PROP_FINISHES as readonly unknown[]).includes(value);
const vector = (value: unknown, field: keyof Transform): XYZ | null => {
  const { min, max } = PROP_TRANSFORM_LIMITS[field];
  return Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max)
    ? [value[0], value[1], value[2]] : null;
};

type ProfilePoint = LatheProfile[number];
function intersects(a: ProfilePoint, b: ProfilePoint, c: ProfilePoint, d: ProfilePoint) {
  for (const axis of [0, 1]) {
    if (Math.max(a[axis], b[axis]) < Math.min(c[axis], d[axis])
      || Math.max(c[axis], d[axis]) < Math.min(a[axis], b[axis])) return false;
  }
  const side = (p: ProfilePoint, q: ProfilePoint, r: ProfilePoint) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}

/** A closed wall cross-section, stored counterclockwise so the exterior faces out. */
function readGeometry(part: Record<string, unknown>): PropGeometry | null {
  if (isShape(part.shape)) return { shape: part.shape };
  const { profile, segments } = part;
  if (part.shape !== "lathe" || !Array.isArray(profile) || profile.length < 3 || profile.length > 24
    || typeof segments !== "number" || !Number.isInteger(segments) || segments < 8 || segments > 64) return null;
  const points: LatheProfile = [];
  for (const point of profile) {
    if (!Array.isArray(point) || point.length !== 2) return null;
    const [radius, height] = point;
    if (!Number.isFinite(radius) || !Number.isFinite(height) || radius < 0 || radius > 2 || Math.abs(height) > 2) return null;
    if (points.some(([r, y]) => r === radius && y === height)) return null;
    points.push([radius, height]);
  }
  let area = 0;
  for (const [index, [radius, height]] of points.entries()) {
    const [nextRadius, nextHeight] = points[(index + 1) % points.length];
    area += radius * nextHeight - nextRadius * height;
    for (let j = index + 2; j < points.length; j++) {
      const end = (j + 1) % points.length;
      if (end !== index && intersects(points[index], points[(index + 1) % points.length], points[j], points[end])) return null;
    }
  }
  if (Math.abs(area) < 1e-8) return null;
  return { shape: "lathe", segments, profile: area < 0 ? points.reverse() : points };
}

/** Read only our bounded data model, never import arbitrary scene URLs or executable code. */
export function parsePropRecipe(text: string): PropRecipe | null {
  if (text.length > MAX_FILE_BYTES) return null;
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!isRecord(raw) || raw.version !== 1 || raw.kind !== "assembled-prop" || typeof raw.title !== "string"
    || raw.title.length > 72 || !Array.isArray(raw.nodes)) return null;
  const seen = new Set<number>();
  const parseNodes = (list: unknown[], depth: number): PropNode[] | null => {
    if (depth >= PROP_DEPTH) return null;
    const nodes: PropNode[] = [];
    for (const value of list) {
      if (!isRecord(value) || typeof value.id !== "number" || !Number.isSafeInteger(value.id)
        || value.id < 1 || value.id > 1_000_000 || seen.has(value.id) || seen.size >= PROP_LIMIT
        || typeof value.label !== "string" || !value.label.trim() || value.label.length > 64 || !isRecord(value.transform)) return null;
      const position = vector(value.transform.position, "position");
      const rotation = vector(value.transform.rotation, "rotation");
      const scale = vector(value.transform.scale, "scale");
      if (!position || !rotation || !scale) return null;
      seen.add(value.id);
      const base = { id: value.id, label: value.label.trim(), transform: { position, rotation, scale } };
      if (value.kind === "part" && isFinish(value.finish) && typeof value.color === "string" && hex.test(value.color)) {
        const geometry = readGeometry(value);
        if (!geometry) return null;
        nodes.push({ ...base, ...geometry, kind: "part", color: value.color, finish: value.finish });
      } else if (value.kind === "group" && Array.isArray(value.children) && value.children.length) {
        const children = parseNodes(value.children, depth + 1);
        if (!children) return null;
        nodes.push({ ...base, kind: "group", children });
      } else return null;
    }
    return nodes;
  };
  const nodes = parseNodes(raw.nodes, 0);
  return nodes ? { kind: "assembled-prop", version: 1, title: raw.title.trim(), nodes } : null;
}

export const safePropFilename = (title: string) => title.trim().replace(/[^\p{L}\p{N}_-]+/gu,"-").replace(/^-+|-+$/g,"") || "kordi-prop";

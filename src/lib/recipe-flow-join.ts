import type { RecipeEdge, RecipeNode } from "@/types";

/** A stage that receives ≥2 stage predecessors (parallel branch join). */
export interface ParallelJoin {
  stageId: number;
  /** Distinct stage nodes that converge here, in service edge order. */
  branchStages: RecipeNode[];
}

export interface StageDagNodeLayout {
  id: number;
  label: string;
  /** Possibly truncated label for the box. */
  displayLabel: string;
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
  /** True when ≥2 distinct stage predecessors converge here. */
  isJoin: boolean;
}

export interface StageDagEdgeLayout {
  fromId: number;
  toId: number;
  pathD: string;
}

/** SSR layout for a cumulative stage→stage DAG overview. */
export interface StageDagLayout {
  viewBox: string;
  width: number;
  height: number;
  nodes: StageDagNodeLayout[];
  edges: StageDagEdgeLayout[];
}

const NODE_WIDTH = 128;
const NODE_HEIGHT = 36;
const H_GAP = 20;
const V_GAP = 52;
const PAD = 20;
const LABEL_MAX = 18;

/**
 * Stages whose incoming edges include at least two distinct stage sources.
 * Ingredient-only multi-in (e.g. scrambled eggs) is excluded so linear
 * recipes stay uncluttered.
 */
export function findParallelJoins(nodes: RecipeNode[], edges: RecipeEdge[]): ParallelJoin[] {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const joins: ParallelJoin[] = [];

  for (const stage of nodes) {
    if (stage.type !== "stage") continue;

    const branchStages: RecipeNode[] = [];
    const seen = new Set<number>();

    for (const edge of edges) {
      if (edge.toNodeId !== stage.id) continue;
      const from = nodeById.get(edge.fromNodeId);
      if (from?.type !== "stage") continue;
      if (seen.has(from.id)) continue;
      seen.add(from.id);
      branchStages.push(from);
    }

    if (branchStages.length >= 2) {
      joins.push({ stageId: stage.id, branchStages });
    }
  }

  return joins;
}

/** Stage ids that feed a parallel join (siblings on separate paths). */
export function parallelBranchStageIds(joins: ParallelJoin[]): Set<number> {
  const ids = new Set<number>();
  for (const join of joins) {
    for (const branch of join.branchStages) {
      ids.add(branch.id);
    }
  }
  return ids;
}

function truncateLabel(label: string): string {
  if (label.length <= LABEL_MAX) return label;
  return `${label.slice(0, LABEL_MAX - 1)}…`;
}

/**
 * Cumulative SSR layout for the stage→stage dependency DAG.
 * Returns null when there are no stage→stage edges.
 */
export function layoutStageDag(nodes: RecipeNode[], edges: RecipeEdge[]): StageDagLayout | null {
  const stageById = new Map(
    nodes.filter((node) => node.type === "stage").map((node) => [node.id, node]),
  );
  if (stageById.size === 0) return null;

  const stageEdgePairs: Array<{ fromId: number; toId: number }> = [];
  const seenPair = new Set<string>();
  for (const edge of edges) {
    if (!stageById.has(edge.fromNodeId) || !stageById.has(edge.toNodeId)) continue;
    const key = `${edge.fromNodeId}->${edge.toNodeId}`;
    if (seenPair.has(key)) continue;
    seenPair.add(key);
    stageEdgePairs.push({ fromId: edge.fromNodeId, toId: edge.toNodeId });
  }
  if (stageEdgePairs.length === 0) return null;

  const involvedIds = new Set<number>();
  for (const { fromId, toId } of stageEdgePairs) {
    involvedIds.add(fromId);
    involvedIds.add(toId);
  }

  const preds = new Map<number, number[]>();
  const succs = new Map<number, number[]>();
  for (const id of involvedIds) {
    preds.set(id, []);
    succs.set(id, []);
  }
  for (const { fromId, toId } of stageEdgePairs) {
    preds.get(toId)!.push(fromId);
    succs.get(fromId)!.push(toId);
  }

  // Longest-path layering in topological order (Kahn).
  const inDegree = new Map<number, number>();
  for (const id of involvedIds) {
    inDegree.set(id, preds.get(id)!.length);
  }
  const queue = [...involvedIds].filter((id) => inDegree.get(id) === 0).toSorted((a, b) => {
    return (stageById.get(a)!.position - stageById.get(b)!.position) || a - b;
  });
  const topo: number[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const succ of succs.get(id)!) {
      const next = (inDegree.get(succ) ?? 0) - 1;
      inDegree.set(succ, next);
      if (next === 0) {
        queue.push(succ);
        queue.sort(
          (a, b) => (stageById.get(a)!.position - stageById.get(b)!.position) || a - b,
        );
      }
    }
  }
  // Cycles are unexpected; fall back to position order for any leftovers.
  if (topo.length < involvedIds.size) {
    for (const id of [...involvedIds].toSorted(
      (a, b) => (stageById.get(a)!.position - stageById.get(b)!.position) || a - b,
    )) {
      if (!topo.includes(id)) topo.push(id);
    }
  }

  const layer = new Map<number, number>();
  for (const id of topo) {
    const parents = preds.get(id)!;
    if (parents.length === 0) {
      layer.set(id, 0);
    } else {
      layer.set(id, Math.max(...parents.map((p) => layer.get(p) ?? 0)) + 1);
    }
  }

  const byLayer = new Map<number, number[]>();
  for (const id of topo) {
    const l = layer.get(id) ?? 0;
    const bucket = byLayer.get(l);
    if (bucket) bucket.push(id);
    else byLayer.set(l, [id]);
  }
  for (const bucket of byLayer.values()) {
    bucket.sort(
      (a, b) => (stageById.get(a)!.position - stageById.get(b)!.position) || a - b,
    );
  }

  const maxLayer = Math.max(...layer.values());
  let maxRowCount = 1;
  for (const bucket of byLayer.values()) {
    maxRowCount = Math.max(maxRowCount, bucket.length);
  }

  const contentWidth = maxRowCount * NODE_WIDTH + (maxRowCount - 1) * H_GAP;
  const width = contentWidth + PAD * 2;
  const height = PAD * 2 + (maxLayer + 1) * NODE_HEIGHT + maxLayer * V_GAP;

  const nodeLayouts: StageDagNodeLayout[] = [];
  const placed = new Map<number, StageDagNodeLayout>();

  for (let l = 0; l <= maxLayer; l++) {
    const row = byLayer.get(l) ?? [];
    const rowWidth = row.length * NODE_WIDTH + Math.max(0, row.length - 1) * H_GAP;
    const startX = PAD + (contentWidth - rowWidth) / 2;
    const y = PAD + l * (NODE_HEIGHT + V_GAP);

    row.forEach((id, index) => {
      const stage = stageById.get(id)!;
      const isJoin = (preds.get(id)?.length ?? 0) >= 2;
      const layout: StageDagNodeLayout = {
        id,
        label: stage.label,
        displayLabel: truncateLabel(stage.label),
        x: startX + index * (NODE_WIDTH + H_GAP),
        y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        layer: l,
        isJoin,
      };
      nodeLayouts.push(layout);
      placed.set(id, layout);
    });
  }

  const edgeLayouts: StageDagEdgeLayout[] = stageEdgePairs.map(({ fromId, toId }) => {
    const from = placed.get(fromId)!;
    const to = placed.get(toId)!;
    const sx = from.x + from.width / 2;
    const sy = from.y + from.height;
    const tx = to.x + to.width / 2;
    const ty = to.y;
    const midY = (sy + ty) / 2;
    return {
      fromId,
      toId,
      pathD: `M ${sx} ${sy} C ${sx} ${midY}, ${tx} ${midY}, ${tx} ${ty}`,
    };
  });

  return {
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    nodes: nodeLayouts,
    edges: edgeLayouts,
  };
}

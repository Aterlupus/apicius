import type { RecipeEdge, RecipeNode } from "@/types";

/** A stage that receives ≥2 stage predecessors (parallel branch join). */
export interface ParallelJoin {
  stageId: number;
  /** Distinct stage nodes that converge here, in service edge order. */
  branchStages: RecipeNode[];
}

export interface JoinCueBranch {
  label: string;
  labelX: number;
  labelY: number;
  textAnchor: "start" | "middle" | "end";
  pathD: string;
}

/** ViewBox layout for a converging-branch SVG cue. */
export interface JoinCueLayout {
  viewBox: string;
  width: number;
  height: number;
  branches: JoinCueBranch[];
  joinX: number;
  joinY: number;
}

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

/** SSR layout for an inline converging-path SVG (2+ branch labels). */
export function layoutParallelJoinCue(branchLabels: string[]): JoinCueLayout {
  const n = Math.max(branchLabels.length, 2);
  const width = Math.max(280, n * 120);
  /** Room for branch labels, curves, join dot, and target-stage caption. */
  const height = 88;
  const pad = 28;
  const span = width - pad * 2;
  const topY = 22;
  const joinX = width / 2;
  const joinY = 62;

  const branches: JoinCueBranch[] = branchLabels.map((label, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const x = pad + t * span;
    let textAnchor: JoinCueBranch["textAnchor"] = "middle";
    if (i === 0) textAnchor = "start";
    else if (i === n - 1) textAnchor = "end";

    const midY = (topY + joinY) / 2 + 4;
    const pathD = `M ${x} ${topY + 6} C ${x} ${midY}, ${joinX} ${midY}, ${joinX} ${joinY}`;

    return {
      label,
      labelX: x,
      labelY: 14,
      textAnchor,
      pathD,
    };
  });

  return {
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    branches,
    joinX,
    joinY,
  };
}

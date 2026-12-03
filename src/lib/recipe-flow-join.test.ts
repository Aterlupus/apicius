import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { RecipeEdge, RecipeNode } from "../types.ts";
import { findParallelJoins, layoutStageDag } from "./recipe-flow-join.ts";

function stage(id: number, label: string, position: number): RecipeNode {
  return { id, type: "stage", label, amount: null, unit: null, note: null, position };
}

function ingredient(id: number, label: string, position: number): RecipeNode {
  return { id, type: "ingredient", label, amount: 1, unit: "pc", note: null, position };
}

function edge(id: number, fromNodeId: number, toNodeId: number, position: number): RecipeEdge {
  return { id, fromNodeId, toNodeId, label: `e${id}`, tools: [], skills: [], position };
}

void describe("findParallelJoins", () => {
  void test("ignores ingredient-only multi-in", () => {
    const nodes = [
      ingredient(1, "Eggs", 0),
      ingredient(2, "Salt", 1),
      stage(3, "Whisked", 2),
    ];
    const edges = [edge(1, 1, 3, 0), edge(2, 2, 3, 1)];
    assert.equal(findParallelJoins(nodes, edges).length, 0);
  });
});

void describe("layoutStageDag", () => {
  void test("returns null without stage→stage edges", () => {
    const nodes = [ingredient(1, "Eggs", 0), stage(2, "Cooked", 1)];
    const edges = [edge(1, 1, 2, 0)];
    assert.equal(layoutStageDag(nodes, edges), null);
  });

  void test("lays out a simple 2→1 parallel join", () => {
    const nodes = [
      stage(1, "Cooked pasta", 0),
      stage(2, "Tomato sauce", 1),
      stage(3, "Plated pasta", 2),
    ];
    const edges = [edge(1, 1, 3, 0), edge(2, 2, 3, 1)];
    const layout = layoutStageDag(nodes, edges);
    assert.ok(layout);
    assert.equal(layout.nodes.length, 3);
    assert.equal(layout.edges.length, 2);

    const plated = layout.nodes.find((n) => n.id === 3);
    assert.ok(plated);
    assert.equal(plated.isJoin, true);
    assert.equal(plated.layer, 1);

    const sources = layout.nodes.filter((n) => n.layer === 0);
    assert.equal(sources.length, 2);
    assert.deepEqual(
      layout.edges.map((e) => [e.fromId, e.toId]).toSorted(),
      [
        [1, 3],
        [2, 3],
      ],
    );
  });

  void test("keeps nested join as one cumulative DAG (mash feeds plate)", () => {
    // boiled + garlic butter → mashed; roasted + mashed + broccoli + gravy → plated
    const nodes = [
      stage(10, "Seasoned roast", 10),
      stage(11, "Roasted beef", 11),
      stage(12, "Boiled potatoes", 12),
      stage(13, "Garlic butter", 13),
      stage(14, "Mashed potatoes", 14),
      stage(15, "Blanched broccoli", 15),
      stage(16, "Garlic broccoli", 16),
      stage(17, "Pan gravy", 17),
      stage(18, "Plated roast", 18),
    ];
    const edges = [
      edge(1, 10, 11, 0),
      edge(2, 12, 14, 1),
      edge(3, 13, 14, 2),
      edge(4, 15, 16, 3),
      edge(5, 11, 18, 4),
      edge(6, 14, 18, 5),
      edge(7, 16, 18, 6),
      edge(8, 17, 18, 7),
    ];

    const joins = findParallelJoins(nodes, edges);
    assert.equal(joins.length, 2);
    assert.deepEqual(
      joins.map((j) => j.stageId).toSorted((a, b) => a - b),
      [14, 18],
    );

    const layout = layoutStageDag(nodes, edges);
    assert.ok(layout);
    assert.equal(layout.nodes.length, 9);
    assert.equal(layout.edges.length, 8);

    const mashed = layout.nodes.find((n) => n.id === 14);
    const plated = layout.nodes.find((n) => n.id === 18);
    assert.ok(mashed);
    assert.ok(plated);
    assert.equal(mashed.isJoin, true);
    assert.equal(plated.isJoin, true);
    assert.ok(mashed.layer < plated.layer);
    assert.ok(layout.edges.some((e) => e.fromId === 14 && e.toId === 18));
  });
});

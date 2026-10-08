import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { RecipeEdge, RecipeNode } from "../../types.ts";
import { deriveInventories } from "./derive-inventories.ts";

const fixtureNodes: RecipeNode[] = [
  {
    id: 1,
    type: "ingredient",
    label: "eggs",
    amount: 2,
    unit: "pcs",
    note: "room temp",
    position: 2,
  },
  {
    id: 2,
    type: "stage",
    label: "batter ready",
    amount: null,
    unit: null,
    note: null,
    position: 1,
  },
  {
    id: 3,
    type: "ingredient",
    label: "flour",
    amount: 120,
    unit: "g",
    note: null,
    position: 0,
  },
  {
    id: 4,
    type: "ingredient",
    label: "milk",
    amount: null,
    unit: null,
    note: "optional splash",
    position: 3,
  },
];

const fixtureEdges: RecipeEdge[] = [
  {
    id: 10,
    fromNodeId: 3,
    toNodeId: 2,
    label: "whisk",
    tools: ["bowl", "whisk"],
    skills: ["mixing"],
    position: 0,
  },
  {
    id: 11,
    fromNodeId: 1,
    toNodeId: 2,
    label: "fold",
    tools: ["whisk", "spatula"],
    skills: ["folding", "mixing"],
    position: 1,
  },
  {
    id: 12,
    fromNodeId: 2,
    toNodeId: 4,
    label: "rest",
    tools: [],
    skills: [],
    position: 2,
  },
];

void describe("deriveInventories", () => {
  void test("excludes stage nodes from ingredients and preserves position order", () => {
    const { ingredients } = deriveInventories(fixtureNodes, fixtureEdges);

    assert.deepEqual(
      ingredients.map((item) => item.label),
      ["flour", "eggs", "milk"],
    );
    assert.ok(ingredients.every((item) => item.id !== 2));
    assert.deepEqual(
      ingredients.map((item) => item.position),
      [0, 2, 3],
    );
  });

  void test("copies amount, unit, and note from ingredient nodes", () => {
    const { ingredients } = deriveInventories(fixtureNodes, fixtureEdges);

    assert.deepEqual(ingredients[0], {
      id: 3,
      label: "flour",
      amount: 120,
      unit: "g",
      note: null,
      position: 0,
    });
    assert.deepEqual(ingredients[1], {
      id: 1,
      label: "eggs",
      amount: 2,
      unit: "pcs",
      note: "room temp",
      position: 2,
    });
    assert.deepEqual(ingredients[2], {
      id: 4,
      label: "milk",
      amount: null,
      unit: null,
      note: "optional splash",
      position: 3,
    });
  });

  void test("uniques and sorts tools and skills across edges", () => {
    const { tools, skills } = deriveInventories(fixtureNodes, fixtureEdges);

    assert.deepEqual(tools, ["bowl", "spatula", "whisk"]);
    assert.deepEqual(skills, ["folding", "mixing"]);
  });

  void test("allows empty ingredient, tool, and skill arrays", () => {
    const stageOnly: RecipeNode[] = [
      {
        id: 99,
        type: "stage",
        label: "done",
        amount: null,
        unit: null,
        note: null,
        position: 0,
      },
    ];
    const edgesWithoutAttrs: RecipeEdge[] = [
      {
        id: 1,
        fromNodeId: 99,
        toNodeId: 99,
        label: "wait",
        tools: [],
        skills: [],
        position: 0,
      },
    ];

    assert.deepEqual(deriveInventories(stageOnly, edgesWithoutAttrs), {
      ingredients: [],
      tools: [],
      skills: [],
    });
    assert.deepEqual(deriveInventories([], []), {
      ingredients: [],
      tools: [],
      skills: [],
    });
  });
});

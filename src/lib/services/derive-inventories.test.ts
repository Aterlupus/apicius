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

/** Hand-transcribed from `supabase/seed.sql` scrambled-eggs (synthetic ids). */
const scrambledEggsNodes: RecipeNode[] = [
  {
    id: 101,
    type: "ingredient",
    label: "Eggs",
    amount: 3,
    unit: "pcs",
    note: "Room temperature if possible",
    position: 0,
  },
  {
    id: 102,
    type: "ingredient",
    label: "Butter",
    amount: 15,
    unit: "g",
    note: null,
    position: 1,
  },
  {
    id: 103,
    type: "ingredient",
    label: "Salt",
    amount: 1,
    unit: "pinch",
    note: null,
    position: 2,
  },
  {
    id: 104,
    type: "stage",
    label: "Whisked eggs",
    amount: null,
    unit: null,
    note: null,
    position: 3,
  },
  {
    id: 105,
    type: "stage",
    label: "Cooked eggs",
    amount: null,
    unit: null,
    note: "Soft curds, slightly glossy",
    position: 4,
  },
  {
    id: 106,
    type: "stage",
    label: "Plated eggs",
    amount: null,
    unit: null,
    note: null,
    position: 5,
  },
];

const scrambledEggsEdges: RecipeEdge[] = [
  {
    id: 201,
    fromNodeId: 101,
    toNodeId: 104,
    label: "Crack and whisk",
    tools: ["bowl", "whisk"],
    skills: ["whisk"],
    position: 0,
  },
  {
    id: 202,
    fromNodeId: 102,
    toNodeId: 105,
    label: "Melt in pan",
    tools: ["nonstick pan"],
    skills: [],
    position: 1,
  },
  {
    id: 203,
    fromNodeId: 103,
    toNodeId: 104,
    label: "Season",
    tools: [],
    skills: [],
    position: 2,
  },
  {
    id: 204,
    fromNodeId: 104,
    toNodeId: 105,
    label: "Soft scramble",
    tools: ["spatula"],
    skills: ["scramble"],
    position: 3,
  },
  {
    id: 205,
    fromNodeId: 105,
    toNodeId: 106,
    label: "Plate",
    tools: ["plate"],
    skills: [],
    position: 4,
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

  void test("scrambled-eggs seed shape matches independent inventory oracle", () => {
    const { ingredients, tools, skills } = deriveInventories(scrambledEggsNodes, scrambledEggsEdges);

    assert.deepEqual(ingredients, [
      {
        id: 101,
        label: "Eggs",
        amount: 3,
        unit: "pcs",
        note: "Room temperature if possible",
        position: 0,
      },
      {
        id: 102,
        label: "Butter",
        amount: 15,
        unit: "g",
        note: null,
        position: 1,
      },
      {
        id: 103,
        label: "Salt",
        amount: 1,
        unit: "pinch",
        note: null,
        position: 2,
      },
    ]);
    assert.deepEqual(tools, ["bowl", "nonstick pan", "plate", "spatula", "whisk"]);
    assert.deepEqual(skills, ["scramble", "whisk"]);
  });
});

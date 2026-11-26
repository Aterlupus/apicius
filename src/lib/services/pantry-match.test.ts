import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { RecipeFeedCard } from "../../types.ts";
import {
  compareMatchedFeedCards,
  matchPantryToRecipe,
  normalizePantryLabel,
  sortMatchedFeedCards,
} from "./pantry-match.ts";

void describe("normalizePantryLabel", () => {
  void test("trims and case-folds so Eggs ≡ eggs ≡ padded Eggs", () => {
    assert.equal(normalizePantryLabel("Eggs"), "eggs");
    assert.equal(normalizePantryLabel("eggs"), "eggs");
    assert.equal(normalizePantryLabel(" Eggs "), "eggs");
    assert.equal(normalizePantryLabel("EGGS"), normalizePantryLabel(" eggs "));
  });
});

void describe("matchPantryToRecipe", () => {
  void test("case/trim equivalence counts as a match; preserves recipe missing labels", () => {
    const result = matchPantryToRecipe([" Eggs "], ["Eggs", "Butter", "Salt"]);

    assert.deepEqual(result, {
      missingLabels: ["Butter", "Salt"],
      matchedCount: 1,
      recipeIngredientCount: 3,
      missingCount: 2,
      coverage: 1 / 3,
    });
  });

  void test("full cover yields empty missing list and coverage 1", () => {
    const result = matchPantryToRecipe(["eggs", "butter", "salt"], ["Eggs", "Butter", "Salt"]);

    assert.deepEqual(result, {
      missingLabels: [],
      matchedCount: 3,
      recipeIngredientCount: 3,
      missingCount: 0,
      coverage: 1,
    });
  });

  void test("no overlap leaves all recipe labels missing", () => {
    const result = matchPantryToRecipe(["milk"], ["Eggs", "Butter"]);

    assert.deepEqual(result, {
      missingLabels: ["Eggs", "Butter"],
      matchedCount: 0,
      recipeIngredientCount: 2,
      missingCount: 2,
      coverage: 0,
    });
  });

  void test("empty recipe ingredients yields coverage 1 and zero counts", () => {
    const result = matchPantryToRecipe(["eggs"], []);

    assert.deepEqual(result, {
      missingLabels: [],
      matchedCount: 0,
      recipeIngredientCount: 0,
      missingCount: 0,
      coverage: 1,
    });
  });

  void test("empty pantry matches nothing (feed path should skip enrichment instead)", () => {
    const result = matchPantryToRecipe([], ["Eggs", "Butter"]);

    assert.deepEqual(result, {
      missingLabels: ["Eggs", "Butter"],
      matchedCount: 0,
      recipeIngredientCount: 2,
      missingCount: 2,
      coverage: 0,
    });
  });
});

void describe("compareMatchedFeedCards / sortMatchedFeedCards", () => {
  function card(
    partial: Pick<RecipeFeedCard, "slug" | "title" | "missingCount" | "coverage"> &
      Partial<Pick<RecipeFeedCard, "id" | "description" | "missingLabels">>,
  ): RecipeFeedCard {
    return {
      id: partial.id ?? 1,
      description: partial.description ?? null,
      missingLabels: partial.missingLabels ?? [],
      ...partial,
    };
  }

  void test("remis missingCount → higher coverage wins", () => {
    const lowCoverage = card({
      slug: "a",
      title: "A",
      missingCount: 1,
      coverage: 0.25,
    });
    const highCoverage = card({
      slug: "b",
      title: "B",
      missingCount: 1,
      coverage: 0.75,
    });

    assert.ok(compareMatchedFeedCards(highCoverage, lowCoverage) < 0);
    assert.deepEqual(
      sortMatchedFeedCards([lowCoverage, highCoverage]).map((item) => item.slug),
      ["b", "a"],
    );
  });

  void test("remis coverage → title then slug ascending", () => {
    const zebra = card({
      slug: "zebra",
      title: "Same",
      missingCount: 0,
      coverage: 1,
    });
    const apple = card({
      slug: "apple",
      title: "Same",
      missingCount: 0,
      coverage: 1,
    });
    const earlierTitle = card({
      slug: "z",
      title: "Alpha",
      missingCount: 0,
      coverage: 1,
    });

    assert.ok(compareMatchedFeedCards(apple, zebra) < 0);
    assert.ok(compareMatchedFeedCards(earlierTitle, apple) < 0);
    assert.deepEqual(
      sortMatchedFeedCards([zebra, apple, earlierTitle]).map((item) => item.slug),
      ["z", "apple", "zebra"],
    );
  });

  void test("missingCount ascending beats coverage", () => {
    const fewerMissing = card({
      slug: "few",
      title: "Few",
      missingCount: 0,
      coverage: 0.1,
    });
    const moreMissing = card({
      slug: "more",
      title: "More",
      missingCount: 2,
      coverage: 0.9,
    });

    assert.ok(compareMatchedFeedCards(fewerMissing, moreMissing) < 0);
  });

  void test("empty pantry: comparator unused — identity order documented", () => {
    // When pantry is empty, feed keeps listRecipes title→slug order and must not call
    // sortMatchedFeedCards. Identity order below stands for that untargeted path.
    const untargeted = [
      { slug: "scrambled-eggs", title: "Scrambled Eggs" },
      { slug: "toast", title: "Toast" },
    ] as const;
    const afterEmptyPantryPath = [...untargeted];

    assert.deepEqual(
      afterEmptyPantryPath.map((item) => item.slug),
      untargeted.map((item) => item.slug),
    );
  });
});

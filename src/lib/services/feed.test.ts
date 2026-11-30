import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { FEED_PAGE_SIZE, paginateFeed } from "./feed-page.ts";

void describe("paginateFeed", () => {
  void test("returns first page and hasMore when catalog exceeds page size", () => {
    const items = Array.from({ length: 15 }, (_, i) => i);
    const page = paginateFeed(items, 0, FEED_PAGE_SIZE);
    assert.equal(page.page.length, FEED_PAGE_SIZE);
    assert.deepEqual(page.page, [0, 1, 2, 3, 4, 5]);
    assert.equal(page.total, 15);
    assert.equal(page.hasMore, true);
  });

  void test("returns hasMore false on the last page", () => {
    const items = Array.from({ length: 15 }, (_, i) => i);
    const page = paginateFeed(items, 12, FEED_PAGE_SIZE);
    assert.deepEqual(page.page, [12, 13, 14]);
    assert.equal(page.hasMore, false);
  });

  void test("clamps negative offset", () => {
    const page = paginateFeed(["a", "b"], -3, 1);
    assert.deepEqual(page.page, ["a"]);
    assert.equal(page.hasMore, true);
  });
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { score, byBest, stars } from "../src/vaultrank.ts";

test("good ratings lift a file, bad ratings sink it", () => {
  assert.ok(score({ votes: 2, rating: 4.8, ratings: 5 }) > score({ votes: 6 }));
  assert.ok(score({ votes: 6, rating: 1.2, ratings: 5 }) < score({ votes: 2 }));
});

test("verified badge and verified raters break ties", () => {
  assert.ok(score({ votes: 3, verified: true }) > score({ votes: 3 }));
  assert.ok(score({ votes: 3, rating: 4, ratings: 2, verified_ratings: 2 }) > score({ votes: 3, rating: 4, ratings: 2 }));
});

test("byBest sorts best first, newest on ties; stars formats the average", () => {
  const list = [{ votes: 1, created_at: "2026-01-01" }, { votes: 1, created_at: "2026-06-01" }, { votes: 5, created_at: "2025-01-01" }];
  assert.deepEqual(list.sort(byBest).map((r) => r.created_at), ["2025-01-01", "2026-06-01", "2026-01-01"]);
  assert.equal(stars({ rating: "4.25", ratings: 3 }), "4.3");
  assert.equal(stars({ rating: null, ratings: 0 }), "");
});

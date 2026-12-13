import test from "node:test";
import assert from "node:assert/strict";
import { FEEDBACK_CATEGORIES, validateFeedbackInput } from "./feedback.js";

test("feedback categories are present and unique", () => {
  assert.equal(new Set(FEEDBACK_CATEGORIES).size, FEEDBACK_CATEGORIES.length);
  assert.ok(FEEDBACK_CATEGORIES.includes("その他・文句"));
});

test("valid feedback is accepted", () => {
  assert.equal(validateFeedbackInput("不具合・バグ", "STL機体だけ滑りすぎる"), null);
});

test("unknown category is rejected", () => {
  assert.match(validateFeedbackInput("random", "問題です"), /種類/);
});

test("empty or too short message is rejected", () => {
  assert.match(validateFeedbackInput("AI・対戦", "  "), /3文字/);
});

test("message over 4000 characters is rejected", () => {
  assert.match(validateFeedbackInput("改善案・要望", "あ".repeat(4001)), /4,000文字/);
});

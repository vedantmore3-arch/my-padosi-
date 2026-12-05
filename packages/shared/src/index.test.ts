import assert from "node:assert/strict";
import test from "node:test";
import { keywordsFromQuery, parseIntent } from "./index.js";

test("recognizes Hindi and Hinglish requests without taking actions", () => {
  assert.deepEqual(parseIntent("Mujhe kal scientific calculator chahiye."), {
    kind: "search",
    query: "Mujhe kal scientific calculator chahiye.",
  });
  assert.equal(parseIntent("Mere paas drill hai, rent pe dena chahta hoon").kind, "offer");
  assert.equal(parseIntent("I want to play badminton on Monday").kind, "activity");
});

test("extracts useful search keywords", () => {
  assert.deepEqual(keywordsFromQuery("Mujhe kal scientific calculator chahiye"), [
    "scientific",
    "calculator",
  ]);
});

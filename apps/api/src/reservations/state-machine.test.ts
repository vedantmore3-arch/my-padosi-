import assert from "node:assert/strict";
import test from "node:test";
import { canTransitionReservation } from "./state-machine.js";

test("allows only actor-authorized reservation lifecycle transitions", () => {
  assert.equal(canTransitionReservation("REQUESTED", "ACCEPTED", "owner"), true);
  assert.equal(canTransitionReservation("REQUESTED", "ACCEPTED", "borrower"), false);
  assert.equal(canTransitionReservation("ACCEPTED", "CONFIRMED", "borrower"), true);
  assert.equal(canTransitionReservation("ACCEPTED", "CONFIRMED", "owner"), false);
  assert.equal(canTransitionReservation("CONFIRMED", "PICKUP_SCHEDULED", "borrower"), true);
  assert.equal(canTransitionReservation("ACCEPTED", "ACTIVE", "owner"), false);
  assert.equal(canTransitionReservation("ACTIVE", "COMPLETED", "owner"), false);
  assert.equal(canTransitionReservation("RETURN_REQUESTED", "COMPLETED", "owner"), true);
});

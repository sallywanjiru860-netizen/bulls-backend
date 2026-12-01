import assert from "node:assert/strict";
import test from "node:test";
import { calculateOrderAmounts } from "./pricing.js";

test("adds delivery fee unless the basket reaches the free-delivery threshold", () => {
  assert.deepEqual(
    calculateOrderAmounts({
      subtotalKes: 2_500,
      fulfillmentMethod: "delivery",
      deliveryFeeKes: 250,
      freeDeliveryFromKes: 3_000,
    }),
    { subtotalKes: 2_500, deliveryFeeKes: 250, totalKes: 2_750 },
  );
  assert.deepEqual(
    calculateOrderAmounts({
      subtotalKes: 3_000,
      fulfillmentMethod: "delivery",
      deliveryFeeKes: 250,
      freeDeliveryFromKes: 3_000,
    }),
    { subtotalKes: 3_000, deliveryFeeKes: 0, totalKes: 3_000 },
  );
});

test("pickup orders do not add a delivery fee", () => {
  assert.deepEqual(
    calculateOrderAmounts({
      subtotalKes: 800,
      fulfillmentMethod: "pickup",
      deliveryFeeKes: 250,
    }),
    { subtotalKes: 800, deliveryFeeKes: 0, totalKes: 800 },
  );
});

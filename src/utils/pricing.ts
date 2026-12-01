export function calculateOrderAmounts(input: {
  subtotalKes: number;
  fulfillmentMethod: "delivery" | "pickup";
  deliveryFeeKes: number;
  freeDeliveryFromKes?: number | null;
}) {
  const qualifiesForFreeDelivery =
    input.freeDeliveryFromKes != null &&
    input.subtotalKes >= input.freeDeliveryFromKes;
  const deliveryFeeKes =
    input.fulfillmentMethod === "pickup" || qualifiesForFreeDelivery
      ? 0
      : input.deliveryFeeKes;
  return {
    subtotalKes: input.subtotalKes,
    deliveryFeeKes,
    totalKes: input.subtotalKes + deliveryFeeKes,
  };
}

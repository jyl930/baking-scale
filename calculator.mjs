export const eggTart = {
  id: "egg-tart",
  name: "에그타르트 필링",
  count: 18,
  ingredients: [
    { id: "milk", name: "우유", grams: 130 },
    { id: "cream", name: "생크림", grams: 230 },
    { id: "sugar", name: "설탕", grams: 75 },
    { id: "starch", name: "옥수수 전분", grams: 3 },
    { id: "yolk", name: "노른자", grams: 75 },
    { id: "vanilla", name: "바닐라페이스트", grams: 4 },
  ],
};

export function positiveNumber(raw) {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function positiveCount(raw) {
  const value = positiveNumber(raw);
  return Number.isSafeInteger(value) ? value : null;
}

function roundFloatingPoint(value) {
  const nearestInteger = Math.round(value);
  const tolerance = Math.abs(value) * Number.EPSILON * 4;
  return Math.abs(value - nearestInteger) <= tolerance ? nearestInteger : value;
}

function ceilTenth(value) {
  return Math.ceil(roundFloatingPoint(value * 10)) / 10;
}

export function scaleRecipe(recipe, multiplier) {
  if (!Number.isFinite(multiplier) || multiplier < 0) return null;
  const amounts = recipe.ingredients.map(({ grams }) => grams == null ? null : grams * multiplier);
  if (amounts.some((amount) => amount !== null && !Number.isFinite(amount))) return null;
  return { multiplier, amounts };
}

export function calculate(recipe, referenceId, available, target, yieldPerBatch = recipe.count) {
  const referenceIndex = recipe.ingredients.findIndex((ingredient) => ingredient.id === referenceId);
  if (referenceIndex === -1 || !Number.isFinite(available) || available < 0) return null;

  const reference = recipe.ingredients[referenceIndex];
  if (!Number.isFinite(reference.grams) || reference.grams <= 0) return null;
  const result = scaleRecipe(recipe, available / reference.grams);
  if (!result) return null;
  result.amounts[referenceIndex] = available;
  const equivalent = yieldPerBatch ? roundFloatingPoint(yieldPerBatch * result.multiplier) : null;
  const count = equivalent === null ? null : Math.floor(equivalent);
  if (count !== null && !Number.isSafeInteger(count)) return null;

  let goal = null;
  if (yieldPerBatch && positiveCount(target)) {
    const amount = reference.grams * (target / yieldPerBatch);
    const required = ceilTenth(amount);
    const difference = amount - available;
    const tolerance = amount * Number.EPSILON * 4;
    const shortage = difference > tolerance ? ceilTenth(difference) : 0;
    if (Number.isFinite(required) && Number.isFinite(shortage)) {
      goal = { required, shortage, reached: shortage === 0 };
    }
  }
  return { ...result, equivalent, count, goal };
}

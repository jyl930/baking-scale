// Level spoon estimates from the King Arthur Baking Ingredient Weight Chart.
const spoonWeights = [
  [4, ["베이킹파우더", "bakingpowder"]],
  [6, ["베이킹소다", "bakingsoda"]],
  [14 / 3, ["바닐라익스트랙", "바닐라익스트랙트", "바닐라추출액", "vanillaextract"]],
  [28 / 12, ["옥수수전분", "cornstarch"]],
  [198 / 48, ["설탕", "백설탕", "흰설탕", "granulatedsugar", "whitesugar"]],
  [6, ["정제소금", "tablesalt"]],
  [7, ["꿀", "벌꿀", "honey"]],
  [3, ["인스턴트이스트", "인스턴트드라이이스트", "instantyeast"]],
  [120 / 48, ["중력분", "allpurposeflour"]],
  [227 / 48, ["생크림", "heavycream", "whippingcream"]],
];

const fractionGlyphs = {
  "¼": "1/4", "½": "1/2", "¾": "3/4",
  "⅓": "1/3", "⅔": "2/3", "⅛": "1/8",
};

export function quantityNumber(raw) {
  const value = String(raw ?? "").trim().replace(/[¼½¾⅓⅔⅛]/g, (glyph) => " " + fractionGlyphs[glyph]).trim();
  if (!value) return null;

  const fraction = value.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  let number;
  if (fraction) {
    const [, whole, numerator, denominator] = fraction;
    number = Number(whole ?? 0) + Number(numerator) / Number(denominator);
  } else if (/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) {
    number = Number(value);
  }
  return Number.isFinite(number) ? number : null;
}

export function defaultSpoonWeight(name) {
  const key = name.toLowerCase().replace(/[\s-]/g, "");
  return spoonWeights.find(([, aliases]) => aliases.includes(key))?.[0] ?? null;
}

export function spoonWeight(ingredient) {
  return ingredient.gramsPerTsp ?? defaultSpoonWeight(ingredient.name);
}

export function inGrams(quantity, unit, ingredient) {
  if (quantity === null) return null;
  if (unit === "g") return quantity;
  if (unit !== "tsp" && unit !== "tbsp") return null;
  const perTsp = spoonWeight(ingredient);
  if (perTsp === null) return null;
  const converted = quantity * (unit === "tbsp" ? perTsp * 3 : perTsp);
  return Number.isFinite(converted) ? converted : null;
}

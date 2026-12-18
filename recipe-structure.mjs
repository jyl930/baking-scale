export function recipeSteps(recipe) {
  return (recipe.steps ?? []).map((step, index) =>
    typeof step === "string" ? { id: "legacy-step-" + index, text: step, groupId: "" } : step
  );
}

export function groupedItems(groups, items, sharedPosition = 0) {
  const named = groups.map((group) => ({ name: group.name, items: [] }));
  const namedById = new Map(groups.map(({ id }, index) => [id, named[index]]));
  const shared = { name: "", items: [] };
  for (const item of items) {
    (namedById.get(item.groupId) ?? shared).items.push(item);
  }
  if (named.some((group) => group.items.length)) shared.name = "공통";
  named.splice(sharedPosition, 0, shared);
  return named.filter((group) => group.items.length);
}

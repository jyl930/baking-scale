import { calculate, eggTart, positiveCount, positiveNumber, scaleRecipe } from "./calculator.mjs?v=12";
import { defaultSpoonWeight, inGrams, quantityNumber, spoonWeight } from "./measurements.mjs?v=3";

import { panCapacity, pansPerBatch } from "./pans.mjs";
import { setupReordering } from "./reorder.mjs?v=9";
import { groupedItems, recipeSteps } from "./recipe-structure.mjs?v=9";

import { breadRecipes } from "./bread-recipes.mjs";
import { eggTartNotebookSteps, notebookRecipes } from "./notebook-recipes.mjs";
import { createStageTimers, iphoneTimerURL, stageActions, timerMinutes } from "./stage-timers.mjs?v=12";

const storageKey = "baking-recipe-scale-v1";
const el = (id) => document.getElementById(id);
const recipeSelect = el("recipe");
const ingredientSelect = el("reference");
const weightInput = el("available");
const weightUnit = el("available-unit");
const targetInput = el("target");
const dialog = el("recipe-dialog");
const form = el("recipe-form");
const editorRows = el("ingredient-fields");
const stepFields = el("step-fields");
const groupFields = el("group-fields");
const groupsEditor = el("group-editor");
const resetSteps = el("reset-steps");
const groupOrder = setupReordering(groupFields, "묶음", refreshGroupFields);
const ingredientOrder = setupReordering(editorRows, "재료");
const stepOrder = setupReordering(stepFields, "단계");
let nextStepField = 0;
const recipeError = el("recipe-error");
const formatCount = new Intl.NumberFormat("ko-KR");
const formatWeight = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });
const formatFineWeight = new Intl.NumberFormat("ko-KR", { maximumSignificantDigits: 3 });
const formatRatio = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 3 });
const formatOriginal = new Intl.NumberFormat("ko-KR", { maximumSignificantDigits: 15 });

function grams(value) {
  return (value < 0.1 ? formatFineWeight : formatWeight).format(value);
}

function restoreState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved?.recipes) && saved.recipes.length && saved.settings) return saved;
  } catch {
    // The calculator remains usable when browser storage is unavailable.
  }
  return { recipes: [eggTart], activeId: eggTart.id, settings: {} };
}

const state = restoreState();
if (!state.notebookImported) {
  const eggTartRecipe = state.recipes.find((recipe) => recipe.id === eggTart.id);
  if (eggTartRecipe && !eggTartRecipe.steps?.length) eggTartRecipe.steps = eggTartNotebookSteps;
  for (const preset of [...breadRecipes, ...notebookRecipes]) {
    if (!state.recipes.some((recipe) => recipe.id === preset.id)) state.recipes.push(preset);
  }
  state.notebookImported = true;
  persist();
}

const stageTimers = createStageTimers(state, persist);
const iphoneTimerMode = el("iphone-timer-enabled");
iphoneTimerMode.checked = Boolean(state.iphoneTimerEnabled);
el("test-iphone-timer").href = iphoneTimerURL(10);
iphoneTimerMode.addEventListener("change", () => {
  state.iphoneTimerEnabled = iphoneTimerMode.checked;
  updateTimerNote();
  persist();
});
state.pans ??= [];
const panDialog = el("pan-dialog");
const panForm = el("pan-form");
const targetPan = el("target-pan");
const panMode = el("pan-mode");
const recipePan = el("recipe-pan");
const panShape = el("pan-shape");
const panDimensions = [...panForm.querySelectorAll("[data-pan-dimension]")];
const dimensionsByShape = {
  rectangle: ["length", "width", "height"],
  round: ["diameter", "height"],
  capacity: ["capacity"],
};
let panDestination;
let editingPan;
let saveFailure = "";
let editingId = null;
let dialogTrigger = null;
const unitLabels = { g: "g", tsp: "티스푼", tbsp: "테이블스푼" };

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function currentRecipe() {
  return state.recipes.find((recipe) => recipe.id === state.activeId) ?? state.recipes[0];
}

function referenceIngredients(recipe) {
  return recipe.ingredients.filter((ingredient) => ingredient.grams > 0);
}

function currentSettings(recipe) {
  const references = referenceIngredients(recipe);
  state.settings[recipe.id] ??= recipe.id === eggTart.id
    ? { reference: "yolk", stock: { yolk: { quantity: "100", unit: "g" } }, target: "24" }
    : { reference: references[0].id, stock: {}, target: "" };
  const settings = state.settings[recipe.id];
  if (!settings.stock) {
    settings.stock = { [settings.reference]: { quantity: settings.available ?? "", unit: "g" } };
    delete settings.available;
  }
  if (!references.some((ingredient) => ingredient.id === settings.reference)) {
    settings.reference = references[0].id;
  }
  return settings;
}

function panById(id) {
  return state.pans.find((pan) => pan.id === id);
}

function panSize(pan) {
  if (pan.shape === "capacity") return formatOriginal.format(pan.capacity) + " mL";
  if (pan.shape === "round") {
    return "지름 " + formatOriginal.format(pan.diameter) + " × 깊이 " + formatOriginal.format(pan.height) + " cm";
  }
  return [pan.length, pan.width, pan.height].map((value) => formatOriginal.format(value)).join(" × ") + " cm";
}

function fillPanList(select, selected, optional = false) {
  const options = state.pans.map((pan) => new Option(pan.name + " · " + panSize(pan), pan.id));
  if (optional) options.unshift(new Option("기본 틀 미설정", ""));
  select.replaceChildren(...options);
  select.value = selected ?? "";
}

function panContext(recipe, settings) {
  const base = panById(recipe.basePanId);
  const selected = panById(settings.panId) ?? base;
  const perBatch = pansPerBatch(recipe.count, base, selected);
  return { base, selected, perBatch, byPan: perBatch !== null && settings.panMode === "pan" };
}

function renderPanControls(recipe, settings) {
  const { base, selected, byPan } = panContext(recipe, settings);
  el("pan-missing").hidden = Boolean(base);
  el("pan-controls").hidden = !base;
  el("ingredient-controls").hidden = byPan;
  if (!base) return;
  fillPanList(targetPan, selected.id);
  panMode.value = byPan ? "pan" : "ingredient";
  el("pan-baseline").textContent = "기본 틀 · " + base.name + " (" + panSize(base) + ") " + formatCount.format(recipe.count) + "개";
}

function recipeChoice(recipe) {
  const row = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "recipe-choice";
  const name = document.createElement("span");
  name.textContent = recipe.name;
  button.append(name);
  if (recipe.count || recipe.batchNote) {
    const count = document.createElement("span");
    count.className = "recipe-count";
    count.textContent = recipe.count ? formatCount.format(recipe.count) + "개 분량" : recipe.batchNote;
    button.append(count);
  }
  button.addEventListener("click", () => {
    state.activeId = recipe.id;
    persist();
    location.hash = "calculator";
  });
  row.append(button);
  return row;
}

function recipeCategory(recipe) {
  return recipe?.category ?? (recipe?.id === eggTart.id ? "pastry" : "");
}

function renderRecipePicker() {
  const sections = [];
  for (const [value, title] of [["pastry", "제과"], ["bread", "제빵"], ["", "내 레시피"]]) {
    const recipes = state.recipes.filter((recipe) => recipeCategory(recipe) === value);
    if (!recipes.length) continue;
    const section = document.createElement("section");
    section.className = "recipe-category-section";
    const heading = document.createElement("h2");
    heading.textContent = title;
    const list = document.createElement("ul");
    list.className = "recipe-list";
    list.append(...recipes.map(recipeChoice));
    section.append(heading, list);
    sections.push(section);
  }
  el("recipe-list").replaceChildren(...sections);
}

function showScreen(moveFocus = false) {
  const choosing = location.hash === "#recipes";
  const calculating = location.hash === "#calculator";
  el("home-screen").hidden = choosing || calculating;
  el("app-header").hidden = !choosing && !calculating;
  el("recipe-screen").hidden = !choosing;
  el("calculator-screen").hidden = !calculating;
  if (choosing) renderRecipePicker();
  if (calculating) renderInputs();
  if (moveFocus) {
    window.scrollTo(0, 0);
    const focusId = choosing ? "recipe-heading" : calculating ? "calculator-heading" : "open-recipes";
    el(focusId).focus({ preventScroll: true });
  }
}

function stockAmount(settings, id) {
  return settings.stock[id] ?? { quantity: "", unit: "g" };
}

function fillStockControl(input, unit, amount) {
  input.value = amount.quantity;
  unit.value = amount.unit;
}

function syncReference() {
  const settings = currentSettings(currentRecipe());
  fillStockControl(weightInput, weightUnit, stockAmount(settings, settings.reference));
}

function updateStepProgress() {
  const checks = [...el("method-steps").querySelectorAll('input[type="checkbox"]')];
  const done = checks.filter((checkbox) => checkbox.checked).length;
  el("step-progress").textContent = done + " / " + checks.length + "단계 완료";
  resetSteps.disabled = done === 0;
}

function updateTimerNote() {
  el("timer-screen-note").textContent = state.iphoneTimerEnabled
    ? "시간을 정한 단계는 아이폰 시계 타이머로 시작합니다."
    : "웹 알림음을 들으려면 화면을 켜고 이 페이지를 열어 두세요.";
}

function renderMethod(recipe) {
  const steps = recipeSteps(recipe);
  const settings = currentSettings(recipe);
  el("recipe-method").hidden = !steps.length;
  const hasTimers = steps.some((step) => step.timerKind);
  el("timer-screen-note").hidden = !hasTimers;
  el("timer-lock-options").hidden = !hasTimers;
  updateTimerNote();
  stageTimers.clearWidgets();
  const sections = groupedItems(recipe.groups ?? [], steps, recipe.sharedPosition);
  let stepNumber = 1;
  const blocks = sections.map((section) => {
    const group = document.createElement("div");
    group.className = "method-group";
    if (section.name) {
      const label = document.createElement("h4");
      label.textContent = section.name;
      group.append(label);
    }

    const list = document.createElement("ol");
    list.className = "method-step-list";
    list.setAttribute("role", "list");
    list.start = stepNumber;
    for (const step of section.items) {
      const item = document.createElement("li");
      const label = document.createElement("label");
      label.className = "method-check";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = settings.stepChecks?.[step.id] === step.text;
      const number = document.createElement("span");
      number.className = "method-step-number";
      number.setAttribute("aria-hidden", "true");
      number.textContent = stepNumber + ".";
      const text = document.createElement("span");
      text.className = "method-instruction";
      text.textContent = step.text;
      check.addEventListener("change", () => {
        settings.stepChecks ??= {};
        if (check.checked) settings.stepChecks[step.id] = step.text;
        else delete settings.stepChecks[step.id];
        persist();
        updateStepProgress();
      });
      label.append(number, check, text);
      item.append(label);
      stageTimers.attach(item, step, settings);
      list.append(item);
      stepNumber++;
    }
    group.append(list);
    return group;
  });
  el("method-steps").replaceChildren(...blocks);
  updateStepProgress();
  stageTimers.refresh();
}

resetSteps.addEventListener("click", () => {
  currentSettings(currentRecipe()).stepChecks = {};
  for (const checkbox of el("method-steps").querySelectorAll('input[type="checkbox"]')) {
    checkbox.checked = false;
  }
  persist();
  updateStepProgress();
  el("step-progress").focus();
});

function referenceLabel(recipe, ingredient) {
  const group = recipe.groups?.find(({ id }) => id === ingredient.groupId);
  if (group) return group.name + " · " + ingredient.name;
  const repeats = recipe.ingredients.some((item) => item.id !== ingredient.id && item.name === ingredient.name);
  return repeats ? "공통 · " + ingredient.name : ingredient.name;
}

function renderInputs() {
  const recipe = currentRecipe();
  const settings = currentSettings(recipe);
  recipeSelect.replaceChildren(...state.recipes.map((item) => new Option(item.name, item.id)));
  recipeSelect.value = recipe.id;
  ingredientSelect.replaceChildren(...referenceIngredients(recipe).map((item) => new Option(referenceLabel(recipe, item), item.id)));
  ingredientSelect.value = settings.reference;
  syncReference();
  targetInput.value = settings.target;
  const countNote = recipe.count ? "기본 " + formatCount.format(recipe.count) + "개 분량" : "";
  el("recipe-note").textContent = saveFailure ||
    ([countNote, recipe.batchNote].filter(Boolean).join(" · ") || "기본 완성 개수 미입력");
  el("target-field").hidden = !recipe.count;
  el("yield-summary").hidden = !recipe.count;
  el("pan-options").open = Boolean(panById(recipe.basePanId));
  renderPanControls(recipe, settings);
  renderResults();
  renderMethod(recipe);
}

function measureControl(label, placeholder, style = "") {
  const control = document.createElement("div");
  control.className = "measure-field " + style;
  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "decimal";
  input.placeholder = placeholder;
  input.setAttribute("aria-label", label);

  const selectWrap = document.createElement("div");
  selectWrap.className = "select-wrap";
  const unit = document.createElement("select");
  unit.setAttribute("aria-label", label + " 단위");
  for (const [value, label] of Object.entries(unitLabels)) unit.append(new Option(label, value));
  selectWrap.append(unit);
  control.append(input, selectWrap);
  return { control, input, unit };
}

function stockReading(ingredient, amount) {
  const raw = amount.quantity.trim();
  const quantity = quantityNumber(raw);
  const grams = inGrams(quantity, amount.unit, ingredient);
  let error = "";
  if (amount.unit !== "g" && !spoonWeight(ingredient)) {
    error = "레시피 편집에서 1티스푼의 무게를 입력하세요.";
  } else if (raw && quantity === null) {
    error = "0 이상의 수량을 입력하세요.";
  } else if (raw && grams === null) {
    error = "계산할 수 있는 범위의 양을 입력하세요.";
  }
  return { grams, error };
}

function conversionText(ingredient, amount, gramsValue) {
  if (amount.unit === "g" || !spoonWeight(ingredient)) return "";
  const prefix = gramsValue === null ? "" : "약 " + grams(gramsValue) + " g · ";
  const factor = (amount.unit === "tbsp" ? 3 : 1) * spoonWeight(ingredient);
  return prefix + "1" + unitLabels[amount.unit] + " ≈ " + formatRatio.format(factor) + " g";
}

function updateStock() {
  const settings = currentSettings(currentRecipe());
  settings.stock[settings.reference] = { quantity: weightInput.value, unit: weightUnit.value };
  renderResults();
  persist();
}

function showFieldError(input, output, message) {
  el(output).textContent = message;
  el(output).hidden = !message;
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

function ingredientRow(ingredient, index, active, result) {
  const row = document.createElement("tr");
  const name = document.createElement("th");
  name.scope = "row";
  name.textContent = ingredient.name;
  if (active) {
    row.className = "reference-row";
    const tag = document.createElement("span");
    tag.className = "basis-tag";
    tag.textContent = "기준";
    name.append(" ", tag);
  }
  const original = document.createElement("td");
  original.textContent = ingredient.sourceAmount ?? `${formatOriginal.format(ingredient.grams)} g`;
  if (ingredient.baseUnit && ingredient.baseUnit !== "g") {
    original.textContent = "약 " + grams(ingredient.grams) + " g";
    const spoon = document.createElement("small");
    spoon.className = "original-spoon";
    spoon.textContent = ingredient.baseQuantity + unitLabels[ingredient.baseUnit];
    original.append(spoon);
  }
  const scaled = document.createElement("td");
  scaled.className = "scaled-amount";
  scaled.textContent = result?.amounts[index] != null
    ? `${active ? formatOriginal.format(result.amounts[index]) : grams(result.amounts[index])} g`
    : "—";
  row.append(name, original, scaled);
  return row;
}

function renderResults() {
  const recipe = currentRecipe();
  const settings = currentSettings(recipe);
  const reference = recipe.ingredients.find((ingredient) => ingredient.id === settings.reference);
  const amount = stockAmount(settings, reference.id);
  const reading = stockReading(reference, amount);
  const available = reading.grams;
  const { base, selected, perBatch, byPan } = panContext(recipe, settings);
  const target = recipe.count ? positiveCount(targetInput.value) : null;
  const result = byPan ? scaleRecipe(recipe, 1 / perBatch)
    : calculate(recipe, reference.id, available, target, perBatch ?? recipe.count);
  const count = byPan && result ? 1 : result?.count;
  const goal = result?.goal;
  const multiplier = el("multiplier");
  const badge = el("target-status");
  const yieldNote = el("yield-note");

  el("reference-note").textContent = `기본 배합에서 ${reference.name} ${formatOriginal.format(reference.grams)} g`;
  weightInput.placeholder = amount.unit === "g" ? "예: 100" : "예: 1";
  const conversion = conversionText(reference, amount, available);
  el("weight-conversion").textContent = conversion;
  el("weight-conversion").hidden = !conversion;
  showFieldError(weightInput, "weight-error", reading.error ||
    (available !== null && !result ? "계산할 수 있는 범위의 양을 입력하세요." : ""));
  showFieldError(targetInput, "target-error", recipe.count && (targetInput.validity.badInput || (targetInput.value && !target))
    ? "목표 개수는 1 이상의 정수로 입력하세요." : "");

  multiplier.hidden = !result;
  if (result) {
    const ratio = result.multiplier < 0.001 ? formatFineWeight : formatRatio;
    multiplier.textContent = `${ratio.format(result.multiplier)}배 배합`;
  }
  el("yield-label").textContent = byPan ? "선택한 틀에 맞춘 배합"
    : base ? "선택한 틀로 만들 수 있는 개수" : "기준 재료로 계산한 예상 개수";
  el("yield-value").textContent = Number.isSafeInteger(count) ? formatCount.format(count) : "—";
  badge.hidden = !goal;
  yieldNote.hidden = false;
  if (byPan) {
    yieldNote.textContent = result ? selected.name + " · " + panSize(selected) + " · 1개 분량" : "틀의 크기를 확인하세요.";
  } else if (base && result && result.equivalent > 0 && result.equivalent < 1) {
    const percent = Math.floor(result.equivalent * 100);
    const fraction = percent === 0 ? "1% 미만" : "약 " + percent + "%";
    yieldNote.textContent = selected.name + " 1개 분량의 " + fraction;
    if (goal && !goal.reached) yieldNote.textContent += " · " + reference.name + " " + grams(goal.shortage) + " g 더 필요";
  } else if (goal) {
    badge.textContent = goal.reached ? "기준 재료 충분" : "기준 재료 부족";
    const goalLabel = `목표 ${formatCount.format(target)}개`;
    yieldNote.textContent = goal.reached
      ? `${goalLabel}에 필요한 ${reference.name} ${grams(goal.required)} g`
      : `${goalLabel}까지 ${reference.name} ${grams(goal.shortage)} g 더 필요`;
  } else if (base && result) {
    yieldNote.textContent = selected.name + " · " + panSize(selected);
  } else {
    yieldNote.hidden = Boolean(result);
    yieldNote.textContent = "가지고 있는 양을 입력하면 계산됩니다.";
  }

  const ingredientItems = recipe.ingredients.map((ingredient, index) =>
    ({ ingredient, index, groupId: ingredient.groupId })
  );
  const ingredientRows = groupedItems(recipe.groups ?? [], ingredientItems, recipe.sharedPosition).flatMap((section) => {
    const rows = section.items.map(({ ingredient, index }) =>
      ingredientRow(ingredient, index, !byPan && ingredient.id === reference.id, result)
    );
    if (!section.name) return rows;
    const heading = document.createElement("tr");
    heading.className = "ingredient-group-heading";
    const cell = document.createElement("th");
    cell.colSpan = 3;
    cell.textContent = section.name;
    heading.append(cell);
    return [heading, ...rows];
  });
  el("ingredient-amounts").replaceChildren(...ingredientRows);
  el("result-note").textContent = base
    ? "기본 틀과 선택한 틀을 같은 비율로 채운다고 가정해 계산합니다."
    : recipe.count ? "예상 개수는 1개당 분량이 같다고 가정하고, 소수점 아래를 버려 표시합니다."
      : "기본 배합에 완성 개수를 입력하면 예상 개수도 계산됩니다.";
  if (recipe.ingredients.some((ingredient) => ingredient.sourceAmount)) {
    el("result-note").textContent += " 원문이 개수·부피·범위로 되어 있거나 분량이 없으면 기본 배합에서 확인할 수 있어요.";
  }
  el("result-announcement").textContent = result
    ? `배합 계산 완료.${Number.isSafeInteger(count) ? ` 예상 완성 ${formatCount.format(count)}개.` : ""}`
    : "";
}

recipeSelect.addEventListener("change", () => {
  state.activeId = recipeSelect.value;
  renderInputs();
  persist();
});

ingredientSelect.addEventListener("change", () => {
  currentSettings(currentRecipe()).reference = ingredientSelect.value;
  syncReference();
  renderResults();
  persist();
});

weightInput.addEventListener("input", updateStock);
weightUnit.addEventListener("change", updateStock);
targetInput.addEventListener("input", () => {
  currentSettings(currentRecipe()).target = targetInput.value;
  renderResults();
  persist();
});

function draftGroups() {
  return [...groupFields.querySelectorAll("[data-id]")].map((row) => ({
    id: row.dataset.id,
    name: row.querySelector("input").value.trim(),
  }));
}

function fillDraftGroupSelect(select, groups, selected) {
  select.replaceChildren(new Option("공통", ""), ...groups.map(({ id, name }) =>
    new Option(name || "이름 없는 묶음", id)
  ));
  select.value = groups.some(({ id }) => id === selected) ? selected : "";
  select.parentElement.hidden = !groups.length;
}

function refreshGroupFields() {
  const groups = draftGroups();
  for (const select of form.querySelectorAll(".item-group-select")) {
    fillDraftGroupSelect(select, groups, select.value);
  }
}

function groupSelect(label, groupId) {
  const wrapper = document.createElement("div");
  wrapper.className = "select-wrap item-group-field";
  const select = document.createElement("select");
  select.className = "item-group-select";
  select.setAttribute("aria-label", label);
  wrapper.append(select);
  fillDraftGroupSelect(select, draftGroups(), groupId);
  return wrapper;
}

function addSharedGroup() {
  const row = document.createElement("div");
  row.className = "group-row shared-group-row";
  row.dataset.orderLabel = "공통 묶음";
  const name = document.createElement("span");
  name.className = "shared-group-name";
  name.textContent = "공통";
  row.append(name, groupOrder.controls(row));
  groupFields.append(row);
  groupOrder.refresh();
}

function addGroup(group = {}) {
  const row = document.createElement("div");
  row.className = "group-row";
  row.dataset.id = group.id ?? crypto.randomUUID();
  const name = document.createElement("input");
  name.type = "text";
  name.maxLength = 60;
  name.value = group.name ?? "";
  name.placeholder = "예: 필링";
  name.setAttribute("aria-label", "묶음 이름");
  name.addEventListener("input", refreshGroupFields);

  const remove = document.createElement("button");
  remove.className = "icon-button minus-icon";
  remove.type = "button";
  remove.setAttribute("aria-label", "이 묶음 삭제");
  remove.addEventListener("click", () => {
    row.remove();
    groupOrder.refresh();
    refreshGroupFields();
    el("add-group").focus();
  });

  row.append(name, remove, groupOrder.controls(row));
  groupFields.append(row);
  groupOrder.refresh();
  refreshGroupFields();
  return name;
}

function addEditorRow(ingredient = {}) {
  const row = document.createElement("div");
  row.className = "editor-row";
  row.dataset.id = ingredient.id ?? crypto.randomUUID();

  const name = document.createElement("input");
  name.type = "text";
  name.className = "ingredient-name";
  name.maxLength = 80;
  name.required = true;
  name.placeholder = "재료 이름";
  name.setAttribute("aria-label", "재료 이름");
  name.value = ingredient.name ?? "";

  const { control, input: weight, unit } = measureControl("기본 재료량", "수량");
  weight.className = "ingredient-weight";
  weight.required = true;
  weight.value = ingredient.sourceAmount ?? ingredient.baseQuantity ?? ingredient.grams ?? "";
  unit.classList.add("ingredient-unit");
  unit.append(new Option("원문 분량", "source"));
  unit.value = ingredient.sourceAmount ? "source" : ingredient.baseUnit ?? "g";

  const conversion = document.createElement("details");
  conversion.className = "editor-conversion";
  const summary = document.createElement("summary");
  summary.textContent = "스푼 환산 설정";
  const label = document.createElement("label");
  const customWeight = document.createElement("input");
  customWeight.type = "number";
  customWeight.step = "any";
  customWeight.min = "0";
  customWeight.inputMode = "decimal";
  customWeight.className = "ingredient-factor";
  customWeight.value = ingredient.gramsPerTsp ?? "";
  label.append("1티스푼의 무게 (g)", customWeight);
  const preview = document.createElement("p");
  preview.className = "field-help";

  function updateConversion() {
    const useSource = unit.value === "source";
    weight.inputMode = useSource ? "text" : "decimal";
    weight.placeholder = useSource ? "예: 2개" : unit.value === "g" ? "예: 100" : "예: 1";
    conversion.hidden = useSource;
    if (useSource) return;
    const defaultWeight = defaultSpoonWeight(name.value);
    const entered = positiveNumber(customWeight.value);
    const perTsp = entered ?? defaultWeight;
    customWeight.placeholder = defaultWeight ? formatRatio.format(defaultWeight) : "직접 입력";
    if (unit.value === "g") {
      preview.textContent = perTsp ? "1티스푼 ≈ " + formatRatio.format(perTsp) + " g" : "스푼으로 잰 재료를 환산할 때 사용합니다.";
      return;
    }
    const equivalent = inGrams(quantityNumber(weight.value), unit.value, {
      name: name.value, gramsPerTsp: entered,
    });
    preview.textContent = equivalent !== null
      ? "약 " + grams(equivalent) + " g"
      : perTsp ? "수량을 입력하면 g으로 표시됩니다." : "이 재료의 1티스푼 무게를 입력하세요.";
  }
  name.addEventListener("input", updateConversion);
  weight.addEventListener("input", updateConversion);
  customWeight.addEventListener("input", updateConversion);
  unit.addEventListener("change", () => {
    if (unit.value !== "g") conversion.open = true;
    updateConversion();
  });
  conversion.open = unit.value !== "g";
  conversion.append(summary, label, preview);
  updateConversion();

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "icon-button minus-icon";
  remove.setAttribute("aria-label", "이 재료 삭제");
  remove.addEventListener("click", () => {
    const neighbor = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    updateRemoveButtons();
    ingredientOrder.refresh();
    neighbor?.querySelector("input").focus();
  });

  const footer = document.createElement("div");
  footer.className = "editor-row-footer";
  footer.append(conversion, ingredientOrder.controls(row));

  row.append(name, control, remove, groupSelect("재료 묶음", ingredient.groupId), footer);
  editorRows.append(row);
  updateRemoveButtons();
  ingredientOrder.refresh();
  return name;
}

function updateRemoveButtons() {
  for (const button of editorRows.querySelectorAll(".minus-icon")) {
    button.disabled = editorRows.childElementCount < 3;
  }
}

function stepTimingFields(step) {
  const details = document.createElement("details");
  details.className = "step-timing-options";
  const summary = document.createElement("summary");
  summary.textContent = "시간·온도 설정";
  const fields = document.createElement("div");
  fields.className = "timing-fields";

  const kind = document.createElement("select");
  kind.className = "step-timer-kind";
  kind.append(new Option("타이머 없음", ""));
  for (const [value, [label]] of Object.entries(stageActions)) kind.append(new Option(label, value));
  kind.value = step.timerKind ?? "";
  const kindLabel = document.createElement("label");
  kindLabel.append("타이머 종류", kind);

  const minutes = document.createElement("input");
  minutes.className = "step-timer-minutes";
  minutes.type = "text";
  minutes.inputMode = "decimal";
  minutes.placeholder = "예: 30";
  minutes.value = step.minutes ?? "";
  const minutesLabel = document.createElement("label");
  minutesLabel.append("시간 (분, 선택)", minutes);
  minutesLabel.hidden = !kind.value;
  kind.addEventListener("change", () => { minutesLabel.hidden = !kind.value; });

  const temperature = document.createElement("input");
  temperature.className = "step-temperature";
  temperature.type = "text";
  temperature.maxLength = 60;
  temperature.placeholder = "예: 실온, 26°C";
  temperature.value = step.temperature ?? "";
  const temperatureLabel = document.createElement("label");
  temperatureLabel.append("온도 (선택)", temperature);
  fields.append(kindLabel, minutesLabel, temperatureLabel);
  details.append(summary, fields);
  return details;
}

function addStep(step = {}) {
  const row = document.createElement("div");
  row.className = "step-row";
  row.dataset.id = step.id ?? crypto.randomUUID();
  const header = document.createElement("div");
  header.className = "step-header";
  const label = document.createElement("label");
  label.dataset.orderCaption = "";
  const field = document.createElement("textarea");
  field.id = "step-text-" + nextStepField++;
  field.rows = 2;
  field.placeholder = "예: 실온에 둔 버터와 설탕을 먼저 섞어요.";
  field.value = step.text ?? "";
  label.htmlFor = field.id;

  const actions = document.createElement("div");
  actions.className = "step-actions";
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "icon-button minus-icon";
  remove.setAttribute("aria-label", "이 단계 삭제");
  remove.addEventListener("click", () => {
    const neighbor = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    stepOrder.refresh();
    (neighbor?.querySelector("textarea") ?? el("add-step")).focus();
  });
  actions.append(stepOrder.controls(row), remove);
  header.append(label, actions);
  row.append(header, field, groupSelect("단계 묶음", step.groupId), stepTimingFields(step));
  stepFields.append(row);
  stepOrder.refresh();
  return field;
}

function openEditor(recipe, trigger, showPan = false) {
  editingId = recipe?.id ?? null;
  dialogTrigger = trigger;
  el("dialog-title").textContent = recipe ? "레시피 편집" : "레시피 추가";
  el("recipe-name").value = recipe?.name ?? "";
  el("recipe-category").value = recipeCategory(recipe);
  el("base-count").value = recipe?.count ?? "";
  fillPanList(recipePan, recipe?.basePanId, true);
  el("recipe-pan-options").open = showPan || Boolean(recipe?.basePanId);
  recipeError.hidden = true;
  editorRows.replaceChildren();
  stepFields.replaceChildren();
  groupFields.replaceChildren();
  const groups = [...(recipe?.groups ?? [])];
  groupsEditor.open = groups.length > 0;
  groups.splice(recipe?.sharedPosition ?? 0, 0, null);
  for (const group of groups) {
    if (group) addGroup(group);
    else addSharedGroup();
  }
  for (const ingredient of recipe?.ingredients ?? [{}, {}]) addEditorRow(ingredient);
  const steps = recipe ? recipeSteps(recipe) : [];
  el("method-editor").open = steps.length > 0;
  for (const step of steps) addStep(step);
  dialog.showModal();
  (showPan ? recipePan : el("recipe-name")).focus();
}

el("add-recipe").addEventListener("click", (event) => openEditor(null, event.currentTarget));
el("edit-recipe").addEventListener("click", (event) => openEditor(currentRecipe(), event.currentTarget));
el("add-ingredient").addEventListener("click", () => addEditorRow().focus());
el("add-step").addEventListener("click", () => addStep().focus());
el("add-group").addEventListener("click", () => addGroup().focus());
el("cancel-recipe").addEventListener("click", () => dialog.close());
el("close-dialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => dialogTrigger?.focus());
form.addEventListener("input", () => { recipeError.hidden = true; });

function editorFeedback(message) {
  recipeError.textContent = message;
  recipeError.hidden = false;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = el("recipe-name").value.trim();
  if (!name) {
    editorFeedback("레시피 이름을 입력하세요.");
    el("recipe-name").focus();
    return;
  }
  const count = positiveCount(el("base-count").value);
  if (el("base-count").value && count === null) {
    editorFeedback("기본 완성 개수는 1 이상의 정수로 입력하세요.");
    el("base-count").focus();
    return;
  }
  const groups = draftGroups();
  const groupNames = new Set();
  for (const [index, group] of groups.entries()) {
    const nameKey = group.name.toLocaleLowerCase("ko-KR");
    if (!nameKey || groupNames.has(nameKey)) {
      editorFeedback(!nameKey ? "묶음 이름을 입력하세요." : "이미 사용한 묶음 이름입니다. 다른 이름을 입력하세요.");
      groupsEditor.open = true;
      groupFields.querySelectorAll("[data-id] input")[index].focus();
      return;
    }
    groupNames.add(nameKey);
  }

  const ingredients = [];
  const names = new Set();
  for (const row of editorRows.children) {
    const nameInput = row.querySelector(".ingredient-name");
    const gramsInput = row.querySelector(".ingredient-weight");
    const factorInput = row.querySelector(".ingredient-factor");
    const ingredientName = nameInput.value.trim();
    const quantity = quantityNumber(gramsInput.value);
    const baseUnit = row.querySelector(".ingredient-unit").value;
    const gramsPerTsp = positiveNumber(factorInput.value);
    const groupId = row.querySelector(".item-group-select").value;
    const nameKey = JSON.stringify([groupId, ingredientName.toLocaleLowerCase("ko-KR")]);
    if (!ingredientName || names.has(nameKey)) {
      editorFeedback(ingredientName ? "한 묶음 안에 같은 이름의 재료가 두 번 입력되어 있습니다." : "재료 이름을 입력하세요.");
      nameInput.focus();
      return;
    }
    if (baseUnit === "source" && gramsInput.value.trim()) {
      names.add(nameKey);
      ingredients.push({ id: row.dataset.id, name: ingredientName, grams: null, sourceAmount: gramsInput.value.trim(), groupId });
      continue;
    }
    if (!quantity || baseUnit === "source") {
      editorFeedback(baseUnit === "source" ? "원문 분량을 입력하세요." : "재료 수량은 0보다 커야 합니다.");
      gramsInput.focus();
      return;
    }
    const ingredient = { id: row.dataset.id, name: ingredientName, gramsPerTsp };
    if ((factorInput.value && !gramsPerTsp) || (baseUnit !== "g" && !spoonWeight(ingredient))) {
      editorFeedback(ingredientName + "의 1티스푼 무게를 g으로 입력하세요.");
      row.querySelector("details").open = true;
      factorInput.focus();
      return;
    }
    const ingredientGrams = inGrams(quantity, baseUnit, ingredient);
    if (!ingredientGrams) {
      editorFeedback("계산할 수 있는 범위의 수량을 입력하세요.");
      gramsInput.focus();
      return;
    }
    names.add(nameKey);
    ingredients.push({ ...ingredient, grams: ingredientGrams, baseUnit, baseQuantity: gramsInput.value.trim(), groupId });
  }

  if (!referenceIngredients({ ingredients }).length) {
    editorFeedback("배합을 계산할 수 있도록 g 또는 스푼 단위 재료를 한 가지 이상 입력하세요.");
    return;
  }
  const id = editingId ?? crypto.randomUUID();
  const basePanId = recipePan.value || null;
  const steps = [];
  for (const row of stepFields.children) {
    const text = row.querySelector("textarea").value.trim();
    if (!text) continue;
    const timerKind = row.querySelector(".step-timer-kind").value;
    const minuteField = row.querySelector(".step-timer-minutes");
    const minutes = timerKind ? timerMinutes(minuteField.value.trim()) : null;
    if (timerKind && minuteField.value.trim() && minutes === null) {
      editorFeedback("타이머 시간을 0보다 큰 숫자(분)로 입력하세요.");
      el("method-editor").open = true;
      row.querySelector(".step-timing-options").open = true;
      minuteField.focus();
      return;
    }
    steps.push({
      id: row.dataset.id, text, timerKind, minutes,
      groupId: row.querySelector(".item-group-select").value,
      temperature: row.querySelector(".step-temperature").value.trim(),
    });
  }
  const sharedPosition = [...groupFields.children].findIndex((row) => row.classList.contains("shared-group-row"));
  const category = el("recipe-category").value;
  const batchNote = state.recipes.find((recipe) => recipe.id === editingId)?.batchNote;
  const savedRecipe = { id, name, category, count: count ?? (basePanId ? 1 : null), basePanId, groups, sharedPosition, ingredients, steps, batchNote };
  const settings = currentSettings(savedRecipe);
  if (settings.stageTimers) {
    const activeStepIds = new Set(steps.filter((step) => step.timerKind).map((step) => step.id));
    for (const stepId of Object.keys(settings.stageTimers)) {
      if (!activeStepIds.has(stepId)) delete settings.stageTimers[stepId];
    }
  }
  if (settings.stepChecks) {
    const checked = steps.filter((step) => settings.stepChecks[step.id] === step.text);
    settings.stepChecks = Object.fromEntries(checked.map((step) => [step.id, step.text]));
  }
  state.recipes = editingId ? state.recipes.map((recipe) => recipe.id === id ? savedRecipe : recipe)
    : [...state.recipes, savedRecipe];
  state.activeId = id;
  saveFailure = persist() ? "" : "브라우저에 저장할 수 없어 현재 화면에서만 사용할 수 있습니다.";
  renderInputs();
  const fromPicker = location.hash === "#recipes";
  if (fromPicker) dialogTrigger = null;
  dialog.close();
  if (fromPicker) location.hash = "calculator";
});

function refreshPanCalculation() {
  saveFailure = persist() ? "" : "브라우저에 저장할 수 없어 현재 화면에서만 사용할 수 있습니다.";
  renderInputs();
}

targetPan.addEventListener("change", () => {
  const settings = currentSettings(currentRecipe());
  settings.panId = targetPan.value;
  renderResults();
  persist();
});
panMode.addEventListener("change", () => {
  const recipe = currentRecipe();
  const settings = currentSettings(recipe);
  settings.panMode = panMode.value;
  el("ingredient-controls").hidden = panContext(recipe, settings).byPan;
  renderResults();
  persist();
});
el("set-base-pan").addEventListener("click", (event) => openEditor(currentRecipe(), event.currentTarget, true));

function visiblePanDimensions() {
  return dimensionsByShape[panShape.value];
}

function showPanDimensions() {
  const visible = visiblePanDimensions();
  for (const field of panDimensions) {
    const active = visible.includes(field.dataset.panDimension);
    field.hidden = !active;
    const input = field.querySelector("input");
    input.disabled = !active;
    input.required = active;
  }
  el("pan-dimension-help").textContent = panShape.value === "capacity"
    ? "틀에 물을 가득 담아 잰 용량을 입력하세요."
    : "틀 안쪽을 재세요. 옆면이 많이 기울어진 틀은 물로 잰 용량을 쓰면 더 정확해요.";
}

function openPanEditor(destination, pan = null) {
  panDestination = destination;
  editingPan = pan;
  panForm.reset();
  el("pan-error").hidden = true;
  el("pan-dialog-title").textContent = pan ? "틀 편집" : "틀 추가";
  el("pan-name").value = pan?.name ?? "";
  panShape.value = pan?.shape ?? "rectangle";
  for (const field of panDimensions) {
    const name = field.dataset.panDimension;
    field.querySelector("input").value = pan?.[name] ?? "";
  }
  showPanDimensions();
  panDialog.showModal();
}

el("add-base-pan").addEventListener("click", () => openPanEditor(recipePan));
el("add-target-pan").addEventListener("click", () => openPanEditor(targetPan));
el("edit-target-pan").addEventListener("click", () => openPanEditor(targetPan, panById(targetPan.value)));
el("close-pan").addEventListener("click", () => panDialog.close());
el("cancel-pan").addEventListener("click", () => panDialog.close());
panShape.addEventListener("change", showPanDimensions);
panForm.addEventListener("input", () => { el("pan-error").hidden = true; });
panForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const pan = {
    id: editingPan?.id ?? crypto.randomUUID(),
    name: el("pan-name").value.trim(),
    shape: panShape.value,
  };
  for (const name of visiblePanDimensions()) pan[name] = positiveNumber(el("pan-" + name).value);
  if (!pan.name || !panCapacity(pan)) {
    el("pan-error").textContent = !pan.name ? "틀 이름을 입력하세요." : "크기나 용량은 0보다 큰 값으로 입력하세요.";
    el("pan-error").hidden = false;
    return;
  }
  state.pans = editingPan ? state.pans.map((item) => item.id === pan.id ? pan : item) : [...state.pans, pan];
  panDialog.close();
  if (panDestination === recipePan) {
    fillPanList(recipePan, pan.id, true);
    if (!persist()) {
      recipeError.textContent = "브라우저에 틀을 저장할 수 없어 현재 화면에서만 사용할 수 있습니다.";
      recipeError.hidden = false;
    }
  } else {
    currentSettings(currentRecipe()).panId = pan.id;
    refreshPanCalculation();
  }
});

el("open-recipes").addEventListener("click", () => { location.hash = "recipes"; });
window.addEventListener("hashchange", () => showScreen(true));
showScreen();

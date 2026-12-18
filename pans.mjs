export function panCapacity(pan) {
  if (!pan) return null;
  let capacity;
  switch (pan.shape) {
    case "rectangle":
      if (![pan.length, pan.width, pan.height].every(isPositive)) return null;
      capacity = pan.length * pan.width * pan.height;
      break;
    case "round":
      if (![pan.diameter, pan.height].every(isPositive)) return null;
      capacity = Math.PI * (pan.diameter / 2) ** 2 * pan.height;
      break;
    case "capacity":
      capacity = pan.capacity;
      break;
  }
  return isPositive(capacity) ? capacity : null;
}

function isPositive(value) {
  return Number.isFinite(value) && value > 0;
}

export function pansPerBatch(count, base, selected) {
  const baseCapacity = panCapacity(base);
  const selectedCapacity = panCapacity(selected);
  if (!Number.isSafeInteger(count) || count < 1 || !baseCapacity || !selectedCapacity) return null;
  const result = count * (baseCapacity / selectedCapacity);
  return isPositive(result) ? result : null;
}

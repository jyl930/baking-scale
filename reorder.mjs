export function setupReordering(list, noun, onMove) {
  const scrollArea = list.closest(".dialog-content");
  let drag = null;
  let frame = 0;

  function refresh() {
    const rows = [...list.children];
    rows.forEach((row, index) => {
      const label = row.dataset.orderLabel || noun + " " + (index + 1);
      const up = row.querySelector(".order-up");
      const down = row.querySelector(".order-down");
      const caption = row.querySelector("[data-order-caption]");
      up.disabled = index === 0;
      down.disabled = index === rows.length - 1;
      up.setAttribute("aria-label", label + " 위로 이동");
      down.setAttribute("aria-label", label + " 아래로 이동");
      if (caption) caption.textContent = (index + 1) + "단계";
    });
  }

  function controls(row) {
    row.dataset.orderRow = "";
    const group = document.createElement("div");
    group.className = "order-controls";

    const handle = document.createElement("span");
    handle.className = "drag-handle";
    handle.setAttribute("aria-hidden", "true");
    handle.title = "드래그하여 순서 변경";
    group.append(handle);

    for (const direction of ["up", "down"]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "order-button order-" + direction;
      button.textContent = direction === "up" ? "위로" : "아래로";
      button.addEventListener("click", () => {
        if (direction === "up") row.previousElementSibling?.before(row);
        else row.nextElementSibling?.after(row);
        refresh();
        onMove?.();
        const focus = button.disabled ? button.parentElement.querySelector("button:enabled") : button;
        focus?.focus();
      });
      group.append(button);
    }
    return group;
  }

  function moveDraggedRow() {
    const { row, y } = drag;
    const current = row.getBoundingClientRect();
    if (y >= current.top && y <= current.bottom) return;

    const next = [...list.children].find((other) => {
      if (other === row) return false;
      const bounds = other.getBoundingClientRect();
      return y < bounds.top + bounds.height / 2;
    }) ?? null;
    if (row.nextElementSibling === next) return;
    list.insertBefore(row, next);
    refresh();
    onMove?.();
  }

  function scrollDuringDrag() {
    if (!drag) return;
    if (scrollArea) {
      const { top, bottom } = scrollArea.getBoundingClientRect();
      const edge = 40;
      const speed = drag.y < top + edge ? -Math.min(12, (top + edge - drag.y) / 4)
        : drag.y > bottom - edge ? Math.min(12, (drag.y - bottom + edge) / 4) : 0;
      if (speed) {
        scrollArea.scrollTop += speed;
        moveDraggedRow();
      }
    }
    frame = requestAnimationFrame(scrollDuringDrag);
  }

  list.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0 || list.childElementCount < 2) return;
    const row = event.target.closest(".drag-handle")?.closest("[data-order-row]");
    if (!row) return;
    event.preventDefault();
    list.setPointerCapture(event.pointerId);
    drag = { row, id: event.pointerId, y: event.clientY };
    row.classList.add("is-reordering");
    frame = requestAnimationFrame(scrollDuringDrag);
  });

  list.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.id) return;
    drag.y = event.clientY;
    moveDraggedRow();
  });

  function stopDrag(event) {
    if (event.pointerId !== drag?.id) return;
    drag.row.classList.remove("is-reordering");
    drag = null;
    cancelAnimationFrame(frame);
  }

  list.addEventListener("pointerup", stopDrag);
  list.addEventListener("pointercancel", stopDrag);
  list.addEventListener("lostpointercapture", stopDrag);

  return { controls, refresh };
}

export type Cell = HTMLTableCellElement;

export function selectionBounds(anchor: Cell, end: Cell) {
  const first = anchor.getBoundingClientRect();
  const last = end.getBoundingClientRect();
  const left = Math.min(first.left, last.left);
  const top = Math.min(first.top, last.top);
  return {
    left,
    top,
    width: Math.max(first.right, last.right) - left,
    height: Math.max(first.bottom, last.bottom) - top,
  };
}

export function startDrag(
  event: PointerEvent,
  viewport: HTMLElement,
  anchor: Cell,
  extend: (cell: Cell) => void,
) {
  const target = event.target as Element;
  const table = anchor.closest("table")!;
  const corner = table.rows[0].cells[0];
  const { pointerId } = event;
  let x = event.clientX;
  let y = event.clientY;
  let frame = 0;

  function update() {
    const { right: left, bottom: top } = corner.getBoundingClientRect();
    const rect = viewport.getBoundingClientRect();
    const right = rect.left + viewport.clientWidth;
    const bottom = rect.top + viewport.clientHeight;
    // Pointer capture keeps events on the starting editor, even over other cells.
    const cell = document.elementFromPoint(
      Math.max(left, Math.min(x, right - 1)),
      Math.max(top, Math.min(y, bottom - 1)),
    )?.closest("td");
    if (cell && table.contains(cell)) extend(cell);

    const edge = 8;
    const dx = x < left + edge ? -16 : x >= right - edge ? 16 : 0;
    const dy = y < top + edge ? -16 : y >= bottom - edge ? 16 : 0;
    if (dx || dy) {
      const { scrollLeft, scrollTop } = viewport;
      viewport.scrollBy(dx, dy);
      if (scrollLeft !== viewport.scrollLeft || scrollTop !== viewport.scrollTop) {
        frame = requestAnimationFrame(update);
      }
    }
  }

  function move(e: PointerEvent) {
    if (e.pointerId !== pointerId) return;
    x = e.clientX;
    y = e.clientY;
    cancelAnimationFrame(frame);
    update();
  }

  function stop() {
    cancelAnimationFrame(frame);
    viewport.removeEventListener("pointermove", move);
    target.removeEventListener("lostpointercapture", stop);
    window.removeEventListener("blur", stop);
  }

  target.setPointerCapture(pointerId);
  viewport.addEventListener("pointermove", move);
  target.addEventListener("lostpointercapture", stop);
  window.addEventListener("blur", stop);
}

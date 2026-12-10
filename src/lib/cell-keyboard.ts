type CellKeydownEvent = KeyboardEvent & { currentTarget: HTMLTextAreaElement };

export function handleCellKeydown(event: CellKeydownEvent, editing: boolean) {
  if (event.isComposing || event.keyCode === 229) return;

  const { currentTarget: editor, key, ctrlKey, altKey, metaKey, shiftKey } = event;
  if (altKey || metaKey || shiftKey) return;

  if (ctrlKey) {
    if (key.toLowerCase() === "a") {
      event.preventDefault();
      editor.select();
    }
    return;
  }

  let rowOffset = 0;
  let columnOffset = 0;
  switch (key) {
    case "ArrowUp":
      rowOffset = -1;
      break;
    case "ArrowDown":
    case "Enter":
      rowOffset = 1;
      break;
    case "ArrowLeft":
      if (editing && editor.selectionEnd !== 0) return;
      columnOffset = -1;
      break;
    case "ArrowRight":
      if (editing && editor.selectionStart !== editor.value.length) return;
      columnOffset = 1;
      break;
    case "Tab":
      columnOffset = 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  const cell = editor.closest("td");
  const row = cell?.closest("tr");
  const body = row?.closest("tbody");
  if (!cell || !row || !body) return;

  const nextRow = body.rows[row.sectionRowIndex + rowOffset];
  const nextCell = nextRow?.cells[cell.cellIndex + columnOffset];
  nextCell?.querySelector("textarea")?.focus();
}

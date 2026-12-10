<script lang="ts">
  import { parseCells, serializeCells } from "../lib/cell-clipboard";
  import { handleCellKeydown } from "../lib/cell-keyboard";
  import { selectionBounds, startDrag, type Cell } from "../lib/cell-selection";

  const columns = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const rowCount = 100;

  let viewport: HTMLElement;
  let table: HTMLTableElement;
  let overlay: HTMLDivElement;
  let selection = $state.raw<{ anchor: Cell; end: Cell } | null>(null);
  let editing = $state(false);
  let originalValue = "";

  let range = $derived.by(() => {
    if (!selection) return null;
    const { anchor, end } = selection;
    const a = anchor.closest("tr")!.rowIndex;
    const b = end.closest("tr")!.rowIndex;
    return {
      top: Math.min(a, b), bottom: Math.max(a, b),
      left: Math.min(anchor.cellIndex, end.cellIndex),
      right: Math.max(anchor.cellIndex, end.cellIndex),
    };
  });

  function positionOverlay() {
    if (!selection) return;
    const { anchor, end } = selection;
    const bounds = selectionBounds(anchor, end);
    const origin = viewport.getBoundingClientRect();
    overlay.style.left = `${bounds.left - origin.left + viewport.scrollLeft}px`;
    overlay.style.top = `${bounds.top - origin.top + viewport.scrollTop}px`;
    overlay.style.width = `${bounds.width}px`;
    overlay.style.height = `${bounds.height}px`;
  }

  $effect(positionOverlay);

  $effect(() => {
    const observer = new ResizeObserver(positionOverlay);
    observer.observe(table);
    return () => observer.disconnect();
  });

  function select(editor: HTMLTextAreaElement) {
    const anchor = editor.closest("td")!;
    editing = false;
    selection = { anchor, end: anchor };
    originalValue = editor.value;
    // Let typing (including IME input) replace the selected cell's contents.
    editor.select();
  }

  function pointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    const anchor = (event.target as Element).closest("td");
    if (!anchor || (editing && selection?.anchor === anchor)) return;
    event.preventDefault();
    const editor = anchor.querySelector("textarea")!;
    if (document.activeElement === editor) select(editor);
    else editor.focus({ preventScroll: true });
    startDrag(event, viewport, anchor, (end) => {
      if (selection?.anchor === anchor && selection.end !== end) selection = { anchor, end };
    });
  }

  function beginEdit(editor: HTMLTextAreaElement, placeCursor = false) {
    if (editing) return;
    const anchor = editor.closest("td")!;
    selection = { anchor, end: anchor };
    editing = true;
    if (placeCursor) editor.setSelectionRange(editor.value.length, editor.value.length);
  }

  function resizeCell(editor: HTMLTextAreaElement) {
    const lineCount = editor.value.split("\n").length;
    editor.closest("td")?.style.setProperty("--cell-lines", String(lineCount));
  }

  function editorAt(row: number, column: number) {
    return table.rows[row].cells[column].querySelector("textarea")!;
  }

  function clearCells() {
    if (!range) return;
    for (let r = range.top; r <= range.bottom; r++) {
      for (let c = range.left; c <= range.right; c++) {
        const editor = editorAt(r, c);
        editor.value = "";
        resizeCell(editor);
      }
    }
    originalValue = "";
  }

  function copyOrCutCells(event: ClipboardEvent) {
    if (editing || !range || !event.clipboardData) return;
    const rows: string[][] = [];
    for (let r = range.top; r <= range.bottom; r++) {
      const row: string[] = [];
      for (let c = range.left; c <= range.right; c++) {
        row.push(editorAt(r, c).value);
      }
      rows.push(row);
    }
    event.clipboardData.setData("text/plain", serializeCells(rows));
    event.preventDefault();
    if (event.type === "cut") clearCells();
  }

  function pasteCells(event: ClipboardEvent) {
    if (editing || !range || !event.clipboardData?.types.includes("text/plain")) return;
    event.preventDefault();
    const { top, left } = range;
    const rows = parseCells(event.clipboardData.getData("text/plain"));
    const height = Math.min(rows.length, rowCount - top + 1);
    let width = 0;
    for (let r = 0; r < height; r++) {
      const count = Math.min(rows[r].length, columns.length - left + 1);
      width = Math.max(width, count);
      for (let c = 0; c < count; c++) {
        const editor = editorAt(top + r, left + c);
        editor.value = rows[r][c];
        resizeCell(editor);
      }
    }

    const first = editorAt(top, left);
    if (document.activeElement === first) select(first);
    else first.focus({ preventScroll: true });
    selection = {
      anchor: table.rows[top].cells[left],
      end: table.rows[top + height - 1].cells[left + width - 1],
    };
  }

  function keydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
    if (event.isComposing || event.keyCode === 229) return;
    const editor = event.currentTarget;
    if (!editing && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault();
      clearCells();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      if (editing) {
        editor.value = originalValue;
        resizeCell(editor);
      }
      select(editor);
      return;
    }
    if (event.key === "F2") {
      event.preventDefault();
      beginEdit(editor, true);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") beginEdit(editor);
    handleCellKeydown(event, editing);
  }
</script>

<main bind:this={viewport}>
  <table
    bind:this={table}
    aria-label="스프레드시트"
    class:editing
    onpointerdown={pointerDown}
    oncopy={copyOrCutCells}
    oncut={copyOrCutCells}
    onpaste={pasteCells}
  >
    <thead>
      <tr>
        <th class="corner"></th>
        {#each columns as column, i}
          <th scope="col" class:active={range && range.left <= i + 1 && i + 1 <= range.right}>{column}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each Array(rowCount) as _, index}
        {@const row = index + 1}
        <tr>
          <th scope="row" class:active={range && range.top <= row && row <= range.bottom}>{row}</th>
          {#each columns as column}
            <td>
              <textarea
                aria-label={column + row}
                autocomplete="off"
                spellcheck="false"
                rows={1}
                wrap="off"
                onbeforeinput={({ currentTarget }) => beginEdit(currentTarget)}
                oninput={({ currentTarget }) => resizeCell(currentTarget)}
                onkeydown={keydown}
                onfocus={({ currentTarget }) => select(currentTarget)}
                ondblclick={({ currentTarget }) => beginEdit(currentTarget, true)}
              ></textarea>
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
  <div bind:this={overlay} class="selection-overlay" aria-hidden="true"></div>
</main>

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
  }

  main {
    position: relative;
    height: 100dvh;
    overflow: auto;
    scroll-padding: 32px 0 0 48px;
  }

  table {
    --cell-line-height: 20px;
    --cell-padding-block: 4.5px;
    border-spacing: 0;
    min-width: 100%;
  }

  th, td {
    padding: 0;
    border-right: 1px solid #dfe3e8;
    border-bottom: 1px solid #dfe3e8;
  }

  th {
    position: sticky;
    z-index: 1;
    background: #f5f7f9;
    color: #526070;
    font-size: 13px;
    font-weight: 500;
    user-select: none;
  }

  thead th {
    top: 0;
    height: 31px;
  }

  tbody th, .corner {
    left: 0;
    width: 47px;
    min-width: 47px;
  }

  .corner {
    z-index: 2;
  }

  table:focus-within th.active {
    background: #dceaff;
    color: #174ea6;
  }

  td {
    position: relative;
    min-width: 112px;
    height: calc(var(--cell-lines, 1) * var(--cell-line-height) + 2 * var(--cell-padding-block));
    background: white;
  }

  textarea {
    position: absolute;
    inset: 0;
    display: block;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    padding: var(--cell-padding-block) 7px;
    border: 0;
    border-radius: 0;
    overflow: hidden;
    resize: none;
    background: white;
    color: #17212e;
    font: 14px/var(--cell-line-height) system-ui, sans-serif;
    outline: none;
    cursor: cell;
    caret-color: transparent;
    touch-action: none;
  }

  table:not(.editing) textarea::selection {
    background: transparent;
    color: inherit;
  }

  .editing textarea:focus {
    cursor: text;
    caret-color: auto;
    touch-action: auto;
  }

  .selection-overlay {
    position: absolute;
    pointer-events: none;
    box-sizing: border-box;
    border: 2px solid #2563eb;
    background: rgb(37 99 235 / 10%);
  }

  table:not(:focus-within) + .selection-overlay {
    display: none;
  }

  .editing + .selection-overlay {
    background: transparent;
  }
</style>

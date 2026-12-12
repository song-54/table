<script lang="ts">
  import CellCopyMenu from "../lib/CellCopyMenu.svelte";
  import {
    parseCells, serializeCells, serializeMarkdownCells, serializeWikiCells, writeClipboardText,
  } from "../lib/cell-clipboard";
  import { CellHistory, type CellChange, type CellRange } from "../lib/cell-history";
  import { handleCellKeydown } from "../lib/cell-keyboard";
  import { selectionBounds, startDrag, type Cell } from "../lib/cell-selection";

  const columns = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const rowCount = 100;
  const history = new CellHistory();

  let viewport: HTMLElement;
  let table: HTMLTableElement;
  let overlay: HTMLDivElement;
  let selection = $state.raw<{ anchor: Cell; end: Cell } | null>(null);
  let copyMenu = $state.raw<{ mode: "context" | "formats"; x: number; y: number; above: number } | null>(null);
  let copyFailed = $state(false);
  let editing = $state.raw<{
    editor: HTMLTextAreaElement;
    before: string;
    canUndo: boolean;
    canRedo: boolean;
  } | null>(null);

  function positionOf(cell: Cell) {
    return { row: cell.closest("tr")!.rowIndex, column: cell.cellIndex };
  }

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
    if (!copyFailed) return;
    const timeout = window.setTimeout(() => { copyFailed = false; }, 4000);
    return () => window.clearTimeout(timeout);
  });

  $effect(() => {
    const observer = new ResizeObserver(positionOverlay);
    observer.observe(table);
    return () => observer.disconnect();
  });

  function select(editor: HTMLTextAreaElement) {
    const anchor = editor.closest("td")!;
    selection = { anchor, end: anchor };
    // Let typing (including IME input) replace the selected cell's contents.
    editor.select();
  }

  function pointerDown(event: PointerEvent) {
    if (!event.isPrimary) return;
    const anchor = (event.target as Element).closest("td");
    if (!anchor || (editing && selection?.anchor === anchor)) return;
    if (event.button === 2) {
      // Keep the active range until contextmenu decides which cells to use.
      event.preventDefault();
      return;
    }
    if (event.button !== 0) return;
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
    editing = { editor, before: editor.value, canUndo: false, canRedo: false };
    if (placeCursor) editor.setSelectionRange(editor.value.length, editor.value.length);
  }

  function finishEdit(editor: HTMLTextAreaElement) {
    if (editing?.editor !== editor) return;
    const { before } = editing;
    const after = editor.value;
    editing = null;
    if (before === after) return;
    const position = positionOf(editor.closest("td")!);
    history.record({
      changes: [{ ...position, before, after }],
      range: { anchor: position, end: position },
    });
  }

  function beforeInput(event: InputEvent & { currentTarget: HTMLTextAreaElement }) {
    const editor = event.currentTarget;
    if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
      // The browser can still hold text edits from earlier sessions in this cell.
      const allowed = event.inputType === "historyUndo" ? editing?.canUndo : editing?.canRedo;
      if (editing?.editor !== editor || !allowed) event.preventDefault();
      return;
    }
    beginEdit(editor);
  }

  function onInput(event: Event & { currentTarget: HTMLTextAreaElement }) {
    const editor = event.currentTarget;
    const inputType = event instanceof InputEvent ? event.inputType : undefined;
    resizeCell(editor);
    if (editing?.editor !== editor) return;
    if (inputType === "historyUndo") {
      editing.canUndo = editor.value !== editing.before;
      editing.canRedo = true;
    } else {
      editing.canUndo = true;
      if (inputType !== "historyRedo") editing.canRedo = false;
    }
  }

  function resizeCell(editor: HTMLTextAreaElement) {
    const lineCount = editor.value.split("\n").length;
    editor.closest("td")?.style.setProperty("--cell-lines", String(lineCount));
  }

  function editorAt(row: number, column: number) {
    return table.rows[row].cells[column].querySelector("textarea")!;
  }

  function setCellValue(editor: HTMLTextAreaElement, value: string) {
    editor.value = value;
    resizeCell(editor);
  }

  function changeCell(row: number, column: number, after: string, changes: CellChange[]) {
    const editor = editorAt(row, column);
    const before = editor.value;
    if (before === after) return;
    setCellValue(editor, after);
    changes.push({ row, column, before, after });
  }

  function selectRange({ anchor, end }: CellRange, preventScroll = false) {
    const first = editorAt(anchor.row, anchor.column);
    if (document.activeElement === first) select(first);
    else first.focus({ preventScroll });
    selection = {
      anchor: table.rows[anchor.row].cells[anchor.column],
      end: table.rows[end.row].cells[end.column],
    };
  }

  function clearCells() {
    if (!range || !selection) return;
    const changes: CellChange[] = [];
    for (let r = range.top; r <= range.bottom; r++) {
      for (let c = range.left; c <= range.right; c++) {
        changeCell(r, c, "", changes);
      }
    }
    history.record({
      changes,
      range: { anchor: positionOf(selection.anchor), end: positionOf(selection.end) },
    });
  }

  function selectedCells() {
    if (!range) return null;
    const rows: string[][] = [];
    for (let r = range.top; r <= range.bottom; r++) {
      const row: string[] = [];
      for (let c = range.left; c <= range.right; c++) {
        row.push(editorAt(r, c).value);
      }
      rows.push(row);
    }
    return rows;
  }

  function copyOrCutCells(event: ClipboardEvent) {
    if (editing || !event.clipboardData) return;
    const rows = selectedCells();
    if (!rows) return;
    event.clipboardData.setData("text/plain", serializeCells(rows));
    event.preventDefault();
    if (event.type === "cut") clearCells();
  }

  function openContextMenu(event: MouseEvent) {
    const cell = (event.target as Element).closest("td");
    if (!cell || (editing && selection?.anchor === cell)) return;
    event.preventDefault();
    const position = positionOf(cell);
    if (!range || position.row < range.top || position.row > range.bottom ||
        position.column < range.left || position.column > range.right) {
      selectRange({ anchor: position, end: position }, true);
    }
    copyFailed = false;
    copyMenu = { mode: "context", x: event.clientX, y: event.clientY, above: event.clientY };
  }

  function openFormatMenu() {
    if (!selection) return;
    const bounds = selectionBounds(selection.anchor, selection.end);
    copyFailed = false;
    copyMenu = { mode: "formats", x: bounds.left, y: bounds.top + bounds.height, above: bounds.top };
  }

  function closeCopyMenu() {
    copyMenu = null;
    const current = selection;
    if (!current) return;
    current.anchor.querySelector("textarea")?.focus({ preventScroll: true });
    selection = current;
  }

  async function copyAs(format: "tsv" | "markdown" | "wiki") {
    const rows = selectedCells();
    closeCopyMenu();
    if (!rows) return;
    const serialize = { tsv: serializeCells, markdown: serializeMarkdownCells, wiki: serializeWikiCells };
    copyFailed = !await writeClipboardText(serialize[format](rows));
  }

  function pasteCells(event: ClipboardEvent) {
    if (editing || !range || !event.clipboardData?.types.includes("text/plain")) return;
    event.preventDefault();
    const { top, left } = range;
    const rows = parseCells(event.clipboardData.getData("text/plain"));
    const height = Math.min(rows.length, rowCount - top + 1);
    const changes: CellChange[] = [];
    let width = 0;
    for (let r = 0; r < height; r++) {
      const count = Math.min(rows[r].length, columns.length - left + 1);
      width = Math.max(width, count);
      for (let c = 0; c < count; c++) {
        changeCell(top + r, left + c, rows[r][c], changes);
      }
    }

    const pastedRange = {
      anchor: { row: top, column: left },
      end: { row: top + height - 1, column: left + width - 1 },
    };
    history.record({ changes, range: pastedRange });
    selectRange(pastedRange, true);
  }

  function replayHistory(redo: boolean) {
    const action = redo ? history.redo() : history.undo();
    if (!action) return;
    for (const { row, column, before, after } of action.changes) {
      setCellValue(editorAt(row, column), redo ? after : before);
    }
    selectRange(action.range);
  }

  function keydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
    if (event.isComposing) return;
    if (!editing && !event.altKey && (event.ctrlKey || event.metaKey) && event.shiftKey &&
        (event.code === "KeyC" || event.key.toLowerCase() === "c")) {
      event.preventDefault();
      openFormatMenu();
      return;
    }
    if (event.keyCode === 229) return;
    const editor = event.currentTarget;
    if (!event.altKey && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      if (!editing) {
        event.preventDefault();
        replayHistory(event.shiftKey);
      }
      return;
    }
    if (!editing && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault();
      clearCells();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      if (editing) {
        setCellValue(editor, editing.before);
        editing = null;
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
    handleCellKeydown(event, editing !== null);
    // At the table edge, Enter and Tab can finish editing without moving focus.
    if (editing && event.defaultPrevented && (event.key === "Enter" || event.key === "Tab")) {
      finishEdit(editor);
      select(editor);
    }
  }
</script>

<main bind:this={viewport}>
  <table
    bind:this={table}
    aria-label="스프레드시트"
    class:editing
    class:menu-open={copyMenu !== null}
    onpointerdown={pointerDown}
    oncontextmenu={openContextMenu}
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
                onbeforeinput={beforeInput}
                oninput={onInput}
                onkeydown={keydown}
                onfocus={({ currentTarget }) => select(currentTarget)}
                onblur={({ currentTarget }) => finishEdit(currentTarget)}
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

{#if copyMenu}
  {#key copyMenu}
    <CellCopyMenu anchor={copyMenu} oncopy={copyAs} onclose={closeCopyMenu} />
  {/key}
{/if}
{#if copyFailed}
  <p class="copy-failure" role="alert">클립보드에 복사할 수 없습니다.</p>
{/if}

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
    border-right: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
  }

  th {
    position: sticky;
    z-index: 1;
    background: var(--header-surface);
    color: var(--muted-text);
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

  table:focus-within th.active, table.menu-open th.active {
    background: var(--highlight-surface);
    color: var(--highlight-text);
  }

  td {
    position: relative;
    min-width: 112px;
    height: calc(var(--cell-lines, 1) * var(--cell-line-height) + 2 * var(--cell-padding-block));
    background: var(--surface);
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
    background: var(--surface);
    color: var(--text);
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
    border: 2px solid var(--selection-border);
    background: var(--selection-fill);
  }

  table:not(:focus-within):not(.menu-open) + .selection-overlay {
    display: none;
  }

  .editing + .selection-overlay {
    background: transparent;
  }

  .copy-failure {
    position: fixed;
    inset: auto 12px 12px auto;
    z-index: 3;
    margin: 0;
    padding: 7px 10px;
    border-radius: 4px;
    background: var(--toast-surface);
    color: var(--toast-text);
    font-size: 14px;
    pointer-events: none;
  }
</style>

<script lang="ts">
  import { onMount, tick } from "svelte";

  type CopyFormat = "tsv" | "markdown" | "wiki";

  let { anchor, oncopy, onclose }: {
    anchor: { mode: "context" | "formats"; x: number; y: number; above: number };
    oncopy: (format: CopyFormat) => void;
    onclose: () => void;
  } = $props();

  const margin = 6;
  let popup: HTMLDivElement;
  let contextMenu: HTMLDivElement | undefined = $state();
  let formatMenu: HTMLDivElement | undefined = $state();
  let formatTrigger: HTMLButtonElement | undefined = $state();
  let submenuOpen = $state(false);

  function clamp(value: number, minimum: number, maximum: number) {
    return Math.max(minimum, Math.min(value, maximum));
  }

  function place(menu: HTMLDivElement, x: number, y: number, above: number) {
    const { innerWidth, innerHeight } = window;
    const { offsetWidth, offsetHeight } = menu;
    const maxY = innerHeight - margin - offsetHeight;
    const top = y > maxY && above - offsetHeight >= margin ? above - offsetHeight : y;
    menu.style.left = `${clamp(x, margin, innerWidth - margin - offsetWidth)}px`;
    menu.style.top = `${clamp(top, margin, maxY)}px`;
  }

  function positionMenus() {
    if (contextMenu) place(contextMenu, anchor.x, anchor.y, anchor.above);
    if (!formatMenu) return;
    if (!contextMenu || !formatTrigger) {
      place(formatMenu, anchor.x, anchor.y, anchor.above);
      return;
    }
    const parent = contextMenu.getBoundingClientRect();
    const trigger = formatTrigger.getBoundingClientRect();
    const width = formatMenu.offsetWidth;
    if (parent.right + width <= window.innerWidth - margin) {
      place(formatMenu, parent.right - 1, trigger.top, trigger.bottom);
    } else if (parent.left - width >= margin) {
      place(formatMenu, parent.left - width + 1, trigger.top, trigger.bottom);
    } else {
      place(formatMenu, parent.left, parent.bottom - 1, parent.top + 1);
    }
  }

  $effect(positionMenus);

  function focusFirst(menu: HTMLDivElement | undefined) {
    menu?.querySelector("button")?.focus({ preventScroll: true });
  }

  onMount(() => focusFirst(contextMenu ?? formatMenu));

  async function showFormats(focus: boolean) {
    submenuOpen = true;
    if (focus) {
      await tick();
      if (submenuOpen) focusFirst(formatMenu);
    }
  }

  function hideFormats() {
    submenuOpen = false;
    formatTrigger?.focus({ preventScroll: true });
  }

  function focusOnHover(event: PointerEvent & { currentTarget: HTMLButtonElement }) {
    event.currentTarget.focus({ preventScroll: true });
  }

  function dismissOnOutside(event: PointerEvent) {
    if (!popup.contains(event.target as Node)) onclose();
  }

  function handleKeys(event: KeyboardEvent) {
    const { key, code, ctrlKey, metaKey, altKey, shiftKey } = event;
    if (event.isComposing) return;
    if (key === "Escape" || key === "Tab") {
      event.preventDefault();
      onclose();
      return;
    }
    if ((ctrlKey || metaKey) && !altKey && !shiftKey && (code === "KeyC" || key.toLowerCase() === "c")) {
      event.preventDefault();
      oncopy("tsv");
      return;
    }
    if (ctrlKey || metaKey || altKey) return;
    if (formatMenu && (code === "KeyM" || key.toLowerCase() === "m")) {
      event.preventDefault();
      oncopy("markdown");
      return;
    }
    if (formatMenu && (code === "KeyW" || key.toLowerCase() === "w")) {
      event.preventDefault();
      oncopy("wiki");
      return;
    }
    if (key === "ArrowRight" && event.target === formatTrigger) {
      event.preventDefault();
      void showFormats(true);
      return;
    }
    if (key === "ArrowLeft" && submenuOpen) {
      event.preventDefault();
      hideFormats();
      return;
    }
    if (key !== "ArrowUp" && key !== "ArrowDown") return;

    const menu = formatMenu?.contains(event.target as Node) ? formatMenu : contextMenu;
    if (!menu) return;
    event.preventDefault();
    const items = Array.from(menu.querySelectorAll("button"));
    const current = items.indexOf(event.target as HTMLButtonElement);
    const offset = key === "ArrowDown" ? 1 : -1;
    const next = items[(current + offset + items.length) % items.length];
    if (menu === contextMenu && next !== formatTrigger) submenuOpen = false;
    next.focus({ preventScroll: true });
  }
</script>

<svelte:window onpointerdown={dismissOnOutside} onresize={positionMenus} />

<div bind:this={popup} role="presentation" onkeydown={handleKeys}>
  {#if anchor.mode === "context"}
    <div class="menu" role="menu" aria-label="셀 메뉴" bind:this={contextMenu}>
      <button
        type="button" role="menuitem" tabindex="-1" onclick={() => oncopy("tsv")}
        onpointerenter={(event) => { submenuOpen = false; focusOnHover(event); }}
      >
        <span>복사</span><kbd>Ctrl+C</kbd>
      </button>
      <button
        type="button" role="menuitem" tabindex="-1" aria-haspopup="menu"
        aria-expanded={submenuOpen} bind:this={formatTrigger}
        onclick={() => showFormats(true)}
        onpointerenter={(event) => { focusOnHover(event); void showFormats(false); }}
      >
        <span>다른 형식으로 복사</span><span class="chevron" aria-hidden="true">▶</span>
      </button>
    </div>
  {/if}
  {#if anchor.mode === "formats" || submenuOpen}
    <div class="menu" role="menu" aria-label="다른 형식으로 복사" bind:this={formatMenu}>
      <button
        type="button" role="menuitem" tabindex="-1" aria-keyshortcuts="M"
        onclick={() => oncopy("markdown")} onpointerenter={focusOnHover}
      >
        <span>Markdown</span><kbd>M</kbd>
      </button>
      <button
        type="button" role="menuitem" tabindex="-1" aria-keyshortcuts="W"
        onclick={() => oncopy("wiki")} onpointerenter={focusOnHover}
      >
        <span>Wiki</span><kbd>W</kbd>
      </button>
    </div>
  {/if}
</div>

<style>
  .menu {
    position: fixed;
    z-index: 3;
    box-sizing: border-box;
    min-inline-size: min(172px, calc(100vw - 12px));
    max-inline-size: calc(100vw - 12px);
    max-block-size: calc(100vh - 12px);
    overflow: auto;
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--menu-surface);
    box-shadow: var(--menu-shadow);
  }

  button {
    display: flex;
    width: 100%;
    min-height: 32px;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 4px 8px;
    border: 0;
    border-radius: 3px;
    background: transparent;
    color: var(--text);
    font: 14px system-ui, sans-serif;
    text-align: left;
    cursor: pointer;
  }

  button:focus,
  button[aria-expanded="true"] {
    outline: 0;
    background: var(--highlight-surface);
    color: var(--highlight-text);
  }

  kbd, .chevron {
    color: var(--muted-text);
    font: 12px system-ui, sans-serif;
  }
</style>

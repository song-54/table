<script lang="ts">
  import { handleCellKeydown } from "../lib/cell-keyboard";

  const columns = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const rowCount = 100;

  let activeColumn = $state("");
  let activeRow = $state(0);
</script>

<main>
  <table aria-label="스프레드시트">
    <thead>
      <tr>
        <th class="corner"></th>
        {#each columns as column}
          <th scope="col" class:active={activeColumn === column}>{column}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each Array(rowCount) as _, index}
        {@const row = index + 1}
        <tr>
          <th scope="row" class:active={activeRow === row}>{row}</th>
          {#each columns as column}
            <td>
              <textarea
                aria-label={column + row}
                autocomplete="off"
                spellcheck="false"
                rows={1}
                wrap="off"
                oninput={({ currentTarget }) => {
                  const lineCount = currentTarget.value.split("\n").length;
                  currentTarget.closest("td")?.style.setProperty("--cell-lines", String(lineCount));
                }}
                onkeydown={handleCellKeydown}
                onfocus={() => {
                  activeColumn = column;
                  activeRow = row;
                }}
              ></textarea>
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</main>

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
  }

  main {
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
  }

  textarea:focus {
    outline: 2px solid #2563eb;
    outline-offset: -2px;
  }
</style>

// Spreadsheet clipboard text uses tabs between cells and newlines between rows.
export function serializeCells(rows: string[][]): string {
  return rows.map((row) => {
    // A final blank row would otherwise look like a trailing line break.
    if (row.length === 1 && row[0] === "") return '""';
    return row.map((value) =>
      /[\t\r\n"]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value
    ).join("\t");
  }).join("\n");
}

export function serializeMarkdownCells(rows: string[][]): string {
  if (!rows.length || !rows[0].length) return "";
  const row = (values: string[]) => "| " + values.join(" | ") + " |";
  const emptyHeader = rows[0].map(() => "");
  const divider = rows[0].map(() => "---");
  const data = rows.map((values) =>
    row(values.map((value) => value
      .replaceAll("\\", "\\\\")
      .replaceAll("|", "\\|")
      .replace(/\r\n?|\n/g, "<br>")
    ))
  );
  return [row(emptyHeader), row(divider), ...data].join("\n");
}

export function serializeWikiCells(rows: string[][]): string {
  return rows.map((values) =>
    "|" + values.map((value) => (value || " ")
      .replaceAll("\\", "&#92;")
      .replaceAll("|", "\\|")
      .replace(/\r\n?|\n/g, "\\\\")
    ).join("|") + "|"
  ).join("\n");
}

export async function writeClipboardText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Use the copy event when the webview denies access to the Clipboard API.
  }

  let copied = false;
  function write(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    event.clipboardData.setData("text/plain", text);
    event.preventDefault();
    event.stopImmediatePropagation();
    copied = true;
  }

  document.addEventListener("copy", write, true);
  try {
    document.execCommand("copy");
    return copied;
  } catch {
    return false;
  } finally {
    document.removeEventListener("copy", write, true);
  }
}

export function parseCells(text: string): string[][] {
  const input = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  if (!input.includes("|")) return parseTsv(input);
  const lines = input.replace(/^\n+|\n+$/g, "").split("\n");
  return parseMarkdownTable(lines) ?? parseWikiTable(lines) ?? parseTsv(input);
}

function splitPipeRow(line: string, separator: "|" | "||" = "|") {
  line = line.replace(/^ +| +$/g, "");
  if (line.startsWith("\t") || line.endsWith("\t")) return null;

  const boundary = separator === "|" ? /\\[\\|]|\|/g : /\\[\\|]|\|\|/g;
  const cells: string[] = [];
  let start = 0;
  for (const { 0: token, index } of line.matchAll(boundary)) {
    if (token !== separator) continue;
    cells.push(line.slice(start, index));
    start = index + token.length;
  }
  if (!cells.length) return null;
  const leadingPipe = cells[0] === "";
  const trailingPipe = start === line.length;
  if (leadingPipe) cells.shift();
  if (!trailingPipe) cells.push(line.slice(start));
  if (!cells.length) return null;
  return { cells, bounded: leadingPipe && trailingPipe };
}

function parseMarkdownTable(lines: string[]): string[][] | null {
  if (lines.length < 2) return null;
  const header = splitPipeRow(lines[0]);
  const divider = splitPipeRow(lines[1]);
  if (!header || !divider || header.cells.length !== divider.cells.length ||
      !divider.cells.every((cell) => /^:?-+:?$/.test(cell.trim()))) return null;

  const decode = (cell: string) =>
    cell.trim().replace(/\\([\\|])|<br\s*\/?>/gi, (_, escaped) => escaped ?? "\n");
  const rows: string[][] = [];
  for (const line of lines.slice(2)) {
    const row = splitPipeRow(line);
    if (!row || row.cells.length > header.cells.length) return null;
    rows.push(header.cells.map((_, column) => decode(row.cells[column] ?? "")));
  }

  const headings = header.cells.map(decode);
  if (!rows.length || headings.some((heading) => heading !== "")) rows.unshift(headings);
  return rows;
}

function parseWikiTable(lines: string[]): string[][] | null {
  const rows: string[][] = [];
  for (const line of lines) {
    // A tab directly between pipe-bounded cells is a TSV column separator.
    if (/\|\t+\|/.test(line)) return null;
    const header = splitPipeRow(line, "||");
    const row = header?.bounded ? header : splitPipeRow(line);
    if (!row?.bounded || (rows.length && row.cells.length !== rows[0].length)) return null;
    rows.push(row.cells.map((cell) => cell.trim().replace(
      /\\([\\|])|&#92;/g,
      (_, escaped) => escaped === "|" ? "|" : escaped ? "\n" : "\\",
    )));
  }
  return rows;
}

function parseTsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  // Only treat quotes as delimiters when they enclose an entire field.
  const field = /(?:"((?:[^"]|"")*)"(?=\t|\n|$)|([^\t\n]*))(\t|\n|$)/y;
  while (true) {
    const [, quoted, plain, separator] = field.exec(input)!;
    row.push(quoted === undefined ? plain : quoted.replaceAll('""', '"'));
    if (separator !== "\t") {
      rows.push(row);
      if (!separator) return rows;
      row = [];
    }
  }
}

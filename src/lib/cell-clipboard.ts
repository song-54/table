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

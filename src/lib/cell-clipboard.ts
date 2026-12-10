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

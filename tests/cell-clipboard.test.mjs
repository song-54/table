// @ts-expect-error Bun provides the test runner at runtime.
import { expect, test } from "bun:test";
import { parseCells, serializeCells, serializeMarkdownCells, serializeWikiCells } from "../src/lib/cell-clipboard";

test("serializes every selected row as Markdown data below a blank header", () => {
  const rows = [["first", "한글"], ["", "last"]];
  expect(serializeMarkdownCells(rows)).toBe([
    "|  |  |",
    "| --- | --- |",
    "| first | 한글 |",
    "|  | last |",
  ].join("\n"));
});

test("preserves pipes, backslashes and line breaks in Markdown table cells", () => {
  expect(serializeMarkdownCells([["A|B", "C:\\work"], ["a\r\nb\rc\nd", ""]])).toBe([
    "|  |  |",
    "| --- | --- |",
    String.raw`| A\|B | C:\\work |`,
    "| a<br>b<br>c<br>d |  |",
  ].join("\n"));
});

test("serializes Wiki data rows with explicit blank cells and no header row", () => {
  expect(serializeWikiCells([["", "first", ""], ["", "", ""]])).toBe("| |first| |\n| | | |");
  expect(serializeWikiCells([[""]])).toBe("| |");
});

test("preserves pipes, backslashes and line breaks in Wiki table cells", () => {
  expect(serializeWikiCells([["A|B", "C:\\work", "a\r\nb\rc\nd"]]))
    .toBe(String.raw`|A\|B|C:&#92;work|a\\b\\c\\d|`);
});

test("preserves the existing TSV round trip", () => {
  const rows = [["a\tb", "한글"], ['"quotes"', "line 1\nline 2"], [""]];
  const text = '"a\tb"\t한글\n"""quotes"""\t"line 1\nline 2"\n""';
  expect(serializeCells(rows)).toBe(text);
  expect(parseCells(text)).toEqual(rows);
});

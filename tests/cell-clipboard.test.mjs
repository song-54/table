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

test("pastes a Markdown export without its generated header or divider", () => {
  const rows = [["A|B", "C:\\work"], ["a\r\nb\rc\nd", ""], ["\\|", "\\"]];
  expect(parseCells(serializeMarkdownCells(rows))).toEqual([
    ["A|B", "C:\\work"],
    ["a\nb\nc\nd", ""],
    ["\\|", "\\"],
  ]);
});

test("pastes Markdown headings and supports alignment markers without outer pipes", () => {
  const text = "Name | Notes\r\n:--- | ---:\r\n| Ada | line 1<BR />line 2 |\r\n| Grace |\r\n";
  expect(parseCells(text)).toEqual([
    ["Name", "Notes"],
    ["Ada", "line 1\nline 2"],
    ["Grace", ""],
  ]);
});

test("pastes a Markdown table with only an empty heading as a blank row", () => {
  expect(parseCells("|  |\n| --- |")).toEqual([[""]]);
});

test("pastes Jira header and data rows with escaped cell contents", () => {
  const text = "||Name||Details||\n| A\\|B | C:&#92;work\\\\line 2 |";
  expect(parseCells(text)).toEqual([["Name", "Details"], ["A|B", "C:\\work\nline 2"]]);
});

test("pastes a headerless Jira export including empty cells and adjacent escapes", () => {
  const rows = [["", "first", ""], ["\\|", "\n|", "\\"]];
  expect(parseCells(serializeWikiCells(rows))).toEqual(rows);
  expect(parseCells(serializeWikiCells([[""]]))).toEqual([[""]]);
});

test("uses TSV for ordinary pipe text, incomplete tables and tab-separated cells", () => {
  expect(parseCells("Keep A | B together")).toEqual([["Keep A | B together"]]);
  expect(parseCells("| A | B |\n| --- |")).toEqual([["| A | B |"], ["| --- |"]]);
  expect(parseCells("| A |\n| --- |\n| first | second |")).toEqual([
    ["| A |"],
    ["| --- |"],
    ["| first | second |"],
  ]);
  expect(parseCells("| A | B |\nplain text")).toEqual([["| A | B |"], ["plain text"]]);
  expect(parseCells("| A |\t| B |\n\t| C |")).toEqual([["| A |", "| B |"], ["", "| C |"]]);
});

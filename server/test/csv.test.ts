import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv, stringifyCsv } from "../src/utils/csv.js";

test("CSV parser supports escaped quotes, commas, and line breaks inside quoted fields", () => {
  const rows = parseCsv('name,note\r\n"Acme, Inc.","said ""hello""\nagain"\r\n');
  assert.deepEqual(rows, [["name", "note"], ["Acme, Inc.", 'said "hello"\nagain']]);
});

test("CSV parser rejects unterminated quoted fields", () => {
  assert.throws(() => parseCsv('name,note\n"service,broken'), /unclosed quoted field/i);
});

test("CSV serializer quotes fields and neutralizes spreadsheet formulas", () => {
  assert.equal(stringifyCsv([["=1+1", "service, name", 'say "hi"']]), `'=1+1,"service, name","say ""hi"""`);
});

import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv, parseIcs, parseJson, parseTxt } from "../../lib/services/parser.service.ts";

test("parsers handle CSV, TXT, JSON, and ICS with unique sequential IDs", () => {
  const csv = parseCsv("date,title,content,category,mood\n2026-01-01,Start,Good day,journal,4", "a.csv", 1);
  const json = parseJson('[{"date":"2026-02-02","title":"Launch","content":"Shipped","category":"work"}]', "b.json", 2);
  const ics = parseIcs("BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20260303T090000Z\nSUMMARY:All hands\nDESCRIPTION:Big sync\nCLASS:PRIVATE\nEND:VEVENT\nEND:VCALENDAR", "c.ics", 3);
  const txt = parseTxt("2026-04-04: Took a quiet walk\n\nSecond paragraph note", "d.txt", 4);

  assert.equal(csv[0]?.id, "EV-001");
  assert.equal(json[0]?.id, "EV-002");
  assert.equal(ics[0]?.id, "EV-003");
  assert.equal(ics[0]?.isPrivate, true);
  assert.equal(txt[0]?.id, "EV-004");
  assert.equal(txt[1]?.id, "EV-005");
});

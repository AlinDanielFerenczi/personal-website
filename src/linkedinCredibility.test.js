import assert from "node:assert/strict";
import {
  latestScore,
  parseCsv,
  readScoreData,
  summarizeScores,
} from "./linkedinCredibility.js";

const csv = `ScoreType,Topic,Category,Range,2026-01-01,2026-02-01\r\nNotability,,Aggregated notability score,0-5 (continuous),1.2,1.5\r\nNotability,,Discrete notability tier,1-4 (integer),1,2\r\nNotability,,Thought leadership,0-5 (integer),2,3\r\nKnowledge,"Digital, Search & Paid Media",Topic normalized score,"1-4 (continuous, 2 decimals)",2.5,3.25\r\nKnowledge,AI Tools & Applications,Topic normalized score,"1-4 (continuous, 2 decimals)",3.0,\r\n`;

assert.deepEqual(parseCsv('a,"b,b","c""d"\n1,2,3'), [
  ["a", "b,b", 'c"d'],
  ["1", "2", "3"],
]);
assert.throws(() => parseCsv('a,"broken'), /unclosed quoted field/);

const data = readScoreData(csv);
assert.deepEqual(data.dates, ["2026-01-01", "2026-02-01"]);
assert.deepEqual(latestScore(data.records.at(-1), data.dates), {
  date: "2026-01-01",
  value: 3,
});

const summary = summarizeScores(data);
assert.equal(summary.aggregate.value, 1.5);
assert.equal(summary.tier.value, 2);
assert.deepEqual(
  summary.criteria.map(({ label, value }) => [label, value]),
  [["Thought leadership", 3]],
);
assert.deepEqual(
  summary.topics.map(({ label, value }) => [label, value]),
  [
    ["Digital, Search & Paid Media", 3.25],
    ["AI Tools & Applications", 3],
  ],
);
assert.deepEqual(summary.timeline, [
  { date: "2026-01-01", value: 1.2 },
  { date: "2026-02-01", value: 1.5 },
]);
assert.throws(() => readScoreData("name,value\na,1"), /does not match/);

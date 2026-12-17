// SPDX-License-Identifier: Apache-2.0
import { compareRuns } from "../src/gate.mjs";

function rows(text) {
  try {
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : [data];
  } catch {
    return text.trim().split(/\r?\n/).map(line => JSON.parse(line));
  }
}

export function ranked(before, after, cutoff) {
  const reference = rows(before);
  const k = cutoff === undefined ? reference[0]?.k : Number(cutoff);
  if ([...reference, ...rows(after)].some(r => r.k !== undefined && r.k !== k))
    throw Error("k");
  const result = compareRuns(before, after, k);
  const outputs = {
    status: result.failures ? "FAIL" : "PASS",
    passed: !result.failures,
    total: result.cases.length,
    regressions: result.failures,
    recallBefore: result.oldMean,
    recallAfter: result.newMean,
    rankDrops: result.cases.filter(r => r.oldRank && (!r.newRank || r.newRank > r.oldRank)).length,
  };
  const percent = n => (100*n).toFixed(2) + "%";
  const details = [
    `- Recall@${k} · ${percent(result.oldMean)} → ${percent(result.newMean)}`,
    `- Regressions · ${outputs.regressions}/${outputs.total}`,
    `- First relevant hit later or missing · ${outputs.rankDrops}`,
    ...(!result.oldMean ? ["- Warning · no baseline hits. Review your labels before relying on this check."] : []),
    "[Inspect your two files in the RAG Regression Checker](https://memora.services/rag-regression-checker#ci-check)",
  ].join("\n");
  return {outputs, details};
}

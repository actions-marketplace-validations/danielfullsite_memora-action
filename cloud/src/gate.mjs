// Shared verbatim between the browser and the downloaded Node.js test.
export function compareRuns(before, after, k) {
  if (!Number.isInteger(k) || k < 1 || k > 100) throw Error("k");
  const id = x => typeof x === "string" && x.trim() === x && x.length > 0;
  function parse(text, reference) {
    if (text.length > 2000000) throw Error("size");
    let rows;
    try {
      rows = JSON.parse(text);
      if (!Array.isArray(rows)) rows = [rows];
    } catch {
      try { rows = text.trim().split(/\r?\n/).map(line => JSON.parse(line)); }
      catch { throw Error(reference ? "before" : "after"); }
    }
    if (!rows.length || rows.length > 5000) throw Error("size");
    const out = new Map();
    for (const row of rows) {
      if (!id(row?.id) || !Array.isArray(row.retrieved) || !row.retrieved.every(id))
        throw Error(reference ? "before" : "after");
      if (out.has(row.id)) throw Error("duplicate");
      if (reference || row.relevant !== undefined) {
        if (!Array.isArray(row.relevant) || !row.relevant.length || !row.relevant.every(id))
          throw Error("labels");
      }
      out.set(row.id, {id:row.id, relevant:row.relevant && [...new Set(row.relevant)].sort(), retrieved:row.retrieved.slice(0,k)});
    }
    return out;
  }
  const a = parse(before, true), b = parse(after, false);
  if (a.size !== b.size) throw Error("pairs");
  const cases = [];
  let oldMean = 0, newMean = 0;
  for (const row of a.values()) {
    const next = b.get(row.id);
    if (!next) throw Error("pairs");
    if (next.relevant && JSON.stringify(next.relevant) !== JSON.stringify(row.relevant)) throw Error("drift");
    const labels = new Set(row.relevant);
    const rank = hits => hits.findIndex(x => labels.has(x)) + 1;
    const oldRank = rank(row.retrieved), newRank = rank(next.retrieved);
    const oldSet = new Set(row.retrieved.filter(x => labels.has(x)));
    const newSet = new Set(next.retrieved.filter(x => labels.has(x)));
    const lost = [...oldSet].filter(x => !newSet.has(x));
    const gained = [...newSet].filter(x => !oldSet.has(x));
    const failed = lost.length > 0 || (oldRank > 0 && (!newRank || newRank > oldRank));
    oldMean += oldSet.size / labels.size;
    newMean += newSet.size / labels.size;
    cases.push({id:row.id, oldRank, newRank, lost, gained, failed});
  }
  return {baseline:[...a.values()], cases, oldMean:oldMean/a.size, newMean:newMean/a.size,
    failures:cases.filter(c=>c.failed).length};
}

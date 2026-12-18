import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync, writeFileSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
const cli=fileURLToPath(new URL("./cloud/cli/release.js",import.meta.url));
const row={id:"private",relevant:["a","b"],retrieved:["a","b"],k:2};
for(const [name,data,status] of [
 ["stable",row,0],["lost",{...row,retrieved:["a","a"]},1],
 ["rank drop",{...row,relevant:undefined,retrieved:["z","a"]},1],
 ["invalid","bad",2],["label drift",{...row,relevant:["x"]},2],
 ["different cutoff",{...row,k:3},2],["duplicate",[row,row],2],
 ["missing query",{...row,id:"other"},2],
 ["jsonl",[row,{...row,id:"two"}],0],
 ["same recall lower rank",{...row,relevant:["a"],retrieved:["z","a"]},1]
])test(name,()=>{
 const cwd=mkdtempSync(join(tmpdir(),"memora-"));
 try {
  const json=JSON.stringify;
  writeFileSync(join(cwd,"before"), name==="jsonl"?data.map(x=>json(x)).join("\n"):json(name==="same recall lower rank"?{...row,relevant:["a"]}:row));
  writeFileSync(join(cwd,"after"),json(data));
  const r=spawnSync(process.execPath,[cli,"--github","--ranked","before","after"],{cwd,encoding:"utf8",env:{GITHUB_OUTPUT:join(cwd,"out"),GITHUB_STEP_SUMMARY:join(cwd,"summary")}});
  assert.equal(r.status,status,r.stderr);
  const output=readFileSync(join(cwd,"out"),"utf8");
  assert.ok(output.includes("status="+["PASS","FAIL","INVALID"][status]));
  assert.doesNotMatch(output+r.stdout+r.stderr+readFileSync(join(cwd,"summary"),"utf8"),/private/);
  if(name==="same recall lower rank")assert.match(output,/recallBefore=1\nrecallAfter=1\nrankDrops=1/);
 } finally {rmSync(cwd,{recursive:true,force:true})}
});

// Run the composite action's actual shell, not a copy, so early exits cannot
// silently bypass status outputs and the step summary.
for (const [name, baseline, k, expected] of [
  ["k without baseline", "", "2", "INVALID"],
  ["project without k", "", "", "INVALID"],
  ["ranked pass", "before", "2", "PASS"],
]) test(`composite reports ${name}`, () => {
  const cwd=mkdtempSync(join(tmpdir(),"memora-composite-"));
  try {
    const actionDir=fileURLToPath(new URL(".",import.meta.url));
    const action=readFileSync(join(actionDir,"action.yml"),"utf8");
    const match=action.match(/\n      run: \|\n((?: {8}.*\n?)*)/);
    assert.ok(match, "missing composite shell");
    const script=match[1].replace(/^ {8}/gm,"");
    writeFileSync(join(cwd,"before"),JSON.stringify(row));
    writeFileSync(join(cwd,"after"),JSON.stringify(row));
    const output=join(cwd,"out"), summary=join(cwd,"summary");
    const r=spawnSync("bash",["-eo","pipefail","-c",script],{cwd,encoding:"utf8",env:{
      ...process.env, GITHUB_ACTION_PATH:actionDir, GITHUB_OUTPUT:output,
      GITHUB_STEP_SUMMARY:summary, MEMORA_BASELINE:baseline, MEMORA_K:k,
      MEMORA_PROJECT:"missing-project.json", MEMORA_CANDIDATE:"after",
    }});
    assert.equal(r.status, expected==="PASS" ? 0 : 2, r.stderr);
    assert.match(readFileSync(output,"utf8"),new RegExp(`^status=${expected}$`,"m"));
    assert.match(readFileSync(summary,"utf8"),new RegExp(`Memora release gate · ${expected}`));
    if(name==="k without baseline") assert.match(r.stderr,/k requires baseline/);
  } finally {rmSync(cwd,{recursive:true,force:true})}
});

import {integrity} from "./cloud/src/integrityV1.js";
const vectors=[
 [["v","n"],["v","n"],"PASS"],
 [["v","n"],["v","x"],"BLOCK","forbidden"],
 [["n"],["n"],"BLOCK","missing_required"],
 [["v","n"],["n","v"],"BLOCK","rank_drop"],
 [["v"],[],"BLOCK","lost_evidence"],
 [null,["v"],"HOLD","missing_run"],
 [["v"],["v"],"HOLD","missing_anchor",null],
 [["v"],["v"],"BLOCK","invalid_anchor",false],
];
for(const [before,after,status,reason,anchors_valid=true] of vectors){
 test("Integrity v1 "+(reason||status),()=>{
 const d=integrity({version:1,k:2,cases:[{id:"q",required:["v"],forbidden:["x"],before,after,anchors_valid}]});
 assert.equal(d.decision,status);
 if(reason)assert.ok(d.reasons.includes(reason));
 });
}

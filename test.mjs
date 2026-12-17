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

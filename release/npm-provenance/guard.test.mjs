import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkPlan,checkManifest,expectedFiles,checkPack,checkContext,PACKAGE,REPO,REPO_ID,WORKFLOW } from "./guard.mjs";
const load=n=>JSON.parse(readFileSync(new URL("../../"+n,import.meta.url),"utf8"));
const v="0.1.7", plan={approval:"STAGE_INDEX_PROVENANCE_ONLY",version:v,commit:"a".repeat(40),tree:"b".repeat(40),archiveSha256:"c".repeat(64),node:"24.1.0",npm:"11.15.0"};
function fixture(){
  const pkg=load("package.json"),lock=load("package-lock.json"),server=load("server.json");
  pkg.version=lock.version=lock.packages[""].version=server.version=server.packages[0].version=v;
  return [pkg,lock,server,v];
}
const files=["package.json","README.md","README.uk.md","server.json","LICENSE","src/index.mjs"];
const row=path=>"100644 blob "+"a".repeat(40)+"\t"+path;
const packet=[{name:PACKAGE,version:v,filename:"ramirkoz-project-consulting-mcp-"+v+".tgz",files:files.map(path=>({path}))}];
const env={GITHUB_REPOSITORY:REPO,GITHUB_REPOSITORY_ID:REPO_ID,GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",GITHUB_WORKFLOW_REF:REPO+"/"+WORKFLOW+"@refs/heads/main",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:plan.commit};
const source={commit:plan.commit,tree:plan.tree,clean:true,node:plan.node,npm:plan.npm,projectNpmrc:false};
test("exact new stable version, owner phrase, pins and supported toolchain",()=>{
  checkPlan(plan);
  for (const change of [{version:"0.1.6"},{version:"0.1.5"},{version:"0.1.7-beta.1"},{approval:"GO"},{commit:"main"},{tree:"a"},{archiveSha256:"bad"},{node:"24"},{node:"22.14.0"},{npm:"11.5.1"}]) assert.throws(()=>checkPlan({...plan,...change}));
});
test("previously published baseline is never staged",()=>{
  assert.throws(()=>checkPlan({...plan,version:"0.1.6"}));
  assert.throws(()=>checkPlan({...plan,version:"0.0.0"}));
});
test("package lock and public registry descriptor match the future version",()=>checkManifest(...fixture()));
test("deny lifecycle, publish override, private repo, or expanded package files",()=>{
  for (const mutate of [p=>p.scripts.prepack="echo untrusted",p=>p.publishConfig={tag:"latest"},p=>p.repository.url="https://github.com/other/private.git",p=>p.files.push("release"),p=>p.bundleDependencies=["private"]]){
    const f=fixture();mutate(f[0]);assert.throws(()=>checkManifest(...f));
  }
});
test("deny lock and descriptor drift",()=>{
  let f=fixture();f[1].packages[""].version="0.1.6";assert.throws(()=>checkManifest(...f));
  f=fixture();f[2].packages[0].version="0.1.6";assert.throws(()=>checkManifest(...f));
});
test("allow only reviewed regular tracked files; deny unsafe src paths",()=>{
  assert.deepEqual(expectedFiles([...files.map(row),row("docs/x.md")]),[...files].sort());
  assert.throws(()=>expectedFiles([...files.map(row),"120000 blob "+"a".repeat(40)+"\tsrc/link.mjs"]));
  assert.throws(()=>expectedFiles([...files.map(row),row("src/private.json")]));
  assert.throws(()=>expectedFiles(files.slice(1).map(row)));
});
test("archive identity, exact allowlist and independently approved digest",()=>{
  checkPack(plan,packet,files,plan.archiveSha256);
  assert.throws(()=>checkPack(plan,packet,files,"d".repeat(64)));
  assert.throws(()=>checkPack(plan,[{...packet[0],files:[...packet[0].files,{path:".npmrc"}]}],files,plan.archiveSha256));
  assert.throws(()=>checkPack(plan,[{...packet[0],filename:"../wrong.tgz"}],files,plan.archiveSha256));
});
test("manual main first run and exact approved source/toolchain only",()=>{
  checkContext(plan,env,source);
  for(const change of [{GITHUB_REF:"refs/heads/dev"},{GITHUB_EVENT_NAME:"push"},{GITHUB_REPOSITORY_ID:"other"},{GITHUB_RUN_ATTEMPT:"2"},{GITHUB_SHA:"bad"},{NODE_AUTH_TOKEN:"synthetic"},{NPM_CONFIG_PROVENANCE_FILE:"synthetic"}]) assert.throws(()=>checkContext(plan,{...env,...change},source));
  for(const change of [{clean:false},{tree:"bad"},{node:"24.2.0"},{npm:"11.14.0"},{projectNpmrc:true}]) assert.throws(()=>checkContext(plan,env,{...source,...change}));
});
test("workflow example is stage-only with no test, install, push or tag trigger",()=>{
  const raw=readFileSync(new URL("stage-index-npm.yml.example",import.meta.url),"utf8");
  assert.match(raw,/workflow_dispatch:/);
  assert.match(raw,/environment: index-npm-stage/);
  assert.match(raw,/id-token: write/);
  assert.match(raw,/npm stage publish "\$archive" --ignore-scripts --provenance --access public --tag provenance-candidate/);
  assert.doesNotMatch(raw,/^\s*(push|pull_request|schedule|release):/m);
  assert.doesNotMatch(raw,/\bnpm (publish|test|ci|install|dist-tag|stage approve)\b/);
  assert.match(raw,/actions\/checkout@[a-f0-9]{40}/);
  assert.match(raw,/actions\/setup-node@[a-f0-9]{40}/);
});

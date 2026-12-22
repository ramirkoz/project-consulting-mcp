// Release-only guard; no network, installation, test execution or publishing.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const PACKAGE = "@ramirkoz/project-consulting-mcp";
export const REPO = "ramirkoz/project-consulting-mcp";
export const REPO_ID = "1453011984";
export const WORKFLOW = ".github/workflows/stage-index-npm.yml";
export const STAGE_TAG = "provenance-candidate";
export const BASE_VERSION = "0.1.6";
const SOURCE_FILES = ["src", "README.md", "README.uk.md", "server.json", "LICENSE"];
const ROOT_FILES = ["package.json", "README.md", "README.uk.md", "server.json", "LICENSE"];
const SCRIPTS = { test: "node --test tests/*.test.mjs", check: "node --check src/index.mjs && node --test tests/*.test.mjs" };
const fail = (condition, message) => { if (!condition) throw new Error(message); };
function parts(v) {
  fail(typeof v === "string" && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v), "stable exact version required");
  const n = v.split(".").map(Number);
  fail(n.every(Number.isSafeInteger), "version out of range");
  return n;
}
function compare(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}
const sameList = (a,b) => Array.isArray(a) && a.length === b.length && [...a].sort().every((v,i)=>v===[...b].sort()[i]);
const exactKeys = (x, keys) => x && typeof x === "object" && sameList(Object.keys(x), keys);
const sha = (v, n) => typeof v === "string" && v.length === n && /^[a-f0-9]+$/.test(v);

export function checkPlan(p) {
  fail(p && p.approval === "STAGE_INDEX_PROVENANCE_ONLY", "separate stage approval required");
  fail(compare(p.version, BASE_VERSION) > 0, "existing/older release cannot be staged");
  fail(sha(p.commit, 40) && sha(p.tree, 40) && sha(p.archiveSha256, 64), "exact source and archive pins required");
  fail(parts(p.node)[0] === 24, "exact Node 24 patch required");
  fail(parts(p.npm)[0] === 11 && compare(p.npm, "11.15.0") >= 0, "stage requires npm 11.15.0+ in major 11");
}

export function checkManifest(pkg, lock, server, version) {
  fail(pkg?.name === PACKAGE && pkg.version === version, "package identity/version");
  fail(pkg.repository?.type === "git" && pkg.repository?.url === "https://github.com/"+REPO+".git", "public source repository mismatch");
  fail(pkg.type === "module" && pkg.engines?.node === ">=20", "unexpected runtime contract");
  fail(exactKeys(pkg.bin, ["project-consulting-mcp"]) && pkg.bin["project-consulting-mcp"] === "src/index.mjs", "unexpected bin");
  fail(sameList(pkg.files, SOURCE_FILES), "unexpected package files");
  fail(exactKeys(pkg.scripts, Object.keys(SCRIPTS)) && Object.entries(SCRIPTS).every(([k,v])=>pkg.scripts[k]===v), "unexpected scripts or lifecycle");
  for (const key of ["publishConfig","private","workspaces","bundledDependencies","bundleDependencies","os","cpu"]) {
    fail(!Object.hasOwn(pkg, key), "unexpected package option: "+key);
  }
  fail(pkg.license === "MIT" && pkg.mcpName === "io.github.ramirkoz/project-consulting", "publisher identity mismatch");
  fail(lock?.name === PACKAGE && lock.version === version && lock.lockfileVersion === 3 &&
       lock.packages?.[""]?.name === PACKAGE && lock.packages[""].version === version, "lock version parity");
  for (const key of ["dependencies","devDependencies","bin","engines"]) {
    const x=pkg[key], y=lock.packages[""][key];
    fail(exactKeys(y,Object.keys(x)) && Object.entries(x).every(([k,v])=>y[k]===v), "lock root mismatch: "+key);
  }
  fail(server?.name === pkg.mcpName && server.version === version && server.repository?.url === "https://github.com/"+REPO &&
       server.packages?.length === 1 && server.packages[0].identifier === PACKAGE &&
       server.packages[0].version === version && server.packages[0].registryType === "npm" &&
       server.packages[0].transport?.type === "stdio", "server descriptor parity");
}

// Validate exact release source, including allowed paths. Any additional src files
// must be reviewed as part of the next release; no symlink or submodule admitted.
export function expectedFiles(entries) {
  const paths = [];
  for (const entry of entries) {
    const m = /^(\d+) (blob|tree|commit) [a-f0-9]{40}\t(.+)$/.exec(entry);
    fail(m, "unexpected git tree listing");
    const path = m[3];
    if (!ROOT_FILES.includes(path) && !path.startsWith("src/")) continue;
    fail(m[2] === "blob" && /^(100644|100755)$/.test(m[1]), "unsafe tracked package path");
    fail(ROOT_FILES.includes(path) || /^src\/[a-z0-9-]+\.mjs$/.test(path), "unexpected source path");
    paths.push(path);
  }
  fail(ROOT_FILES.every(x=>paths.includes(x)) && paths.includes("src/index.mjs"), "missing package root files");
  fail(new Set(paths).size === paths.length, "duplicate package path");
  return paths.sort();
}

export function checkPack(p, result, expected, digest) {
  fail(Array.isArray(result) && result.length === 1, "expected exactly one npm pack");
  const item=result[0], name="ramirkoz-project-consulting-mcp-"+p.version+".tgz";
  fail(item.name === PACKAGE && item.version === p.version && item.filename === name, "archive identity mismatch");
  fail(Array.isArray(item.files) && sameList(item.files.map(x=>x.path),expected), "archive member mismatch");
  fail(digest === p.archiveSha256, "archive differs from HostPro accepted digest");
  return name;
}

export function checkContext(p, env, source) {
  fail(env.GITHUB_REPOSITORY === REPO && env.GITHUB_REPOSITORY_ID === REPO_ID &&
       env.GITHUB_EVENT_NAME === "workflow_dispatch" && env.GITHUB_REF === "refs/heads/main" &&
       env.GITHUB_WORKFLOW_REF === REPO+"/"+WORKFLOW+"@refs/heads/main" &&
       env.GITHUB_RUN_ATTEMPT === "1", "not an authorized first manual main run");
  fail(env.GITHUB_SHA === p.commit && source.commit === p.commit && source.tree === p.tree && source.clean, "source mismatch or dirty checkout");
  fail(source.node === p.node && source.npm === p.npm, "toolchain differs from HostPro acceptance");
  fail(!env.NODE_AUTH_TOKEN && !env.NPM_TOKEN && !env.NPM_CONFIG_PROVENANCE_FILE &&
       !env.npm_config_provenance_file, "unexpected explicit auth/provenance override");
  fail(!source.projectNpmrc, "unexpected project npm configuration");
}

function fromEnv(e) {
  return { approval:e.APPROVAL, version:e.APPROVED_VERSION, commit:e.APPROVED_COMMIT,
    tree:e.APPROVED_TREE, archiveSha256:e.APPROVED_ARCHIVE_SHA256,
    node:e.APPROVED_NODE_VERSION, npm:e.APPROVED_NPM_VERSION };
}
const git = (...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const json = path=>JSON.parse(readFileSync(path,"utf8"));

function main() {
  const mode=process.argv[2], p=fromEnv(process.env);
  fail(mode === "preflight" || mode === "archive", "invalid release guard mode");
  checkPlan(p);
  checkContext(p,process.env,{
    commit:git("rev-parse","HEAD"),
    tree:git("rev-parse","HEAD^{tree}"),
    clean:git("status","--porcelain","--untracked-files=all")==="",
    node:process.version.slice(1),
    npm:execFileSync("npm",["--version"],{encoding:"utf8"}).trim(),
    projectNpmrc:existsSync(".npmrc")
  });
  checkManifest(json("package.json"),json("package-lock.json"),json("server.json"),p.version);
  const expected=expectedFiles(git("ls-tree","-r","HEAD").split("\n"));
  if(mode==="archive") {
    const dir=resolve(process.argv[3] || "");
    const result=json(join(dir,"pack.json"));
    const filename="ramirkoz-project-consulting-mcp-"+p.version+".tgz";
    const path=join(dir,filename);
    fail(lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink(), "archive is not a regular file");
    const digest=createHash("sha256").update(readFileSync(path)).digest("hex");
    checkPack(p,result,expected,digest);
    console.log("APPROVED_ARCHIVE_SHA256="+digest);
  } else console.log("INDEX_RELEASE_PREFLIGHT=PASS");
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try { main(); } catch(e){ console.error("INDEX_RELEASE_STOP: "+e.message); process.exitCode=1; }
}

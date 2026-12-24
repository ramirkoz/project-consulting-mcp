// P36.1 in MCP 0.1.7: optional templates on index_installation_metadata. Synthetic fixture generated
// from the Index API template builder for the same publisher declaration used in installation-metadata.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {installationMetadata} from '../src/index-tools.mjs';

const name='io.github.ramirkoz/project-consulting';
const proof='publisher_declared_installation_metadata_only';
const flags={installationVerified:false,currentUptimeVerified:false,taskSuccessVerified:false};
const item={name,version:'0.1.3',sourceCode:'MCP_OFFICIAL_REGISTRY',sourceUrl:'https://registry.modelcontextprotocol.io/v0.1/servers?search='+encodeURIComponent(name),retrievedAt:'2026-11-24T16:00:00.000Z',packages:[{registryType:'npm',identifier:'@ramirkoz/project-consulting-mcp',version:'0.1.3',registryBaseUrl:null,runtimeHint:null,transport:{type:'stdio',url:null,headers:null,urlTemplateDeclared:false,authMode:null},environmentVariables:null,runtimeArgumentCount:null,packageArgumentCount:null,publisherFileSha256:null}],remotes:null,packageCount:1,remoteCount:null,projectionLimited:true,proof,...flags,securityCertificationVerified:false,installCommand:null,authMode:null,publisherStatus:'active'};
const templates={"version":"pcdf-p36-templates-v1","documentedAt":"2026-12-22","serverKey":"project-consulting","clients":["claude_code","claude_desktop","claude_connector","vscode","codex","gemini_cli","cline","zed","devin"],"unknownClients":[{"client":"cursor","reason":"official_documentation_unavailable"}],"options":[{"id":"package:0","kind":"package","deployment":"local","registryType":"npm","identifier":"@ramirkoz/project-consulting-mcp","version":"0.1.3","transport":"stdio","environment":[],"headers":[],"incomplete":false,"incompleteReasons":[],"notes":[],"templates":{"claude_code":{"available":true,"format":"json","file":".mcp.json","content":{"mcpServers":{"project-consulting":{"type":"stdio","command":"npx","args":["-y","@ramirkoz/project-consulting-mcp@0.1.3"]}}},"scope":"project","secretReference":"${VAR}","cli":null},"claude_desktop":{"available":true,"format":"json","file":"claude_desktop_config.json","content":{"mcpServers":{"project-consulting":{"command":"npx","args":["-y","@ramirkoz/project-consulting-mcp@0.1.3"]}}},"paths":{"macos":"~/Library/Application Support/Claude/claude_desktop_config.json","windows":"%APPDATA%\\Claude\\claude_desktop_config.json","linux":"~/.config/Claude/claude_desktop_config.json"},"secretReference":null},"claude_connector":{"available":false,"reason":"local_package_not_a_connector"},"vscode":{"available":true,"format":"json","file":".mcp.json","content":{"mcpServers":{"project-consulting":{"type":"stdio","command":"npx","args":["-y","@ramirkoz/project-consulting-mcp@0.1.3"]}}},"scope":"workspace","secretReference":"${VAR}"},"codex":{"available":true,"format":"toml","file":".codex/config.toml","content":"[mcp_servers.project-consulting]\ncommand = \"npx\"\nargs = [\"-y\", \"@ramirkoz/project-consulting-mcp@0.1.3\"]\n","scope":"trusted project","secretReference":"env_vars (names only)"},"gemini_cli":{"available":true,"format":"json","file":".gemini/settings.json","content":{"mcpServers":{"project-consulting":{"command":"npx","args":["-y","@ramirkoz/project-consulting-mcp@0.1.3"]}}},"scope":"project","secretReference":"${VAR} in env"},"cline":{"available":true,"format":"json","file":"cline_mcp_settings.json","content":{"mcpServers":{"project-consulting":{"command":"npx","args":["-y","@ramirkoz/project-consulting-mcp@0.1.3"]}}},"secretReference":null},"zed":{"available":true,"format":"json","file":"settings.json","content":{"context_servers":{"project-consulting":{"command":"npx","args":["-y","@ramirkoz/project-consulting-mcp@0.1.3"]}}},"secretReference":null},"devin":{"available":true,"format":"json","file":".devin/mcp_config.json","content":{"mcpServers":{"project-consulting":{"command":"npx","args":["-y","@ramirkoz/project-consulting-mcp@0.1.3"]}}},"scope":"project","secretReference":"${env:VAR}"}}}],"optionsCapped":false,"placeholders":"Replace <SET_…>, <VERSION> and <SET_URL> locally. ${VAR} and ${env:VAR} read the user environment at runtime; never commit secret values.","proof":"publisher_declared_installation_metadata_only","installationVerified":false,"authenticationVerified":false,"taskSuccessVerified":false,"commandExecuted":false,"secretsIncluded":false};
const envelope={ok:true,name,free:true,paymentRequired:false,proof,...flags,found:true,item};
const response=x=>({ok:true,json:async()=>x});

test('0.1.7 templates: true is sent only when requested and the bounded template contract is returned',async()=>{
 const bodies=[];
 const fetchImpl=async(url,opts)=>{const b=JSON.parse(opts.body);bodies.push(b);return response(b.templates===true?{...envelope,templates}:envelope);};
 const withT=await installationMetadata({name,templates:true,liveChecks:false,qualitySignals:false},{fetchImpl});
 assert.notEqual(withT.isError,true);
 assert.deepEqual(withT.structuredContent.templates,templates);
 assert.match(withT.content[0].text,/never run them automatically/);
 const plain=await installationMetadata({name,liveChecks:false,qualitySignals:false},{fetchImpl});
 assert.notEqual(plain.isError,true);assert.equal('templates' in plain.structuredContent,false);
 const off=await installationMetadata({name,templates:false,liveChecks:false,qualitySignals:false},{fetchImpl});
 assert.notEqual(off.isError,true);assert.equal('templates' in off.structuredContent,false);
 assert.deepEqual(bodies,[{name,templates:true},{name},{name}]);
});
test('0.1.7 templates input is strict and checked before any request',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return response(envelope);};
 for(const args of [{name,templates:'yes'},{name,templates:1},{name,templates:true,extra:1},{templates:true}])
  assert.equal((await installationMetadata(args,{fetchImpl})).isError,true);
 assert.equal(calls,0);
});
test('0.1.7 template responses fail closed on drift, unsafe flags or a mismatch with the request',async()=>{
 const run=(x,args={name,templates:true,liveChecks:false,qualitySignals:false})=>installationMetadata(args,{fetchImpl:async()=>response(x)});
 assert.equal((await run({...envelope,found:false,item:null,templates:null})).structuredContent.templates,null);
 const bad=[
  envelope,
  {...envelope,templates:null},
  {...envelope,templates:{...templates,commandExecuted:true}},
  {...envelope,templates:{...templates,secretsIncluded:true}},
  {...envelope,templates:{...templates,installationVerified:true}},
  {...envelope,templates:{...templates,version:'pcdf-p36-templates-v2'}},
  {...envelope,templates:{...templates,extra:'x'}},
  {...envelope,templates:{...templates,options:Array(9).fill(templates.options[0])}},
  {...envelope,found:false,item:null,templates}
 ];
 for(const x of bad)assert.equal((await run(x)).isError,true);
 assert.equal((await run({...envelope,templates},{name,liveChecks:false,qualitySignals:false})).isError,true,'templates without a request');
});

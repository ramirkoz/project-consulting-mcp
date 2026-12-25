#!/usr/bin/env node
// Builds the ZIP for the plugin directory of ChatGPT and Codex. The source is the published folder plugins/project-consulting-index;
// only two things are added: the note that the server needs no sign-in, and the review material from scripts/openai-review.json.
// Usage: node scripts/build-openai-plugin.mjs <file.zip>
import {readFileSync,writeFileSync} from 'node:fs';
import {crc32,deflateRawSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
const dir=new URL('../plugins/project-consulting-index/',import.meta.url);
const COPIED=['LICENSE','assets/icon-dark.png','assets/icon.png','skills/find-mcp-server/SKILL.md'];
const json=o=>Buffer.from(JSON.stringify(o,null,2)+'\n');
const source=p=>{const data=readFileSync(new URL(p,dir));return p.endsWith('.png')?data:Buffer.from(data.toString('utf8').replace(/\r\n/g,'\n'));};
export function packageFiles(){
 const manifest=JSON.parse(readFileSync(new URL('plugin.json',dir),'utf8')),mcp=JSON.parse(readFileSync(new URL('mcp.json',dir),'utf8'));
 Object.assign(manifest.extensions['com.openai'],JSON.parse(readFileSync(new URL('openai-review.json',import.meta.url),'utf8')));
 for(const server of Object.values(mcp.mcpServers))server.extensions={'com.openai':{auth:{type:'none'}}};
 return new Map([['plugin.json',json(manifest)],['mcp.json',json(mcp)],...COPIED.map(p=>[p,source(p)])]);
}
// A plain ZIP with fixed dates: the same sources always give the same bytes.
export function zip(files){
 const parts=[],central=[];let offset=0;
 for(const [name,data] of files){
  const path=Buffer.from(name),body=deflateRawSync(data,{level:9}),head=Buffer.alloc(26);
  head.writeUInt16LE(20,0);head.writeUInt16LE(0x800,2);head.writeUInt16LE(8,4);head.writeUInt16LE(0,6);head.writeUInt16LE(0x21,8);
  head.writeUInt32LE(crc32(data),10);head.writeUInt32LE(body.length,14);head.writeUInt32LE(data.length,18);head.writeUInt16LE(path.length,22);
  const local=Buffer.concat([Buffer.from('PK\x03\x04','latin1'),head,path,body]),entry=Buffer.alloc(14);
  entry.writeUInt32LE(offset,10);
  central.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00','latin1'),head,entry,path]));
  parts.push(local);offset+=local.length;
 }
 const list=Buffer.concat(central),end=Buffer.alloc(22);
 end.write('PK\x05\x06',0,'latin1');end.writeUInt16LE(files.size,8);end.writeUInt16LE(files.size,10);end.writeUInt32LE(list.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...parts,list,end]);
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 if(!process.argv[2]){console.error('Usage: node scripts/build-openai-plugin.mjs <file.zip>');process.exit(1);}
 const files=packageFiles(),data=zip(files);
 writeFileSync(process.argv[2],data);
 for(const [name,body] of files)console.log(String(body.length).padStart(7)+'  '+name);
 console.log('ZIP '+data.length+' bytes');
}

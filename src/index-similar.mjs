// Read-only "similar servers": alternatives to one exact MCP server, found through the public words of its own listing.
// Each key term is searched on its own (the Index ANDs query words), candidates are ranked by how many terms they share.
// Publisher metadata only: no installation, uptime, safety or task-success verification.
import * as z from 'zod/v4';
import {requestJson,indexFullTextOutputSchema} from './index-full-text.mjs';
import {listingLine,numbered,facts,UNTRUSTED} from './result-text.mjs';
import {withKnownOrder} from './search-order.mjs';
const NAME=/^[A-Za-z0-9][A-Za-z0-9./_:-]{1,159}$/;
const ENDPOINT='/index-agent/v1/agent-fts-search';
const STOP=new Set(('a an and are as at be by can for from has have how in into is it its of on or that the this to via with your you '+
  'mcp server servers model context protocol tool tools ai agent agents llm llms claude chatgpt openai assistant assistants '+
  'api apis app apps service services platform official simple based support supports using use uses allows allow lets let '+
  'provides provide enables enable access integration integrations integrate client clients connect connects connector '+
  'data info information manage managing management create get list read write run runs more any all other new also '+
  'remote local package packages version latest github com io dev ai net org www http https '+
  'free open source fast easy best powerful secure smart simple tool stdio cli sse streamable json csv yaml typescript python '+
  'node nodejs rust golang javascript docker npm npx pypi uvx cloud web online your own lightweight owner owners user users '+
  'team teams people anyone everyone without within across through').split(/\s+/));
const word=/[\p{L}\p{N}]+/gu;
export const indexSimilarInputSchema=z.strictObject({
  name:z.string().regex(NAME).describe('Exact MCP server name, such as io.github.owner/server.'),
  limit:z.number().int().min(1).max(12).default(8).describe('Number of candidates.')
});
const item=z.object({name:z.string(),title:z.string(),status:z.string(),description:z.string(),sharedTerms:z.array(z.string()).max(5)});
export const indexSimilarOutputSchema=z.object({
  ok:z.literal(true),source:z.object({name:z.string(),title:z.string(),status:z.string()}),terms:z.array(z.string()).max(5),
  count:z.number().int().min(0).max(12),items:z.array(item).max(12),similarityBasis:z.literal('shared_public_listing_terms'),
  proof:z.literal('publisher_declared_installation_metadata_only'),installationVerified:z.literal(false),taskSuccessVerified:z.literal(false)
});
const fail=(error,message)=>({isError:true,structuredContent:{error,message},content:[{type:'text',text:error+': '+message}]});
// Key terms: the product part of the name first (after the last "/"), then the title, then the description.
export function keyTerms(listing,max=5){
  const product=String(listing.name).split('/').pop();
  const out=[];
  for(const text of [product,listing.title,listing.description])
    for(const w of (String(text??'').normalize('NFKC').toLowerCase().match(word)??[])){
      if(w.length<3||w.length>32||/^\d+$/.test(w)||STOP.has(w)||out.includes(w))continue;
      out.push(w);if(out.length>=max)return out;
    }
  return out;
}
async function fts(fetchImpl,search,limit){
  const r=await requestJson(fetchImpl,ENDPOINT,JSON.stringify({search,limit}));
  if(r.error)return {error:r.error};
  const p=indexFullTextOutputSchema.safeParse(withKnownOrder(r.value));
  if(!p.success||p.data.count!==p.data.items.length)return {error:'INVALID_INDEX_RESPONSE'};
  return {value:p.data};
}
export async function similarServers(args,{fetchImpl=globalThis.fetch}={}){
  const parsed=indexSimilarInputSchema.safeParse(args??{});
  if(!parsed.success)return fail('INVALID_ARGUMENTS','Use one exact MCP server name and optional limit 1–12.');
  const {name,limit}=parsed.data;
  try{
    const exact=await fts(fetchImpl,name,1);
    if(exact.error)return fail(exact.error,'Index search unavailable. No automatic retry.');
    const listing=exact.value.items.find(x=>x.name===name);
    if(!listing)return fail('NOT_FOUND','No MCP server with this exact name is in the Index catalog.');
    const terms=keyTerms(listing);
    const seen=new Map();
    let order=0;
    for(const t of terms){
      const r=await fts(fetchImpl,t,24);
      if(r.error){if(seen.size)break;return fail(r.error,'Index search unavailable. No automatic retry.');}
      for(const x of r.value.items){
        if(x.name===name||x.status==='deleted'||seen.has(x.name))continue;
        const text=(x.name+' '+x.title+' '+x.description).toLowerCase();
        seen.set(x.name,{name:x.name,title:x.title,status:x.status,description:x.description.slice(0,300),
          sharedTerms:terms.filter(k=>text.includes(k)),order:order++});
      }
    }
    // With three or more terms, a single shared word is usually noise: require two when any candidate has them.
    const need=terms.length>=3&&[...seen.values()].some(x=>x.sharedTerms.length>=2)?2:1;
    const items=[...seen.values()].filter(x=>x.sharedTerms.length>=need)
      .sort((a,b)=>b.sharedTerms.length-a.sharedTerms.length||(a.status==='active'?0:1)-(b.status==='active'?0:1)||a.order-b.order)
      .slice(0,limit).map(({order,...x})=>x);
    const value={ok:true,source:{name,title:listing.title,status:listing.status},terms,count:items.length,items,
      similarityBasis:'shared_public_listing_terms',proof:'publisher_declared_installation_metadata_only',installationVerified:false,taskSuccessVerified:false};
    return {structuredContent:value,content:[{type:'text',text:'Similar to '+name+': '+items.length+' candidates sharing listing terms ('+(terms.join(', ')||'none')+'). '+UNTRUSTED+
      (items.length?'\n'+numbered(items,x=>listingLine(x)+' ['+facts(['shared terms: '+x.sharedTerms.join(', '),x.status==='active'?null:'listing status: '+x.status])+']'):'')}]};
  }catch{return fail('INDEX_UNAVAILABLE','Index request failed. No automatic retry.');}
}

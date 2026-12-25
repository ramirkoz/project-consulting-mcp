// Why a full-text result stands where it stands (Index API since its order pcdf-p44-order-v1). Facts behind the place, not a
// recommendation. All of it is optional: an Index without these facts answers as before, and a changed shape drops the facts,
// never the search. Names of fields and faults are bounded by a pattern, so the Index may add one under the same contract.
import * as z from 'zod/v4';
const id=z.string().regex(/^[a-z][a-z0-9_]{2,47}$/);
const count=z.number().int().min(0).max(1_000_000_000);
export const searchOrderSchema=z.object({
 version:z.string().regex(/^[a-z0-9][a-z0-9-]{2,47}$/),
 method:z.string().regex(/^https:\/\/pc\.zp\.ua\/[a-z0-9/_-]{1,100}$/).describe('Page with every rule of the order and its weight.'),
 catalogGeneratedAt:z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/),
 wordsInNoListing:z.number().int().min(0).max(12).optional().describe('How many words of the search stand in no listing. They were left out when other words remained.')
});
export const orderedBySchema=z.object({
 matched:z.array(id).max(12).describe('Public fields that hold words of the search.'),
 matchedTools:z.array(z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.:/-]{0,63}$/)).max(5).describe('Tool names with words of the search, as the Index\u2019s own live check listed them.'),
 publisherNameAsked:z.boolean().describe('The search names the publisher of this server. A match of names, not a proof of identity.'),
 ownRepositoryStars:count.nullable().describe('GitHub stars of the declared repository when it belongs to the publisher; null otherwise.'),
 serversSharingRepository:count.nullable().describe('How many listed servers declare the same repository.'),
 fault:id.nullable().describe('A checked fault that moved the server down.')
});
export const candidatePoolSchema=z.object({considered:count,limit:count,excluded:z.record(z.string().regex(/^[A-Za-z]{3,40}$/),count)});
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const without=(o,key)=>{const {[key]:_,...rest}=o;return rest;};
// The answer with these facts when all of them have the known shape, otherwise the same answer without them.
export function withKnownOrder(p){
 if(!isObject(p)||!Array.isArray(p.items))return p;
 let out=p;
 if(!searchOrderSchema.safeParse(p.order).success||!p.items.every(x=>orderedBySchema.safeParse(x?.orderedBy).success))
  out={...without(p,'order'),items:p.items.map(x=>isObject(x)?without(x,'orderedBy'):x)};
 const pool=isObject(p.refinement)?p.refinement.candidatePool:undefined;
 return pool===undefined||candidatePoolSchema.safeParse(pool).success?out:{...out,refinement:without(p.refinement,'candidatePool')};
}
export const orderText=p=>p.order?' Ordered by published rules, no paid places: '+p.order.method:'';
// A product nobody lists must not look like an answered question.
export const unlistedText=p=>{const n=p.order?.wordsInNoListing??0;return n?' '+(n===1?'1 word of the search stands':n+' words of the search stand')+' in no listing'+(p.count?' and played no part.':'.'):'';};
// The facts of one result that its other parts do not say. Faults already stand in the live check and the quality warnings.
export const orderedByParts=o=>o?[o.publisherNameAsked?'publisher has the name asked for':null,
 o.ownRepositoryStars===null?null:'own repository: '+o.ownRepositoryStars.toLocaleString('en-US')+(o.ownRepositoryStars===1?' star':' stars'),
 o.matchedTools.length?'matching tools: '+o.matchedTools.join(', '):null]:[];

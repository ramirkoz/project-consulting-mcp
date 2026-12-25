// What an agent or a person types, in the form the Index takes: other punctuation becomes a space, and a long question keeps
// its first whole words. An e-mail address, a "name=value" pair and the query of a web address find no server and may be
// private, so they never leave this process.
const OTHER=/[^\p{L}\p{N}_./: '\u2019\u02bc-]+/gu,WORD=/[\p{L}\p{N}]+/gu;
const PRIVATE=/=|[^\s@]@[^\s@]+\.\p{L}{2}/u,ADDRESS=/^(https?:\/\/[^?#]*)[?#].*$/iu;
const MAX_WORDS=12,MAX_LENGTH=160;
export function readSearch(typed){
 const given=String(typed??'').normalize('NFKC').split(/\s+/).map(part=>part.replace(ADDRESS,'$1')),open=given.filter(part=>!PRIVATE.test(part));
 const notes=open.length<given.length?['A part with an e-mail address or a "=" was left out of the search.']:[];
 const parts=open.join(' ').replace(OTHER,' ').split(' ').map(part=>[part,(part.match(WORD)??[]).length]).filter(([,words])=>words),kept=[];
 let words=0;
 for(const [part,n] of parts){
  if(words+n>MAX_WORDS||[...kept,part].join(' ').length>MAX_LENGTH)break;
  kept.push(part);words+=n;
 }
 if(kept.length&&kept.length<parts.length)notes.push('Only the first '+words+' words were searched.');
 return {term:kept.join(' '),notes};
}

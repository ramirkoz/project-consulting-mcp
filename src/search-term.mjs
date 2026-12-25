// What an agent or a person types, in the form the Index takes: other punctuation becomes a space, and a long question keeps
// its first whole words. An e-mail address, an access key, a "name=value" pair and the query of a web address find no server
// and may be private, so they never leave this process.
const OTHER=/[^\p{L}\p{N}_./: '\u2019\u02bc-]+/gu,WORD=/[\p{L}\p{N}]+/gu;
const PRIVATE=/=|[^\s@]@[^\s@]+\.\p{L}{2}/u;
// The beginnings by which well-known services mark their keys, followed by as many characters as a real key has.
const KEY=/(?<![\p{L}\p{N}_-])(?:sk-[\w-]{20}|[spr]k_(?:live|test)_\w{10}|whsec_\w{20}|gh[opsur]_\w{30}|github_pat_\w{20}|glpat-[\w-]{20}|xox[a-z]-[\w-]{10}|npm_\w{30}|hf_\w{30}|A[KS]IA[A-Z0-9]{16}|AIza[\w-]{30}|eyJ[\w-]{10}[\w-]*\.)/u;
const ADDRESS=/^(https?:\/\/[^?#]*)[?#].*$/iu;
const MAX_WORDS=12,MAX_LENGTH=160;
export function readSearch(typed){
 const given=String(typed??'').normalize('NFKC').split(/\s+/).map(part=>part.replace(ADDRESS,'$1')),open=given.filter(part=>!PRIVATE.test(part)&&!KEY.test(part));
 const notes=open.length<given.length?['A part that looks like an e-mail address, a key or a "name=value" pair was left out of the search.']:[];
 const parts=open.join(' ').replace(OTHER,' ').split(' ').map(part=>[part,(part.match(WORD)??[]).length]).filter(([,words])=>words),kept=[];
 let words=0;
 for(const [part,n] of parts){
  if(words+n>MAX_WORDS||[...kept,part].join(' ').length>MAX_LENGTH)break;
  kept.push(part);words+=n;
 }
 // One name of more words than the Index takes: its beginning still finds the server.
 if(!kept.length&&parts.length){
  const found=[...parts[0][0].matchAll(WORD)].filter((m,i)=>i<MAX_WORDS&&m.index+m[0].length<=MAX_LENGTH),last=found.at(-1);
  if(last){kept.push(parts[0][0].slice(0,last.index+last[0].length));words=found.length;}
 }
 if(kept.length&&(kept.length<parts.length||kept[0]!==parts[0][0]))notes.push('Only the first '+words+' words were searched.');
 return {term:kept.join(' '),notes};
}

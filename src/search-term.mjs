// What an agent or a person types, in the form the Index takes: other punctuation becomes a space, and a question of more than
// twelve words is searched by its telling words. An e-mail address, an access key, a "name=value" pair and the query of a web
// address find no server and may be private, so they are never sent. The search of the website uses this same file.
const OTHER=/[^\p{L}\p{N}_./: '\u2019\u02bc-]+/gu,WORD=/[\p{L}\p{N}]+/gu;
const PRIVATE=/=|[^\s@]@[^\s@]+\.\p{L}{2}/u;
// The beginnings by which well-known services mark their keys, followed by as many characters as a real key has.
const KEY=/(?<![\p{L}\p{N}_-])(?:sk-[\w-]{20}|[spr]k_(?:live|test)_\w{10}|whsec_\w{20}|gh[opsur]_\w{30}|github_pat_\w{20}|glpat-[\w-]{20}|xox[a-z]-[\w-]{10}|npm_\w{30}|hf_\w{30}|A[KS]IA[A-Z0-9]{16}|AIza[\w-]{30}|eyJ[\w-]{10}[\w-]*\.)/u;
const ADDRESS=/^(https?:\/\/[^?#]*)[?#].*$/iu;
const MAX_WORDS=12,MAX_LENGTH=160,MAX_TELLING=8;
// Words of a request that name neither a product nor a task, in English and in Ukrainian. They only matter in a long question.
const EMPTY=new Set(('a an the this that these those there here it its i me my mine we us our ours you your yours he she they them their his her who whom whose which what when where why how if then than so as of to in on at by for from with '
 +'into onto over under about between through within across via per and or but not no nor is are was were be been being am do does did done have has had having can could will would shall should may might must '
 +'m s t d re ve ll don doesn didn isn aren wasn weren won wouldn couldn shouldn hasn haven hadn '
 +'want wants wanted need needs needed like please help helps helping let lets letting give gives get gets getting find finding look looking show tell know use uses used using able possible way ways '
 +'something anything someone anyone some any all each every both either lot lots much many more most few very really just only also too again still already ever recommend suggest such while because before after during until since whether '
 +'mcp server servers tool tools agent agents assistant assistants ai llm '
 +'який яка яке які якийсь якась яким якої якому що щоб хто де коли як чи і й та а але або на в у з із зі до від для про за по при під над між через це цей ця ці той те ті мені мене мій моя моє мої моїх нам нас наш наша наше наші наших ви вам вас ваш '
 +'він вона вони воно їх його її є бути був була було були може можуть можна міг могла могли треба потрібно потрібен потрібна потрібні хочу хочемо хоче хотів хотіла дай дайте допоможи допоможе допомогти покажи знайди знайти пошукай підкажи порадь порадьте '
 +'допоможіть допомагає підкаже підкажіть порадить порекомендуй порекомендуйте рекомендуй шукаю шукаємо знаходить знаходив знаходити існує існують бачити чим чого чому кого кому сам сама самі всі все весь вся всю кожен кожна кожне кожну '
 +'якийсь певний певна певну певне певні одразу відразу зараз якби якщо хоч би б ж без до після поки доки такий така таке такі цього цьому цієї цю цих того тому тієї ту тих мати маю має маємо мав мала інший інша інше інші '
 +'будь ласка щось хтось дуже ще вже також теж тільки лише сервер сервера серверу сервери серверів інструмент інструменти інструментів агент агента агенту агенти асистент асистента асистенту асистентові помічник помічника бот').split(' '));
// "Every Monday" is a date; monday.com and a board in Monday are not.
const DAYS=new Set('monday tuesday wednesday thursday friday saturday sunday'.split(' ')),WHEN=new Set('every each next last this until till by before after since from'.split(' '));
const EDGE=/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,CAPITAL=/^\p{Lu}/u,NOT_A_NAME=new Set(['i','ai','mcp','llm']),SENTENCE_END=/[.!?:;\u2026]["')\]\u201d\u2019\u00bb]*$/u;
// "I want to find a server that can read my emails from Gmail and create calendar events": read emails Gmail create calendar
// events. A capital letter inside a sentence marks a name, so Home Assistant stays whole; in a headline it marks nothing. A word
// that comes back says nothing new. When more is left than is searched, names go first: Google Drive at the end of a question
// says more about it than the words before.
function telling(parts){
 const headline=parts.filter(p=>CAPITAL.test(p.text)).length*2>parts.length;
 const empty=parts.filter((p,i)=>p.words.every(w=>EMPTY.has(w))&&(headline||p.first||!CAPITAL.test(p.text)||NOT_A_NAME.has(p.words[0]))||p.words.length===1&&DAYS.has(p.words[0])&&WHEN.has(parts[i-1]?.words.at(-1)));
 // A list of keywords, or another language: nothing to leave out.
 if(empty.length*5<parts.length)return null;
 const seen=new Set();
 const left=parts.filter(p=>{const same=p.words.join(' ');return !empty.includes(p)&&!seen.has(same)&&seen.add(same);}).map(p=>({...p,text:p.text.replace(EDGE,'')}));
 const isName=p=>!headline&&!p.first&&CAPITAL.test(p.text)||/\p{L}/u.test(p.text)&&/\p{N}/u.test(p.text),names=left.filter(isName).slice(0,MAX_TELLING),others=left.filter(p=>!isName(p)).slice(0,MAX_TELLING-names.length);
 return left.filter(p=>names.includes(p)||others.includes(p));
}
// The first whole parts that fit.
function beginning(parts,most=Infinity){
 const kept=[];let words=0;
 for(const p of parts){
  if(kept.length===most||words+p.words.length>MAX_WORDS||[...kept,p.text].join(' ').length>MAX_LENGTH)break;
  kept.push(p.text);words+=p.words.length;
 }
 return {kept,words};
}
// term: what is searched; read: all of it, its telling words or its beginning; left: a private part stayed here.
export function readQuestion(typed){
 const given=String(typed??'').normalize('NFKC').split(/\s+/).map(part=>part.replace(ADDRESS,'$1')),open=given.filter(part=>!PRIVATE.test(part)&&!KEY.test(part)),left=open.length<given.length;
 const parts=open.flatMap((part,i)=>part.replace(OTHER,' ').split(' ').map((text,k)=>({text,words:text.toLowerCase().match(WORD)??[],first:k===0&&(i===0||SENTENCE_END.test(open[i-1]))}))).filter(p=>p.words.length);
 if(parts.reduce((n,p)=>n+p.words.length,0)>MAX_WORDS){
  const {kept,words}=beginning(telling(parts)??[],MAX_TELLING);
  if(kept.length)return {term:kept.join(' '),words,read:'telling',left};
 }
 let {kept,words}=beginning(parts);
 // One name of more words than the Index takes: its beginning still finds the server.
 if(!kept.length&&parts.length){
  const found=[...parts[0].text.matchAll(WORD)].filter((m,i)=>i<MAX_WORDS&&m.index+m[0].length<=MAX_LENGTH),last=found.at(-1);
  if(last){kept=[parts[0].text.slice(0,last.index+last[0].length)];words=found.length;}
 }
 return {term:kept.join(' '),words,read:kept.length&&(kept.length<parts.length||kept[0]!==parts[0].text)?'beginning':'all',left};
}
// The same with what an answer says about it.
export function readSearch(typed){
 const {term,words,read,left}=readQuestion(typed);
 return {term,notes:[left?'A part that looks like an e-mail address, a key or a "name=value" pair was left out of the search.':null,
  read==='telling'?'Of this long question only these words were searched: '+term+'.':read==='beginning'?'Only the first '+words+' words were searched.':null].filter(Boolean)};
}

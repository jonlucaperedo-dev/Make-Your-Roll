/**
 * Groups physical copies with compatible manifest IDs and socket layouts. Counts the union of actual per-copy rolls rather than creating impossible combinations from independent copies.
 */
// Owned rolls are the UNION of each physical copy's Cartesian product, never the
// Cartesian product of the union. Keep different manifest versions/socket layouts separate.
/** Group exact copies by manifest hash and socket indexes; keep each copy’s options separate alongside the union display columns. */
export function groupOwnedCopies(copies,columnsFor){
 const groups=new Map();
 for(const copy of copies){
  const columns=columnsFor(copy).map(c=>({...c,ids:[...new Set(c.ids)]})).filter(c=>c.ids.length).sort((a,b)=>a.index-b.index);
  const key=copy.hash+':'+columns.map(c=>c.index).join(',');
  if(!groups.has(key))groups.set(key,{key,hash:copy.hash,definition:copy.definition,entries:[],columns:columns.map(c=>({...c,ids:[],active:0}))});
  const g=groups.get(key);g.entries.push({copy,columns});for(let i=0;i<columns.length;i++)g.columns[i].ids=[...new Set([...g.columns[i].ids,...columns[i].ids])];
 }return [...groups.values()];
}
/** Count distinct combinations with memoized subsets of compatible copy pools; return BigInt to avoid overflow. */
export function uniqueRollCount(group){
 if(!group?.columns.length)return 0n;
 // Deduplicate identical per-copy pools first. Memoize the suffix count for each surviving subset.
 const pools=[...new Map(group.entries.map(e=>{const p=e.columns.map(c=>[...c.ids].sort((a,b)=>a-b));return [JSON.stringify(p),p]})).values()];
 const memo=new Map();
 function count(depth,subset){
  if(depth===group.columns.length)return 1n;
  const key=depth+':'+subset.join(',');if(memo.has(key))return memo.get(key);
  const byPlug=new Map();for(const i of subset)for(const hash of pools[i][depth]){
   if(!byPlug.has(hash))byPlug.set(hash,[]);byPlug.get(hash).push(i);
  }
  let total=0n;for(const ids of byPlug.values())total+=count(depth+1,ids);memo.set(key,total);return total;
 }return count(0,pools.map((_,i)=>i));
}
/** Return whether an exact copy contains every desired plug, optionally ignoring the slot being edited. */
export function matchesSelection(entry,desired,ignoreIndex=null){
 return Object.entries(desired||{}).every(([index,id])=>Number(index)===ignoreIndex||entry.columns.some(c=>c.index===Number(index)&&c.ids.includes(Number(id))));
}
/** Return only copies capable of the full selected roll. */
export function matchingEntries(group,desired){
 return group?.columns.length?group.entries.filter(e=>matchesSelection(e,desired)):[];
}
/** Determine whether choosing a new plug can preserve all other selections on one copy. */
export function canKeepOtherPerks(group,desired,index,id){
 return group.entries.some(e=>e.columns.some(c=>c.index===index&&c.ids.includes(id))&&matchesSelection(e,desired,index));
}
/** Choose a usable full roll closest to the desired selection; respect the pinned socket and preferred copy when possible. */
export function completeOwnedRoll(group,desired={},preferredId=null,pin=null){
 if(!group?.columns.length)return {};
 const candidates=group.entries.filter(e=>!pin||e.columns.some(c=>c.index===pin.index&&c.ids.includes(pin.id)));
 if(!candidates.length)return null;
 const ranked=candidates.map(entry=>({entry,score:entry.columns.filter(c=>c.ids.includes(Number(desired[c.index]))).length})).sort((a,b)=>b.score-a.score||Number(b.entry.copy.id===preferredId)-Number(a.entry.copy.id===preferredId));
 return Object.fromEntries(ranked[0].entry.columns.map(c=>[c.index,pin?.index===c.index?pin.id:c.ids.includes(Number(desired[c.index]))?Number(desired[c.index]):c.ids.includes(c.active)?c.active:c.ids[0]]));
}
/** Return the currently active roll or a valid fallback per socket. */
export function activeRoll(entry){return Object.fromEntries(entry.columns.map(c=>[c.index,c.ids.includes(c.active)?c.active:c.ids[0]]));}
/** Choose one existing copy and one of its permitted plugs per socket. */
export function randomOwnedRoll(group,random=Math.random){
 if(!group?.columns.length)return {};
 const entry=group.entries[Math.floor(random()*group.entries.length)];
 return Object.fromEntries(entry.columns.map(c=>[c.index,c.ids[Math.floor(random()*c.ids.length)]]));
}

// Choose an actual matching, transferable copy for a specific Guardian.
// Prefer the copy selected in the UI, then one already on the destination, then Vault.
/** Choose the preferred transferable copy or a valid alternative for a destination; return a reason when none is eligible. */
export function planSend(entries,preferredId,target,allowed){
 const priority=e=>e.copy.id===preferredId?0:e.copy.characterId===target?1:e.copy.location==='Vault'?2:3;
 const order=[...entries].sort((a,b)=>priority(a)-priority(b));
 let reason='No owned copy supports this roll.';
 for(const entry of order){try{allowed(entry.copy);return {entry,reason:''};}catch(e){if(reason==='No owned copy supports this roll.')reason=e.message||String(e);}}
 return {entry:null,reason};
}

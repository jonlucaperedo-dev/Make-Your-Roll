/**
 * Pure theoretical catalog roll helpers. Uses mixed-radix indexing rather than allocating every permutation. Live owned-roll validation lives in owned-groups.mjs.
 */
/** Return allowed catalog options, preferring non-enhanced variants when requested. */
export function optionsFor(column,perks,includeEnhanced){
  if(includeEnhanced)return column.ids;
  const normal=column.ids.filter(id=>!perks[id]?.enhanced);
  return normal.length?normal:column.ids;
}
/** Return the product of pool lengths without enumerating combinations. */
export function poolSize(pools){return pools.reduce((n,p)=>n*p.length,1);}
/** Decode a zero-based combination index into one choice per pool; return null outside the valid range. */
export function rollAt(index,pools){
  if(index<0||index>=poolSize(pools))return null;
  const values=new Array(pools.length);
  for(let i=pools.length-1;i>=0;i--){values[i]=pools[i][index%pools[i].length];index=Math.floor(index/pools[i].length);}
  return values;
}
/** Optionally restrict each catalog pool to its selected valid plug. */
export function filterPools(columns,perks,enhanced,selected,match){
  return columns.map(c=>{const ids=optionsFor(c,perks,enhanced);const chosen=selected[c.index];return match&&ids.includes(chosen)?[chosen]:ids;});
}

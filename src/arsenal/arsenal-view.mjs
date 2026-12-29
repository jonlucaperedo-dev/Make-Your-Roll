/**
 * Pure search and sort helpers for the owned arsenal: search tokens, slot/element/tier filters, aggregate copy metrics, and fallback perk definitions.
 */
// Search and sort only owned copies, with selectable perk names from live sockets.
export const normalizeSlot=slot=>String(slot||'').toLowerCase().replace(/\s+slot$/,'');
const norm=v=>String(v??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'');
/** Check all active filters and case-insensitive search words against a single owned copy and its actual perk names. */
export function matchesOwnedWeapon(copy,f,names=[]){
 const w=copy.definition;if(f.slot&&normalizeSlot(w.slot)!==f.slot)return false;
 if(f.type&&w.type!==f.type)return false;if(f.element&&w.element!==f.element)return false;
 if(f.tier&&String(copy.gearTier||0)!==f.tier)return false;
 const haystack=norm([w.name,w.type,w.slot,w.element,w.rarity,copy.hash,...names].join(' '));
 return norm(f.query).trim().split(/\s+/).filter(Boolean).every(term=>haystack.includes(term));
}
/** Summarize count, maximum power and highest reported gear tier for a group. */
export function groupStats(g){return {copies:g.entries.length,power:Math.max(0,...g.entries.map(e=>Number(e.copy.power)||0)),tier:Math.max(0,...g.entries.map(e=>Number(e.copy.gearTier)||0))};}
/** Return a sorted copy of the groups, using stable name/key tie-breakers. */
export function sortOwnedGroups(groups,sort='name'){return [...groups].sort((a,b)=>{const x=groupStats(a),y=groupStats(b),v=sort==='power'?y.power-x.power:sort==='tier'?y.tier-x.tier:sort==='copies'?y.copies-x.copies:0;return v||a.definition.name.localeCompare(b.definition.name)||a.key.localeCompare(b.key);});}
/** Convert a raw Bungie plug definition into the compact perk display format. */
export function normalizePerkDefinition(def){const p=def?.displayProperties;if(!p?.name)return null;return {name:String(p.name),description:String(p.description||''),icon:typeof p.icon==='string'?p.icon:'',type:String(def.itemTypeDisplayName||''),enhanced:/^Enhanced\b/i.test(def.itemTypeDisplayName||'')};}

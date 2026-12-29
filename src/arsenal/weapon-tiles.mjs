/**
 * Owned weapon icon and element badge renderer. Duplicate badges count EXTRA copies, so +1 means two total. Accessible labels retain weapon details.
 */
// Damage icons come from the English DestinyDamageTypeDefinition manifest.
// Weapon images come from the live owned item's manifest definition.
const elementIcons=Object.freeze({
 kinetic:'/common/destiny2_content/icons/DestinyDamageTypeDefinition_3385a924fd3ccb92c343ade19f19a370.png',
 arc:'/common/destiny2_content/icons/DestinyDamageTypeDefinition_092d066688b879c807c3b460afdd61e6.png',
 solar:'/common/destiny2_content/icons/DestinyDamageTypeDefinition_2a1773e10968f2d088b97c22b22bba9e.png',
 void:'/common/destiny2_content/icons/DestinyDamageTypeDefinition_ceb2f6197dccf3958bb31cc783eb97a0.png',
 stasis:'/common/destiny2_content/icons/DestinyDamageTypeDefinition_530c4c3e7981dc2aefd24fd3293482bf.png',
 strand:'/common/destiny2_content/icons/DestinyDamageTypeDefinition_b2fe51a94f3533f97079dfa0d27a4096.png'
});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
/** Resolve a known element glyph with a safe unknown fallback. */
export function elementInfo(element){const name=String(element||'Unknown'),key=name.trim().toLowerCase();return {name,key:Object.hasOwn(elementIcons,key)?key:'unknown',icon:Object.hasOwn(elementIcons,key)?elementIcons[key]:''};}
/** Build a compact accessible button with weapon artwork, element, selected state and extra-copy count. */
export function weaponTileMarkup(group,summary,imageFor,chosen=false,busy=false){
 const w=group.definition,e=elementInfo(w.element),copies=summary.copies||group.entries.length;
 const info=[w.name,e.name,w.type,copies+' '+(copies===1?'copy':'copies'),summary.tier?'Tier '+summary.tier:'',summary.power?summary.power+' Power':'',summary.locations,summary.shiny?'Owned shiny / holofoil variant':summary.current?'Current obtainable version':'Owned archived version'].filter(Boolean).join(' · ');
 const weapon=imageFor(w.icon,'weapon-tile-image','')||'<span class="weapon-tile-fallback" aria-hidden="true">'+esc(String(w.name||'?').slice(0,2).toUpperCase())+'</span>';
 const element=imageFor(e.icon,'weapon-element-icon','')||'<span aria-hidden="true">'+esc(e.name.slice(0,1).toUpperCase())+'</span>';
 const duplicates=copies>1?'<span class="weapon-duplicate-badge" aria-hidden="true" title="'+esc(copies+' total copies')+'">+'+(copies-1)+'</span>':'';
 return '<button type="button" class="weapon weapon-tile'+(chosen?' active':'')+'" data-group="'+esc(group.key)+'" aria-label="'+esc(info)+'" aria-pressed="'+chosen+'" title="'+esc(info)+'" '+(busy?'disabled':'')+'>'+weapon+duplicates+'<span class="weapon-element-badge element-'+e.key+'" aria-label="'+esc(e.name)+'" title="'+esc(e.name)+'">'+element+'</span></button>';
}

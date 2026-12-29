/**
 * Manifest-derived holofoil identification and display policy. Owned shinies stay visible by default without being represented as currently droppable versions.
 */
// Bungie's manifest isHolofoil flag identifies shiny weapons without guessing by name.
// Whether the cosmetic variant can drop right now is separate from whether it should
// remain visible in a signed-in player's actual inventory.
/** Extract distinct equippable holofoil weapon hashes from the manifest’s explicit isHolofoil flag. */
export function collectShinyIds(inventory){
 return [...new Set(Object.values(inventory).filter(w=>w?.itemType===3&&w.equippable&&w.displayProperties?.name&&w.isHolofoil===true).map(w=>Number(w.hash)).filter(n=>Number.isInteger(n)&&n>0&&n<=4294967295))].sort((a,b)=>a-b);
}
/** Return shiny, current, or archived status, giving the explicit shiny flag priority. */
export function ownedVersionKind(hash,currentIds,shinyIds){
 const id=Number(hash);return shinyIds.has(id)?'shiny':currentIds.has(id)?'current':'archived';
}
/** Display current and owned shiny variants by default; older ordinary versions require opt-in. */
export function showOwnedVersion(hash,currentIds,shinyIds,includeArchived=false){
 return includeArchived||ownedVersionKind(hash,currentIds,shinyIds)!=='archived';
}

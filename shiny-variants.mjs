// Bungie's manifest isHolofoil flag identifies shiny weapons without guessing by name.
// Whether the cosmetic variant can drop right now is separate from whether it should
// remain visible in a signed-in player's actual inventory.
export function collectShinyIds(inventory){
 return [...new Set(Object.values(inventory).filter(w=>w?.itemType===3&&w.equippable&&w.displayProperties?.name&&w.isHolofoil===true).map(w=>Number(w.hash)).filter(n=>Number.isInteger(n)&&n>0&&n<=4294967295))].sort((a,b)=>a-b);
}
export function ownedVersionKind(hash,currentIds,shinyIds){
 const id=Number(hash);return shinyIds.has(id)?'shiny':currentIds.has(id)?'current':'archived';
}
export function showOwnedVersion(hash,currentIds,shinyIds,includeArchived=false){
 return includeArchived||ownedVersionKind(hash,currentIds,shinyIds)!=='archived';
}

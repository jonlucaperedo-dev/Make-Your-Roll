/**
 * Node CLI to regenerate data/owned-index.json and data/shiny-index.json together from the English inventory manifest. The owned index describes definitions only, never private inventory.
 */
import fs from 'node:fs';
import {getMeta,BUNGIE} from '../src/catalog/manifest.mjs';
import {collectShinyIds} from '../src/catalog/shiny-variants.mjs';
const load=async meta=>{const path=meta.jsonWorldComponentContentPaths.en.DestinyInventoryItemDefinition;const r=await fetch(BUNGIE+path);if(!r.ok)throw Error('Manifest download failed: '+r.status);return r.json();};
const meta=await getMeta(),inventory=await load(meta);
const weapons={},perks={};
const cat=new Set([3956125808,4241085061,3410521964]);
const perkTypes=/^(?:Enhanced )?(?:Trait|Origin Trait|Intrinsic|Barrel|Launcher Barrel|Magazine|Battery|Sight|Scope|Blade|Bowstring|Guard|Arrow|Haft|Stock|Grip|Handle|Rail|Bolt|Tang|Grips)$/i;
const elementName={1:'Kinetic',2:'Arc',3:'Solar',4:'Void',6:'Stasis',7:'Strand'};
const slotName={1498876634:'Kinetic slot',2465295065:'Energy slot',953998645:'Power slot'};
for(const w of Object.values(inventory)){
 const d=w.displayProperties||{};if(perkTypes.test(w.itemTypeDisplayName||'')&&d.name&&!/^empty |^default /i.test(d.name))perks[w.hash]={name:d.name,description:d.description||'',icon:d.icon||'',type:w.itemTypeDisplayName,enhanced:/^Enhanced /i.test(w.itemTypeDisplayName)};
 if(w.itemType!==3||!w.equippable||!w.sockets||!d.name)continue;
 const columns=[],seen=new Set();for(const c of w.sockets.socketCategories||[]){
  if(!cat.has(c.socketCategoryHash))continue;for(const index of c.socketIndexes||[]){
   if(seen.has(index))continue;seen.add(index);const s=w.sockets.socketEntries?.[index];if(!s||s.defaultVisible===false)continue;
   const p=inventory[s.singleInitialItemHash];const type=p?.itemTypeDisplayName?.replace(/^Enhanced /,'');
   // Only actual weapon perk sockets; empty initial hashes may still be random slots.
   if(!type||!perkTypes.test(type))continue;columns.push({index,type,label:type});
  }
 }
 columns.sort((a,b)=>a.index-b.index);let traits=0;for(const c of columns)c.label=c.type==='Intrinsic'?'Frame / Intrinsic':c.type==='Trait'?'Trait '+(++traits):c.type;
 weapons[w.hash]={id:w.hash,name:d.name,type:w.itemTypeDisplayName,icon:d.icon||'',rarity:w.inventory?.tierTypeName||'',slot:slotName[w.inventory?.bucketTypeHash]||'Other slot',element:elementName[w.defaultDamageType]||'Unknown',columns};
}
fs.writeFileSync(new URL('../data/shiny-index.json',import.meta.url),JSON.stringify({version:meta.version,ids:collectShinyIds(inventory)})+'\n');
fs.writeFileSync(new URL('../data/owned-index.json',import.meta.url),JSON.stringify({version:meta.version,weapons,perks}));console.log('Updated owned item lookup:',Object.keys(weapons).length,'weapons',Object.keys(perks).length,'perks');

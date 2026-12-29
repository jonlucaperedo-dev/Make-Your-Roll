/**
 * Reads public Bungie manifest components and compacts them into a versioned definition snapshot. Manifest pools describe potential rolls, not the player’s actual options.
 */
import {currentDropCatalog,AVAILABILITY_SCHEMA} from './availability.mjs';
export const BUNGIE = 'https://www.bungie.net';
export const ENDPOINT = BUNGIE + '/Platform/Destiny2/Manifest/';
export const components = ['DestinyInventoryItemDefinition','DestinyPlugSetDefinition','DestinyDamageTypeDefinition','DestinyStatDefinition','DestinyCollectibleDefinition','DestinyVendorDefinition','DestinyActivityDefinition'];
const perkCategories = new Set([3956125808,4241085061,3410521964]);
const perkTypes = /^(?:Enhanced )?(?:Trait|Origin Trait|Intrinsic|Barrel|Launcher Barrel|Magazine|Battery|Sight|Scope|Blade|Bowstring|Guard|Arrow|Haft|Stock|Grip|Handle|Rail|Bolt|Tang|Grips)$/i;
const statOrder = ['Impact','Range','Stability','Handling','Reload Speed','Aim Assistance','Airborne Effectiveness','Recoil Direction','Zoom','Rounds Per Minute','Magazine','Charge Time','Draw Time','Blast Radius','Velocity','Swing Speed','Ammo Capacity','Accuracy','Ammo Generation','Heat Generated','Cooling Efficiency','Vent Speed'];
const damageName = {1:'Kinetic',2:'Arc',3:'Solar',4:'Void',6:'Stasis',7:'Strand'};
const slotName = {1498876634:'Kinetic slot',2465295065:'Energy slot',953998645:'Power slot'};
function display(x){return x?.displayProperties||{}}
function validPlug(x){const d=display(x);return !!(d.name && !/^empty |^default /i.test(d.name) && perkTypes.test(x?.itemTypeDisplayName||''));}
/** Combine public definitions into compact weapon and perk records. Preserve actual socket indexes, source evidence and unique eligible plug hashes. */
export function compactManifest(version, inventory, sets, damage, statDefs, collectibles, vendors, activities){
  const eligible=currentDropCatalog(inventory,collectibles,vendors,activities);
  const weapons=[], perks={};
  for(const w of Object.values(inventory)){
    const d=display(w);
    if(!eligible.has(w.hash)||!d.name||!w.sockets||!w.inventory||!w.hash)continue;
    const columns=[];
    const seen=new Set();
    for(const cat of w.sockets.socketCategories||[]){
      if(!perkCategories.has(cat.socketCategoryHash))continue;
      for(const idx of cat.socketIndexes||[]){
        if(seen.has(idx))continue;seen.add(idx);
        const s=w.sockets.socketEntries?.[idx];
        if(!s||s.defaultVisible===false)continue;
        const random=sets[s.randomizedPlugSetHash]?.reusablePlugItems||[];
        const reuse=sets[s.reusablePlugSetHash]?.reusablePlugItems||[];
        const inline=s.reusablePlugItems||[];
        const source=random.length?random:[...reuse,...inline];
        let ids=source.filter(x=>x.currentlyCanRoll!==false).map(x=>x.plugItemHash);
        if(!random.length&&s.singleInitialItemHash)ids.unshift(s.singleInitialItemHash);
        ids=[...new Set(ids)].filter(id=>validPlug(inventory[id]));
        if(!ids.length)continue;
        const idsNormal=ids.filter(id=>!/^Enhanced /i.test(inventory[id]?.itemTypeDisplayName||''));
        const representative=inventory[idsNormal[0]||ids[0]];
        const type=representative.itemTypeDisplayName.replace(/^Enhanced /i,'');
        for(const id of ids){
          if(perks[id])continue;
          const p=inventory[id],dp=display(p);
          perks[id]={name:dp.name,description:dp.description||'',icon:dp.icon||'',type:p.itemTypeDisplayName,enhanced:/^Enhanced /i.test(p.itemTypeDisplayName)};
        }
        columns.push({index:idx,type,ids,random:!!random.length});
      }
    }
    if(!columns.length)continue;
    columns.sort((a,b)=>a.index-b.index);
    let traits=0;
    for(const c of columns)c.label=c.type==='Trait'?'Trait '+(++traits):c.type==='Intrinsic'?'Frame / Intrinsic':c.type;
    const stats=[];
    for(const s of Object.values(w.stats?.stats||{})){
      const name=display(statDefs[s.statHash]).name;
      if(statOrder.includes(name)&&Number.isFinite(s.value)&&s.value>=0)stats.push({name,value:s.value});
    }
    stats.sort((a,b)=>statOrder.indexOf(a.name)-statOrder.indexOf(b.name));
    weapons.push({...eligible.get(w.hash),id:w.hash,name:d.name,icon:d.icon||'',watermark:w.iconWatermark||w.quality?.displayVersionWatermarkIcons?.[0]||'',image:w.screenshot||'',type:w.itemTypeDisplayName||'Weapon',rarity:w.inventory.tierTypeName||'Unknown',element:display(damage[w.defaultDamageTypeHash]).name||damageName[w.defaultDamageType]||'Unknown',slot:slotName[w.inventory.bucketTypeHash]||'Other slot',ammo:({1:'Primary',2:'Special',3:'Heavy'})[w.equippingBlock?.ammoType]||'',flavor:w.flavorText||'',columns,stats,collectible:!!w.collectibleHash});
  }
  weapons.sort((a,b)=>a.name.localeCompare(b.name)||a.id-b.id);
  return {availabilitySchema:AVAILABILITY_SCHEMA,version,generatedAt:new Date().toISOString(),weapons,perks};
}
/** Read and validate public manifest metadata before downloading definitions. */
export async function getMeta(){const r=await fetch(ENDPOINT,{cache:'no-cache',credentials:'omit'});if(!r.ok)throw Error('Bungie returned HTTP '+r.status);const j=await r.json();if(!j.Response?.version)throw Error(j.Message||'No manifest response');return j.Response;}
/** Download English manifest components in the required argument order; report progress and compact the result. */
export async function downloadManifest(meta,onProgress=()=>{}){
  const paths=meta.jsonWorldComponentContentPaths?.en;if(!paths)throw Error('English manifest unavailable');
  const values=[];
  for(let i=0;i<components.length;i++){
    const key=components[i],path=paths[key];if(!path||!path.startsWith('/common/'))throw Error('Invalid Bungie content path');
    onProgress('Downloading '+['inventory definitions','perk pools','damage types','stat definitions','collectible sources','vendor drop pools','activity rewards'][i]+'…');
    const r=await fetch(BUNGIE+path,{credentials:'omit'});if(!r.ok)throw Error('Download failed ('+r.status+')');
    values.push(await r.json());
  }
  onProgress('Indexing weapon sockets and perk pools…');
  return compactManifest(meta.version,...values);
}

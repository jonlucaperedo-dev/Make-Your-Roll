/**
 * Conservative current-drop policy. Collects positive evidence, resolves current reward sources, classifies gear, and selects the newest eligible version per name/type.
 */
// Obtainability is separate from item existence. The current manifest retains years of retired items.
// Positive evidence only: actively dropped category / drop attunement, present-day named raid,
// dungeon, destination or mission, direct current activity reward, or a current random engram.
// Source policy is based on Bungie Update 9.7.0 (Monument of Triumph), the final major live update.
export const AVAILABILITY_SCHEMA=2;
export const SOURCE_GUIDE='https://www.bungie.net/7/en/News/Article/destiny_update_9_7_0';
export const releaseOf=w=>Number(w.traitIds?.find(t=>/^releases\.v\d+/.test(t))?.match(/\.v(\d+)/)?.[1]||0);
const normal=s=>(s||'').replace(/[’‘]/g,"'").trim().toLowerCase();
const names=s=>s.split('|').map(normal);
const RAIDS=names("Last Wish|Garden of Salvation|Deep Stone Crypt|Vault of Glass|Vow of the Disciple|King's Fall|Root of Nightmares|Crota's End|Salvation's Edge|The Desert Perpetual");
const DUNGEONS=names("Shattered Throne|Pit of Heresy|Prophecy|Grasp of Avarice|Duality|Spire of the Watcher|Ghosts of the Deep|Warlord's Ruin|Vesper's Host|Sundered Doctrine|Equilibrium");
const NEW_DEST_ORIGINS={
 'eyes up':'Cosmodrome', 'fail-deadly':'Nessus', 'winterized gear':'Europa',
 'loss':'The Moon', 'advanced reflexes':'Dreaming City', "veteran's wisdom":'European Dead Zone',
 'nanotech tracer missiles':'Neomuna (Terminal Overload)'
};
const CURRENT_DUNGEON_ORIGINS={
 'crossing over':'Prophecy', 'subjugation':'Sundered Doctrine', 'unburied treasure':'Grasp of Avarice',
 'bitterspite':'Duality', 'tex balanced stock':'Spire of the Watcher', 'sundering':"Warlord's Ruin",
 'restoration ritual':'Ghosts of the Deep','bray legacy':"Vesper's Host"
};
const COMP=names("Solemn Lie|Rose|Redrix's Estoc|Mercurial Overreach|Deadlock|Belisarius-D|The Riposte");
const CLASSIC={
 'Presage':names("Dead Man's Tale|Nezarec's Whisper|Bump in the Night|Tears of Contrition|Hollow Denial|Firefright|Without Remorse|Austringer|Drang (Baroque)|Beloved|CALUS Mini-Tool"),
 'Vox Obscura':names("Dead Messenger|Explosive Personality|Recurrent Impact|Under Your Skin|Sweet Sorrow|Thoughtless|Piece of Mind"),
 "Operation: Seraph's Shield":names("Revision Zero|Fire and Forget|Tripwire Canary|Disparity|Path of Least Resistance|Judgment of Kelgorath|Retrofit Escapade|IKELOS_HC_v1.0.3|IKELOS_SG_v1.0.3|IKELOS_SR_v1.0.3|IKELOS_SMG_v1.0.3")
};
const EXOTIC_MISSIONS=names("Dead Man's Tale|Dead Messenger|Revision Zero|Outbreak Perfected|Whisper of the Worm|Vexcalibur|Wish-Keeper|Choir of One|Slayer's Fang|Wolfsbane");
const countPlugs=(w,inventory)=>w.sockets?.socketEntries?.map(e=>inventory[e.singleInitialItemHash]).filter(Boolean)||[];
/** Classify gear from its actual tiering/crafting socket identifiers, release metadata, and rarity. */
export function classifyGear(w,inventory){
  const plugs=countPlugs(w,inventory).map(p=>p.plug?.plugCategoryIdentifier||'');
  if(w.inventory?.tierTypeName==='Exotic')return 'Exotic';
  if(plugs.some(p=>p==='weapon_tiering.plugs.mods.enhancers'||p.startsWith('weapon_tiering.plugs.mods.enhancers.')))return 'Tiered';
  if(releaseOf(w)>=900&&plugs.some(p=>p.startsWith('weapon_tiering')))return 'Tiered';
  if(plugs.some(p=>p.startsWith('weapon_tiering')))return 'Tier-upgradable';
  if(plugs.some(p=>p.startsWith('crafting.plugs.weapons.mods.extractors')))return 'Craftable';
  return 'Legacy';
}
const sourceText=(w,collectibles)=>collectibles[w.collectibleHash]?.sourceString||'';
function kind(w,inventory){return classifyGear(w,inventory);}
function key(w){return normal(w.displayProperties.name)+'|'+normal(w.itemTypeDisplayName);}
function eligible(w){return w?.itemType===3&&w.equippable&&w.inventory&&w.displayProperties?.name&&!w.redacted&&!w.blacklisted&&!w.isHolofoil;}
const rankKind={'Tiered':4,'Tier-upgradable':3,'Craftable':2,'Legacy':1,'Exotic':1};
/** Return a map of positively sourced weapon hashes to source, evidence, gear classification and release metadata. Deduplicates by normalized name and type. */
export function currentDropCatalog(inventory,collectibles,vendors,activities){
  const candidates=Object.values(inventory).filter(eligible), byKey=new Map();
  for(const w of candidates){const k=key(w);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(w);}
  const evidence=new Map();
  const add=(w,source,basis,priority=3)=>{
    if(!eligible(w))return;
    const a=evidence.get(w.hash)||[];
    if(!a.some(x=>x.source===source&&x.basis===basis))a.push({source,basis,priority});
    evidence.set(w.hash,a);
  };
  const current=(w)=>releaseOf(w)>=970;
  function ordered(list){return [...list].sort((a,b)=>releaseOf(b)-releaseOf(a)||rankKind[kind(b,inventory)]-rankKind[kind(a,inventory)]||Number(!!b.collectibleHash)-Number(!!a.collectibleHash)||Number(b.index||0)-Number(a.index||0)||a.hash-b.hash);}
  function resolve(hash){
    const x=inventory[hash];if(!x)return null;
    if(eligible(x))return x;
    const n=normal(x.displayProperties?.name).replace(/^attune to /,'');
    for(const id of [x.displayProperties?.iconHash,x.translationBlock?.weaponPatternHash,x.displayItemHash]){const w=inventory[id];if(eligible(w)&&normal(w.displayProperties.name)===n)return w;}
    // Some shells are exact image aliases of a current weapon but have their own item hash.
    const matches=candidates.filter(w=>normal(w.displayProperties.name)===n&&w.displayProperties.icon===x.displayProperties?.icon&&w.iconWatermark===x.iconWatermark);
    return ordered(matches)[0]||null;
  }
  const vendorLabels={142095858:'Trials of Osiris (rotation)',1447397853:'Gambit Ops',2484291326:'World loot pool',3013461870:'Iron Banner (rotation)',3459454558:'Crucible Ops',3756955867:'Vanguard Ops'};
  function followReward(hash,source,basis,priority=3,depth=0){
    if(depth>2)return;
    const w=resolve(hash);if(w){add(w,source,basis,priority);return;}
    const x=inventory[hash];if(!x||!/engram/i.test(x.displayProperties?.name||''))return;
    const derived=x.preview?.derivedItemCategories?.flatMap(c=>c.items||[])||[];
    const rows=derived.length?derived:vendors[x.preview?.previewVendorHash]?.itemList||[];
    for(const r of rows)followReward(r.itemHash,source,basis,priority,depth+1);
  }
  // Directly distinguish current active drop lists from similarly named vendor-exclusive purchase lists.
  for(const v of Object.values(vendors)){
    const cats=new Map((v.displayCategories||[]).map(c=>[c.index,c.displayProperties?.name||'']));
    for(const row of v.itemList||[]){
      const cat=cats.get(row.displayCategoryIndex)||'';
      if(/^Actively Dropped Gear/i.test(cat)){
        const source=cat.match(/\(([^)]+)\)/)?.[1]||vendorLabels[v.hash]||v.displayProperties?.name;
        if(source&&source!=='Weapons')followReward(row.itemHash,source,'Bungie actively dropped gear',5);
      }
      // Attune Anywhere explicitly describes improved chances from an activity's dropped rewards.
      const x=inventory[row.itemHash],vn=v.displayProperties?.name||'';
      if(/Attunement|Temple Brazier|Devrim Kay/.test(vn)&&/drop chance|chance of.*drop/i.test(x?.displayProperties?.description||'')){
        const w=resolve(row.itemHash);
        if(w&&(current(w)||releaseOf(w)>=900)){
          let source=vn.replace(/ Gear Attunement$| Attunement$/,'');
          if(source==='Gear')source='The Desert Perpetual';
          if(vn==='Temple Brazier')source='Equilibrium';
          if(vn==='Devrim Kay')source='Current event activity';
          if(vn==='Attunement')source='Kepler';
          if(/^(Iron Banner|Trials of Osiris|Sparrow Racing League)$/.test(source))source+=' (rotation)';
          add(w,source,'Bungie drop attunement',4);
        }
      }
      // The permanent Monument of Triumph is a documented source of random weapon engrams,
      // not a generic vendor listing or guaranteed purchase of a specific weapon.
      if(/^Tenet of /.test(v.displayProperties?.name||'')&&/weapon engram/i.test(x?.displayProperties?.name||'')&&/random|decrypts|contains/i.test(x.displayProperties.description||'')){
        followReward(row.itemHash,'Monument of Triumph • '+x.displayProperties.name,'Current random engram',3);
      }
    }
  }
  // Explicit current rewards from live mission and playlist definitions. Avoid old activity records:
  // for playlist gear only 9.7+ weapons qualify; previous playlists may still exist in manifest.
  const actPattern=/^(?:Quickplay:|Competitive: Matchmade|Control: Matchmade|Gambit: Matchmade|Trials of Osiris: Matchmade|Sparrow Racing League|Onslaught|Contest of Elders|The Coil|Overthrow|Excision|Presage|Vox Obscura|Operation: Seraph.s Shield|Zero Hour|The Whisper|Heliostat|Reclaim|Derealize|Kell.s Fall|\/\/node\.ovrd\.AVALON\/\/)/i;
  for(const a of Object.values(activities)){
    const name=a.displayProperties?.name||'';if(a.redacted||a.blacklisted||!actPattern.test(name))continue;
    for(const reward of a.rewards||[])for(const row of reward.rewardItems||[]){
      const w=resolve(row.itemHash);if(!w)continue;
      if(current(w)||w.inventory.tierTypeName==='Exotic'){
        const source=name.replace(/: (?:Matchmade|Customize|Master|Normal|Standard|Advanced|Expert)$/i,'').replace(/ \(Expert\)$/,'');
        add(w,/^(?:Trials of Osiris|Sparrow Racing League)$/.test(source)?source+' (rotation)':source,'Current activity reward definition',4);
      }
    }
  }
  const oldRaidAnchors=new Map();
  for(const w of candidates){
    const text=sourceText(w,collectibles),s=normal(text),n=normal(w.displayProperties.name),gear=kind(w,inventory),rel=releaseOf(w);
    const raid=RAIDS.find(r=>s.includes(r)&&/(raid|last wish)/.test(s));
    const dungeon=DUNGEONS.find(r=>s.includes(r)&&(/dungeon|vesper|sundered|equilibrium/.test(s)));
    if(raid||dungeon){
      const label=text.replace(/^Source:\s*/i,'').replace(/\.$/,'');
      if(raid)oldRaidAnchors.set(key(w),label);
      if(w.inventory.tierTypeName==='Exotic'||gear==='Tiered'||gear==='Tier-upgradable'||gear==='Craftable')add(w,label,'Current raid/dungeon reward source',4);
      // Last Wish legacy record anchors the current reissued craftable copy below.
    }
    if(current(w)){
      for(const p of countPlugs(w,inventory)){
        if(!/Origin Trait/i.test(p.itemTypeDisplayName||''))continue;
        const origin=normal(p.displayProperties?.name);
        if(NEW_DEST_ORIGINS[origin])add(w,NEW_DEST_ORIGINS[origin],'9.7 reprised destination pool',4);
        if(CURRENT_DUNGEON_ORIGINS[origin])add(w,CURRENT_DUNGEON_ORIGINS[origin],'9.7 reprised dungeon pool',4);
      }
      if(COMP.includes(n))add(w,'Competitive Crucible','Bungie 9.7 Competitive drop pool',4);
      if(/^(source: )?(european dead zone|cosmodrome|europa|the moon|the dreaming city|nessus, unstable centaur|worlds: distortions|fireteam ops|solo ops|arena ops|gambit|pantheon|monument of triumph|sparrow racing league)$/i.test(text)){
        const label=text.replace(/^Source:\s*/i,'');
        // Monument rewards alone are not proof of a random drop. Require independent evidence.
        if(!/monument of triumph/i.test(label))add(w,label+(/sparrow racing league/i.test(label)?' (rotation)':''),'Current collectible drop source',3);
      }
    }
    if(/source: exploring (the pale heart|the throne world|neomuna)|source: (the witch queen|lightfall) campaign|wellspring boss|terminal overload|xûr.s treasure hoard in eternity|chief investigator/i.test(text)){
      if(gear==='Tier-upgradable'||gear==='Craftable'||gear==='Tiered'||w.inventory.tierTypeName==='Exotic')add(w,text.replace(/^Source:\s*/i,''),'Supported destination or Dares of Eternity reward',3);
    }
    if(rel>=900&&/source: (the edge of fate activities|the edge of fate campaign|exploring kepler|renegades|reclaim|equilibrium|the desert perpetual)/i.test(text))add(w,text.replace(/^Source:\s*/i,''),'Current expansion activity source',3);
    if(w.inventory.tierTypeName==='Exotic'&&/exotic engrams; extremely rare world drops|higher difficulty empire hunts/i.test(text))add(w,text.replace(/^Source:\s*/i,''),'Current exotic world/activity drops',3);
    if(w.inventory.tierTypeName==='Exotic'&&EXOTIC_MISSIONS.includes(n)&&(gear==='Exotic'))add(w,'Pinnacle Ops exotic mission','Bungie 9.7 Exotic mission rewards',3);
  }
  // The source text on the old Last Wish item is carried forward to the updated craftable
  // weapon with a tiering socket, even when Bungie has omitted its collectible reference.
  for(const [k,source] of oldRaidAnchors){
    const newest=ordered((byKey.get(k)||[]).filter(w=>['Tier-upgradable','Craftable'].includes(kind(w,inventory))))[0];
    if(newest)add(newest,source,'Current reissued raid perk pool',4);
  }
  // Bungie 9.7 preserves classic-collector rewards in Pinnacle Ops; use named actual loot pools.
  for(const [mission,pool] of Object.entries(CLASSIC))for(const n of pool){
    const possible=candidates.filter(w=>normal(w.displayProperties.name)===n&&(w.inventory.tierTypeName==='Exotic'||['Craftable','Tier-upgradable'].includes(kind(w,inventory))));
    const w=ordered(possible)[0];if(w)add(w,mission+' • Classic Collector','Documented exotic mission weapon pool',4);
  }
  const chosen=new Map();
  for(const [h,reasons] of evidence){
    const w=inventory[h];if(!w)continue;
    const k=key(w),old=chosen.get(k);
    // Select the latest positively sourced version, preferring gear tier support when tied.
    // A legacy source cannot make an unrelated newer historical record droppable.
    const score=x=>[releaseOf(x),rankKind[kind(x,inventory)],Number(!!x.collectibleHash),Math.max(...(evidence.get(x.hash)||[]).map(r=>r.priority)),Number(!x.isHolofoil),Number(x.index||0)];
    if(!old||score(w).some((v,i)=>v!==score(old)[i]&&score(w).slice(0,i).every((x,j)=>x===score(old)[j])&&v>score(old)[i]))chosen.set(k,w);
  }
  const result=new Map();
  for(const w of chosen.values()){
    const sources=[...new Set((evidence.get(w.hash)||[]).sort((a,b)=>b.priority-a.priority).map(x=>x.source))];
    const basis=[...new Set(evidence.get(w.hash).map(x=>x.basis))];
    result.set(w.hash,{sources,basis,gear:kind(w,inventory),release:releaseOf(w)});
  }
  return result;
}

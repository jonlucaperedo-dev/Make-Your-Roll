/**
 * Offline assertions for the checked-in catalog: active-source policy, exact sample versions, no retired examples, valid perk references, and permutation/selection math.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {optionsFor,poolSize,rollAt,filterPools} from '../src/catalog/rolls.mjs';
const d=JSON.parse(fs.readFileSync(new URL('../data/data.json',import.meta.url)));
assert.ok(d.weapons.length>250&&d.weapons.length<1200);assert.ok(Object.keys(d.perks).length>500);
assert.equal(d.availabilitySchema,2);
assert.equal(new Set(d.weapons.map(w=>w.name.toLowerCase()+'|'+w.type)).size,d.weapons.length);
assert.ok(d.weapons.every(w=>w.sources.length&&w.basis.length&&w.gear));
for(const [name,id,gear] of [['Midnight Coup',2033531689,'Tiered'],['The Mountaintop',3736001861,'Tiered'],['Better Devils',4059111041,'Tiered'],['Fatebringer',4184168210,'Tier-upgradable'],['The Call',3947966653,'Tier-upgradable'],['Age-Old Bond',424291879,'Tier-upgradable']]) {const matching=d.weapons.filter(w=>w.name===name);assert.equal(matching.length,1);assert.equal(matching[0].id,id);assert.equal(matching[0].gear,gear);}
for(const name of ['Ballyhoo Mk.27','Ghost Primus','Not Forgotten','Last of the Legion','Redrix\'s Claymore'])assert.ok(!d.weapons.some(w=>w.name===name),'Archived item leaked: '+name);
for(const w of d.weapons){
 assert.equal(new Set(w.columns.map(c=>c.index)).size,w.columns.length);
 for(const c of w.columns){assert.ok(c.ids.length);assert.equal(new Set(c.ids).size,c.ids.length);for(const id of c.ids)assert.ok(d.perks[id]?.name);}
 const pools=filterPools(w.columns,d.perks,false,{},false),size=poolSize(pools);
 assert.ok(Number.isSafeInteger(size)&&size>0);
 for(const k of [0,size-1,Math.floor(size/2)]){
 const r=rollAt(k,pools);assert.equal(r.length,pools.length);assert.ok(r.every((id,i)=>pools[i].includes(id)));}
 const r=rollAt(0,pools);const selected=Object.fromEntries(w.columns.map((c,i)=>[c.index,r[i]]));
 assert.equal(poolSize(filterPools(w.columns,d.perks,false,selected,true)),1);
 assert.ok(poolSize(filterPools(w.columns,d.perks,true,{},false))>=size);
}
const sample=d.weapons.filter(w=>w.name==='Midnight Coup').sort((a,b)=>poolSize(filterPools(b.columns,d.perks,false,{},false))-poolSize(filterPools(a.columns,d.perks,false,{},false)))[0];
const pools=filterPools(sample.columns,d.perks,false,{},false),size=poolSize(pools);
console.log('Midnight Coup',sample.id,size,'standard combos',sample.columns.map((c,i)=>[c.label,pools[i].length]));
assert.ok(size>100);
const seen=new Set(Array.from({length:size},(_,i)=>rollAt(i,pools).join(',')));
assert.equal(seen.size,size);
console.log('PASS',d.weapons.length,'weapon variants; all socket references, combinations and selection filters checked.');

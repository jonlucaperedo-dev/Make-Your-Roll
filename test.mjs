import assert from 'node:assert/strict';
import fs from 'node:fs';
import {optionsFor,poolSize,rollAt,filterPools} from './rolls.mjs';
const d=JSON.parse(fs.readFileSync('data.json'));
assert.ok(d.weapons.length>1000);assert.ok(Object.keys(d.perks).length>500);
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

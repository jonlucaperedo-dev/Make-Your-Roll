/**
 * Historical unsigned catalog interface, retained for reference. Not linked from the live site or included in production builds. The current app is src/arsenal/inventory-ui.mjs.
 */
import {BUNGIE} from '../src/catalog/manifest.mjs?v=2';
import {AVAILABILITY_SCHEMA} from '../src/catalog/availability.mjs';
import {optionsFor,poolSize,rollAt,filterPools} from '../src/catalog/rolls.mjs';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const pathUrl=path=>typeof path==='string'&&/^\/(?:common|img)\/[A-Za-z0-9_./-]+$/.test(path)?BUNGIE+path:'';
const img=(path,cls='',alt='')=>pathUrl(path)?'<img class="'+cls+'" src="'+esc(pathUrl(path))+'" alt="'+esc(alt)+'" loading="lazy" decoding="async" onerror="this.style.visibility=\'hidden\'">':'';
const fmt=n=>Number(n).toLocaleString('en-US');
const PAGE=25;
const gearRank={'Tiered':0,'Tier-upgradable':1,'Craftable':2,'Legacy':3,'Exotic':4};
const gearLabel=g=>g==='Tiered'?'Tiered drops · T1–T5':g==='Tier-upgradable'?'Tier-upgradable':'Non-tiered · '+g;
const catalogOrder=(a,b)=>(gearRank[a.gear]??5)-(gearRank[b.gear]??5)||b.release-a.release||a.name.localeCompare(b.name);
let data,byId=new Map(),nameCounts=new Map(),current=null,selected={},page=0,limit=60,detailId=null,worker=null;
let saved=[];try{saved=JSON.parse(localStorage.getItem('make-your-roll.saves')||'[]');if(!Array.isArray(saved))saved=[];}catch{}
function countWeapon(w){return poolSize(w.columns.map(c=>optionsFor(c,data.perks,false)));}
function status(text,style=''){$('apiStatus').className='status '+style;$('apiStatus').innerHTML='<i></i><span>'+esc(text)+'</span>';}
function choiceOptions(el,values,label){
  const prev=el.value;
  el.innerHTML='<option value="">'+esc(label)+'</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('');
  if(values.includes(prev))el.value=prev;
}
/** Apply the old public catalog snapshot and rebuild search/filter state. */
function applyData(d){
  if(d?.availabilitySchema!==AVAILABILITY_SCHEMA||!Array.isArray(d.weapons)||!d.weapons.every(w=>w.sources?.length&&w.gear))throw Error('Current-drop catalog is unavailable');
  data=d;byId=new Map(data.weapons.map(w=>[w.id,w]));nameCounts=new Map();
  for(const w of data.weapons)nameCounts.set(w.name,(nameCounts.get(w.name)||0)+1);
  $('weaponCount').textContent=fmt(data.weapons.length);
  $('perkCount').textContent=fmt(Object.keys(data.perks).length);
  $('manifestVersion').textContent='Manifest '+data.version;
  for(const [id,key,title] of [['type','type','All types'],['element','element','All elements'],['rarity','rarity','All rarities'],['gear','gear','All gear systems']]){
    choiceOptions($(id),[...new Set(data.weapons.map(w=>w[key]))].sort(),title);
  }
  choiceOptions($('source'),[...new Set(data.weapons.flatMap(w=>w.sources))].sort(),'All drop sources');
  const oldId=current?.id;
  let hash=new URLSearchParams(location.hash.replace(/^#/,''));
  let id=oldId||Number(hash.get('weapon'));
  const mid=data.weapons.filter(w=>w.name==='Midnight Coup').sort((a,b)=>countWeapon(b)-countWeapon(a));
  const initial=byId.get(id)||mid[0]||data.weapons.find(w=>countWeapon(w)>200)||data.weapons[0];
  if(!initial)throw Error('No valid weapon definitions found');
  const roll=oldId?selected:parseRoll(hash.get('roll'));
  if(hash.get('enhanced')==='1')$('enhanced').checked=true;
  selectWeapon(initial.id,roll,false);
  if(id&&!byId.has(id))$('copyStatus').textContent='That old weapon version is no longer in the current drop catalog.';
}
function parseRoll(value){
  const result={};
  if(value)for(const pair of value.split(',')){
    const [idx,id]=pair.split(':').map(Number);
    if(Number.isInteger(idx)&&idx>=0&&Number.isInteger(id)&&id>0)result[idx]=id;
  }return result;
}
function filterWeapons(){
  if(!data)return [];
  const q=$('search').value.trim().toLowerCase(),t=$('type').value,e=$('element').value,r=$('rarity').value,p=$('pool').value,g=$('gear').value,source=$('source').value;
  return data.weapons.filter(w=>(!q||w.name.toLowerCase().includes(q)||String(w.id).includes(q))&&(!t||w.type===t)&&(!e||w.element===e)&&(!r||w.rarity===r)&&(!g||w.gear===g)&&(!source||w.sources.includes(source))&&(!p||(p==='multi'?countWeapon(w)>1:countWeapon(w)===1)))
  .sort((a,b)=>{if(q){const exact=(x)=>x.name.toLowerCase()===q?0:x.name.toLowerCase().startsWith(q)?1:2;return exact(a)-exact(b)||a.name.localeCompare(b.name)||catalogOrder(a,b);}return catalogOrder(a,b);});
}
/** Render filtered historical catalog results. */
function renderWeapons(keepScroll=false){
  if(!data)return;const list=$('weaponList'),scroll=list.scrollTop;
  const matches=filterWeapons();$('resultsCount').textContent=fmt(matches.length)+' weapons';
  const visible=matches.slice(0,limit);
  list.innerHTML=visible.length?visible.map(w=>'<button type="button" role="listitem" class="weapon '+(w.id===current?.id?'active':'')+'" data-id="'+w.id+'" aria-label="'+esc(w.name+', '+w.type+', '+w.element+', version '+w.id)+'" '+(w.id===current?.id?'aria-current="true"':'')+'><span class="weapon-thumb">'+img(w.icon)+img(w.watermark,'watermark')+'</span><span class="weapon-info"><span class="name">'+esc(w.name)+'</span><span class="meta">'+esc(w.type+' · '+w.element)+'</span><span class="variant-mark">'+esc(w.gear==='Tiered'?'TIERED':w.gear)+' · '+esc(w.sources[0])+'</span></span></button>').join(''):'<p class="empty">No matching weapons. Try clearing filters.</p>';
  $('moreWeapons').hidden=matches.length<=limit;if(keepScroll)list.scrollTop=scroll;else list.scrollTop=0;
}
/** Choose a definition and initialize the theoretical roll selection. */
function selectWeapon(id,roll={},keepScroll=true){
  const w=byId.get(Number(id));if(!w){$('copyStatus').textContent='This weapon is not in the current drop catalog.';return;}
  current=w;selected={};page=0;detailId=null;
  // If a shared/saved roll includes enhanced plugs, expose them.
  if(Object.values(roll).some(p=>data.perks[p]?.enhanced))$('enhanced').checked=true;
  for(const c of w.columns){const p=Number(roll[c.index]);if(optionsFor(c,data.perks,$('enhanced').checked).includes(p))selected[c.index]=p;}
  $('weaponDetails').hidden=false;
  const hero=$('hero'),url=pathUrl(w.image);hero.style.backgroundImage=url?'url("'+url+'")':'none';
  hero.innerHTML='<div class="hero-text"><p class="eyebrow">WEAPON OVERVIEW</p><h2>'+esc(w.name)+'</h2><div class="chips"><span class="chip '+esc(w.rarity.toLowerCase())+'">'+esc(w.rarity)+'</span><span class="chip">'+esc(w.type)+'</span><span class="chip element">'+esc(w.element)+'</span><span class="chip">'+esc(w.slot)+'</span>'+(w.ammo?'<span class="chip">'+esc(w.ammo)+' ammo</span>':'')+'<span class="chip gear-chip '+(w.gear==='Tiered'?'tiered':'')+'">'+esc(gearLabel(w.gear))+'</span></div><div class="drop-source"><span>DROP SOURCE</span> '+esc(w.sources.join(' · '))+'</div>'+(w.flavor?'<p class="hero-flavor">'+esc(w.flavor)+'</p>':'')+'<p class="hero-hash">Manifest ID · '+w.id+' · Release '+esc(w.release||'original')+'</p></div>';
  const variants=data.weapons.filter(v=>v.name===w.name).sort((a,b)=>countWeapon(b)-countWeapon(a)||a.id-b.id);
  $('variantPanel').hidden=variants.length<2;
  $('variants').innerHTML=variants.map(v=>'<option value="'+v.id+'">'+esc(v.rarity+' · '+v.element+' · '+fmt(countWeapon(v))+' standard combinations · #'+v.id)+'</option>').join('');$('variants').value=w.id;
  renderWeapons(keepScroll);renderRoll();renderStats();renderSaved();
}
function perkMarkup(id,selectedNow=false,duplicate=false){const p=data.perks[id];return '<button class="perk-button '+(selectedNow?'selected':'')+'" type="button" data-perk="'+id+'" aria-pressed="'+selectedNow+'" title="'+esc(p.name+' (#'+id+'): '+p.description)+'">'+img(p.icon)+'<span class="perk-name">'+esc(p.name)+(p.enhanced?'<span class="enhance-badge">ENHANCED</span>':'')+(duplicate?'<span class="duplicate-badge">#'+id+'</span>':'')+'</span></button>';}
/** Render the old catalog’s theoretical socket pools. */
function renderRoll(){
  if(!current)return;const enhanced=$('enhanced').checked;
  $('perkColumns').innerHTML=current.columns.map(c=>{
    const ids=optionsFor(c,data.perks,enhanced);
    return '<div class="perk-col" data-index="'+c.index+'"><div class="perk-col-heading"><b>'+esc(c.label)+'</b><small>'+ids.length+' '+(ids.length===1?'option':'options')+'</small></div>'+ids.map(id=>perkMarkup(id,selected[c.index]===id,ids.some(other=>other!==id&&data.perks[other].name===data.perks[id].name&&data.perks[other].enhanced===data.perks[id].enhanced))).join('')+'</div>';
  }).join('');
  showDetail(detailId);
  const desired=new URLSearchParams({weapon:String(current.id),roll:Object.entries(selected).map(([idx,id])=>idx+':'+id).join(',')});
  $('findOwned').href='inventory.html#'+desired.toString();
  $('copyRoll').disabled=Object.keys(selected).length===0;$('saveRoll').disabled=!current.columns.every(c=>selected[c.index]);
  $('copyStatus').textContent='';
  renderCombinations();
}
function showDetail(id){
  const p=data?.perks[id];
  $('perkDetail').innerHTML=p?img(p.icon)+'<div><b>'+esc(p.name)+(p.enhanced?' · Enhanced':'')+'</b><p>'+esc(p.description||p.type)+'</p></div>':'<span class="muted">Select a perk to view its description.</span>';
}
/** Render a page of theoretical combinations without allocating all rolls. */
function renderCombinations(){
  if(!current)return;const pools=filterPools(current.columns,data.perks,$('enhanced').checked,selected,$('matchSelected').checked);
  const all=poolSize(filterPools(current.columns,data.perks,$('enhanced').checked,{},false));
  const total=poolSize(pools),pages=Math.max(1,Math.ceil(total/PAGE));page=Math.max(0,Math.min(page,pages-1));
  $('combTitle').textContent=fmt(total)+' manifest '+(total===1?'combination':'combinations');
  $('combText').textContent=$('matchSelected').checked?'Showing '+fmt(total)+' of '+fmt(all)+' combinations matching your selected perks.':'Every combination across '+current.columns.length+' displayed perk sockets.';
  $('combHead').innerHTML='<tr><th>Roll</th>'+current.columns.map(c=>'<th>'+esc(c.label)+'</th>').join('')+'<th>Preview</th></tr>';
  let body='';
  for(let i=page*PAGE;i<Math.min(total,(page+1)*PAGE);i++){
    const roll=rollAt(i,pools);
    body+='<tr><td>'+fmt(i+1)+'</td>'+roll.map(id=>{const p=data.perks[id];return '<td><span class="cell-perk">'+img(p.icon)+'<span>'+esc(p.name)+(p.enhanced?' <small class="enhance-badge">ENH.</small>':'')+'</span></span></td>';}).join('')+'<td><button type="button" class="load-roll" data-roll="'+roll.join(',')+'">Load</button></td></tr>';
  }
  $('combBody').innerHTML=body;
  $('pageLabel').textContent=fmt(page*PAGE+1)+'–'+fmt(Math.min(total,(page+1)*PAGE))+' of '+fmt(total);
  $('prev').disabled=page===0;$('next').disabled=page>=pages-1;
}
/** Render manifest stat values, not the signed-in player’s actual stats. */
function renderStats(){
  const numeric=['Rounds Per Minute','Magazine','Charge Time','Draw Time','Ammo Capacity','Zoom'];
  $('statList').innerHTML=current.stats.length?current.stats.map(s=>'<div><div class="stat-head"><span>'+esc(s.name)+'</span><b class="stat-value">'+s.value+'</b></div>'+(numeric.includes(s.name)?'':'<div class="stat-track"><span style="width:'+Math.max(0,Math.min(100,s.value))+'%"></span></div>')+'</div>').join(''):'<span class="muted">No base stats in this definition.</span>';
}
/** Construct a shareable URL for the selected manifest hash and roll. */
function rollLink(){
  const url=new URL(location.href);const params=new URLSearchParams();params.set('weapon',current.id);
  params.set('roll',Object.entries(selected).map(([k,v])=>k+':'+v).join(','));if($('enhanced').checked)params.set('enhanced','1');url.hash=params.toString();return url.href;
}
function applyRoll(values){
  selected=Object.fromEntries(current.columns.map((c,i)=>[c.index,values[i]]));detailId=values.at(-1);page=0;renderRoll();
}
function persistSaved(){try{localStorage.setItem('make-your-roll.saves',JSON.stringify(saved));}catch{}}
function renderSaved(){
  $('savedList').innerHTML=saved.length?saved.map((s,i)=>{
    const w=byId.get(s.weapon);const names=Object.values(s.roll||{}).map(id=>data.perks[id]?.name).filter(Boolean);
    return '<div class="saved-item">'+img(w?.icon,'weapon-thumb')+'<button type="button" class="saved-open" data-open="'+i+'" '+(w?'':'disabled')+'><strong>'+esc(w?.name||s.name||'Weapon')+'</strong><small>'+esc(w?(names.join(' · ')||'Stored roll'):'Archived version — no longer in current catalog')+'</small></button><button type="button" class="subtle" data-remove="'+i+'" aria-label="Remove saved roll">Remove</button></div>';
  }).join(''):'<p class="muted">No saved rolls yet. Build or load a complete roll to save it.</p>';
}
function currentRollCount(){return Object.keys(selected).length;}
function bind(){
  for(const id of ['search','type','element','rarity','gear','source','pool'])$(id).addEventListener(id==='search'?'input':'change',()=>{limit=60;renderWeapons();});
  $('clear').onclick=()=>{for(const id of ['search','type','element','rarity','gear','source','pool'])$(id).value='';limit=60;renderWeapons();};
  $('moreWeapons').onclick=()=>{limit+=60;renderWeapons(true);};
  $('weaponList').onclick=e=>{const b=e.target.closest('[data-id]');if(b)selectWeapon(Number(b.dataset.id),{});};
  $('variants').onchange=()=>selectWeapon(Number($('variants').value),{});
  $('perkColumns').onclick=e=>{const b=e.target.closest('[data-perk]');if(!b)return;const col=Number(b.closest('[data-index]').dataset.index),id=Number(b.dataset.perk);if(selected[col]===id)delete selected[col];else selected[col]=id;detailId=id;page=0;const scroll=$('perkColumns').scrollLeft;renderRoll();$('perkColumns').scrollLeft=scroll;$('perkColumns').querySelector('[data-index="'+col+'"] [data-perk="'+id+'"]')?.focus({preventScroll:true});};
  $('enhanced').onchange=()=>{for(const c of current.columns)if(!optionsFor(c,data.perks,$('enhanced').checked).includes(selected[c.index]))delete selected[c.index];page=0;renderRoll();};
  $('matchSelected').onchange=()=>{page=0;renderCombinations();};
  $('randomRoll').onclick=()=>{const pools=filterPools(current.columns,data.perks,$('enhanced').checked,{},false);applyRoll(pools.map(p=>p[Math.floor(Math.random()*p.length)]));};
  $('resetRoll').onclick=()=>{selected={};detailId=null;page=0;renderRoll();};
  $('copyRoll').onclick=async()=>{const link=rollLink();try{await navigator.clipboard.writeText(link);$('copyStatus').textContent='Roll link copied.';}catch{window.prompt('Copy this roll link:',link);}};
  $('saveRoll').onclick=()=>{if(!current.columns.every(c=>selected[c.index]))return;const item={weapon:current.id,name:current.name,roll:{...selected}};if(!saved.some(s=>s.weapon===item.weapon&&JSON.stringify(s.roll)===JSON.stringify(item.roll))){saved.unshift(item);persistSaved();renderSaved();}$('copyStatus').textContent='Roll saved locally.';};
  $('savedList').onclick=e=>{const r=e.target.closest('[data-remove]'),o=e.target.closest('[data-open]');if(r){saved.splice(Number(r.dataset.remove),1);persistSaved();renderSaved();}else if(o){const s=saved[Number(o.dataset.open)];selectWeapon(s.weapon,s.roll);$('hero').scrollIntoView({behavior:'smooth',block:'start'});}};
  $('prev').onclick=()=>{page--;renderCombinations();};$('next').onclick=()=>{page++;renderCombinations();};
  $('combBody').onclick=e=>{const b=e.target.closest('[data-roll]');if(b){applyRoll(b.dataset.roll.split(',').map(Number));$('copyStatus').textContent='Roll loaded.';}};
  $('refresh').onclick=()=>startWorker('refresh');
  window.addEventListener('hashchange',()=>{const p=new URLSearchParams(location.hash.slice(1));if(p.get('weapon')){if(p.get('enhanced')==='1')$('enhanced').checked=true;selectWeapon(Number(p.get('weapon')),parseRoll(p.get('roll')));}});
}
function db(){
  return new Promise((resolve,reject)=>{const r=indexedDB.open('make-your-roll-catalog',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
async function cacheGet(){try{const d=await db();return await new Promise((resolve,reject)=>{const r=d.transaction('data').objectStore('data').get('manifest');r.onsuccess=()=>{d.close();resolve(r.result)};r.onerror=()=>{d.close();reject(r.error)}});}catch{return null;}}
async function cachePut(value){try{const d=await db();const t=d.transaction('data','readwrite');t.objectStore('data').put(value,'manifest');t.oncomplete=t.onerror=()=>d.close();}catch{}}
function finishWorker(){worker?.terminate();worker=null;$('refresh').disabled=false;}
/** Check or refresh public manifest data via a module worker. */
function startWorker(action){
  if(worker)return;
  $('refresh').disabled=true;
  status(action==='refresh'?'Checking Bungie…':'Checking live version…');
  try{
    worker=new Worker(new URL('./refresh.mjs?v=2',import.meta.url),{type:'module'});
    worker.onmessage=e=>{const m=e.data;
      if(m.type==='version'){
        if(m.version===data.version){status('Bungie manifest current','live');finishWorker();}
        else if(action==='refresh'){status('New catalog available; downloading…','warn');worker.postMessage({action:'download'});}
        else{status('New manifest available','warn');finishWorker();}
      }else if(m.type==='progress'){status(m.message,'warn');}
      else if(m.type==='catalog'){applyData(m.data);cachePut(m.data);status('Bungie manifest updated','live');finishWorker();}
      else if(m.type==='error'){status('Using saved manifest · offline','warn');$('apiStatus').title=m.message;finishWorker();}
    };
    worker.onerror=()=>{status('Using saved manifest · refresh unavailable','warn');finishWorker();};
    worker.postMessage({action:'check'});
  }catch(e){status('Using saved manifest','warn');finishWorker();}
}
/** Load cached or checked-in public catalog for the historical interface. */
async function init(){
  bind();try{
    const response=await fetch('./data/data.json?schema='+AVAILABILITY_SCHEMA,{cache:'no-cache'});if(!response.ok)throw Error('Catalog unavailable');const snapshot=await response.json();
    const cached=await cacheGet();applyData(cached?.availabilitySchema===AVAILABILITY_SCHEMA&&cached?.generatedAt>snapshot.generatedAt?cached:snapshot);
    startWorker('check');
  }catch(e){status('Catalog unavailable','warn');$('hero').innerHTML='<div class="hero-text"><h2>Unable to load catalog</h2><p>'+esc(e.message)+'</p><button class="subtle" onclick="location.reload()">Try again</button></div>';}
}
init();

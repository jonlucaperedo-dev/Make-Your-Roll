/**
 * My Arsenal browser entry point. Coordinates authentication, local definition loading, owned-copy filtering, roll selection, recommendations, and the explicit Guardian equip action. The DOM is defined in inventory.html.
 */
import {BUNGIE,CALLBACK,ORIGIN,authUrl,freshState,checkedCallback,exchangeCode,BungieClient,profileCopies,liveColumns,validateSelection,executeEquip,reconcileVerifiedEquip,safeId} from '../account/bungie-account.mjs?v=6';
import {groupOwnedCopies,uniqueRollCount,matchingEntries,canKeepOtherPerks,completeOwnedRoll,activeRoll,randomOwnedRoll,planSend} from './owned-groups.mjs?v=2';
import {ownedMatrixMarkup} from './owned-matrix.mjs?v=2';
import {APP_CLIENT_ID,APP_API_KEY} from '../account/public-app-config.mjs';
import {createAuthStore,REMEMBER_KEY} from '../account/auth-store.mjs?v=1';
import {matchesOwnedWeapon,groupStats,sortOwnedGroups,normalizePerkDefinition} from './arsenal-view.mjs?v=1';
import {weaponTileMarkup} from './weapon-tiles.mjs?v=3';
import {ownedVersionKind,showOwnedVersion} from '../catalog/shiny-variants.mjs?v=1';
import {recommendOwnedRoll} from './god-rolls.mjs?v=1';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const pathUrl=p=>typeof p==='string'&&/^\/(?:common|img)\/[A-Za-z0-9_./-]+$/.test(p)?BUNGIE+p:'';
const img=(p,cls='',alt='')=>pathUrl(p)?'<img src="'+esc(pathUrl(p))+'" class="'+esc(cls)+'" alt="'+esc(alt)+'" loading="lazy">':'';
const fmt=n=>Number(n).toLocaleString('en-US');
const CONFIG='myr.public.app',PENDING='myr.oauth.pending';
const storage=name=>{try{return window[name];}catch{return null;}};
const authStore=createAuthStore(storage('sessionStorage'),storage('localStorage'));
let recommendedRolls={},reconnecting=false,slotFilter='',perkLookupBudget=40,lastPerkDetail=null;
const missingPerks=new Set();
let client=null,memberships=[],membership=null,definitions={},perkDefs={},catalog=null,currentIds=new Set(),shinyIds=new Set(),characters=[],copies=[],groups=[],group=null,copy=null,cols=[],selected={},limit=60,busy=false,request={},requestWeapon=null,loadId=0;
const platformNames={1:'Xbox',2:'PlayStation',3:'Steam',4:'Blizzard',5:'Stadia',6:'Epic',10:'Demon'};
function message(id,text,error=false,success=false){const el=$(id);el.textContent=text;el.className='notice'+(error?' error':success?' success':'');}
function setStatus(text,connected=false){$('loginStatus').className='status'+(connected?' live':'');$('loginStatus').innerHTML='<i></i><span>'+esc(text)+'</span>';}
function sessionRead(key){try{return JSON.parse(sessionStorage.getItem(key)||'null');}catch{return null;}}
function sessionWrite(key,value){sessionStorage.setItem(key,JSON.stringify(value));}
function sessionRemove(key){try{sessionStorage.removeItem(key);}catch{}}
/** Decode the optional shared weapon/roll fragment; ignore malformed hashes and indexes. */
function parseRequest(fragment=location.hash){
 const params=new URLSearchParams(fragment.replace(/^#/,''));const id=Number(params.get('weapon'))||0,desired={};
 const r=params.get('roll')||'';for(const part of r.split(',')){const [idx,h]=part.split(':').map(Number);if(Number.isInteger(idx)&&idx>=0&&Number.isInteger(h)&&h>0&&h<=4294967295)desired[idx]=h;}
 return {id,desired};
}
function setOptions(id,arr,value){const el=$(id),previous=value??el.value;el.innerHTML=arr.map(([v,n])=>'<option value="'+esc(v)+'">'+esc(n)+'</option>').join('');if(arr.some(([v])=>String(v)===String(previous)))el.value=previous;}
function locationLabel(w){if(w.location==='Vault')return 'Vault';const c=characters.find(c=>c.id===w.characterId);return (c?c.name:'Guardian')+(w.equipped?' · Equipped':' · Inventory');}
function tierLabel(w){return w.gearTier?'Tier '+w.gearTier:w.definition.rarity==='Exotic'?'Exotic':'Non-tiered / unreported';}
/** Lock controls during a read/write operation so overlapping actions cannot change the selected physical copy. */
function updateBusy(value){
 busy=value;for(const id of ['refreshInventory','membership','ownedSearch','weaponType','weaponElement','weaponTier','weaponSort','location','ownerChar','includeArchived','matchRequest','clearOwned','moreCopies','ownedRandom','ownedReset','matchingCopy','signOut'])$(id).disabled=value;
 $('copyList').querySelectorAll('button').forEach(b=>b.disabled=value);
 $('slotFilters').querySelectorAll('button').forEach(b=>b.disabled=value);
 $('ownedColumns').querySelectorAll('button').forEach(b=>b.disabled=value);
 $('godRollCards').querySelectorAll('button').forEach(b=>b.disabled=value);
 $('matchingCopy').disabled=value||$('matchingCopy').options.length<2;
 renderEquip();
}
function handleAuthError(err){document.body.classList.remove('connected-arsenal');reconnecting=false;$('connectForm').querySelector('button[type=submit]').disabled=false;message('authMessage',err.message||String(err),true);if(/Origin Header|OAuth client/.test(err.message||''))document.querySelector('.auth-settings').open=true;$('signOut').hidden=true;setStatus('Not connected');$('authPanel').hidden=false;$('inventoryPanel').hidden=true;}
/** Clear local account state and session credentials; retain reconnect preference only when explicitly requested. */
function logout(clearRemembered=true){document.body.classList.remove('connected-arsenal');
 if(clearRemembered)authStore.forget();else authStore.clearAccess(client?.token||null);
 reconnecting=false;client=null;membership=null;memberships=[];characters=[];copies=[];groups=[];group=null;copy=null;selected={};loadId++;
 sessionRemove(PENDING);$('copyList').innerHTML='';$('ownedColumns').innerHTML='';$('profileTitle').textContent='Your account';$('inventoryCount').textContent='';$('connectForm').querySelector('button[type=submit]').disabled=false;$('inventoryPanel').hidden=true;$('authPanel').hidden=false;$('signOut').hidden=true;setStatus('Not connected');message('authMessage','Signed out. Your access token has been cleared.',false,true);
}
/** Load the three versioned definition snapshots; use live-drop metadata as a lookup, never as owned inventory. */
async function loadCatalog(){
 const [live,index,shiny]=await Promise.all([fetch('./data/data.json?schema=2',{cache:'no-cache'}),fetch('./data/owned-index.json?v=1',{cache:'no-cache'}),fetch('./data/shiny-index.json?v=1',{cache:'no-cache'})]);
 if(!live.ok||!index.ok||!shiny.ok)throw Error('Could not load weapon or shiny variant definitions. Refresh the page.');
 catalog=await live.json();const owned=await index.json();
 if(catalog.availabilitySchema!==2)throw Error('Current drop catalog unavailable; reload the page.');
 currentIds=new Set(catalog.weapons.map(w=>w.id));const shinyData=await shiny.json();shinyIds=new Set((shinyData.ids||[]).map(Number));
 definitions={...owned.weapons,...Object.fromEntries(catalog.weapons.map(w=>[w.id,w]))};perkDefs={...owned.perks,...catalog.perks};
 requestWeapon=definitions[request.id]||null;
 if(requestWeapon){$('ownedSearch').value=requestWeapon.name;$('matchLabel').hidden=!Object.keys(request.desired).length;$('matchRequest').checked=true;}
}
/** Initialize the API client, choose the game membership, display the private account view and load inventory. */
async function connect(cfg,auth){
 const connecting=new BungieClient({...auth,apiKey:cfg.apiKey});client=connecting;
 setStatus('Reading profile…',true);
 await loadCatalog();if(client!==connecting)return;
 const account=await connecting.memberships();if(client!==connecting)return;memberships=(account.destinyMemberships||[]).filter(m=>Number(m.membershipType)>0&&m.membershipId).map(m=>({...m,membershipId:safeId(m.membershipId,'membership')}));
 if(!memberships.length)throw Error('Bungie has no linked Destiny 2 account.');
 const primary=String(account.primaryMembershipId||'');
 membership=memberships.find(m=>m.membershipId===primary)||memberships.find(m=>Number(m.crossSaveOverride)===Number(m.membershipType))||memberships[0];
 const title=account.bungieNetUser?.displayName||membership.bungieGlobalDisplayName||membership.displayName||'Your account';
 $('profileTitle').textContent=title;setOptions('membership',memberships.map(m=>[m.membershipId,(platformNames[m.membershipType]||'Platform '+m.membershipType)+' · '+(m.bungieGlobalDisplayName||m.displayName||m.membershipId)]),membership.membershipId);
 $('authPanel').hidden=true;$('inventoryPanel').hidden=false;document.body.classList.add('connected-arsenal');$('signOut').hidden=false;setStatus('Bungie connected',true);
 reconnecting=false;$('connectForm').querySelector('button[type=submit]').disabled=false;
 await refreshInventory();
}
/** Refresh Vault and character inventory from Bungie. Generation checks prevent stale reads from replacing current state. */
async function refreshInventory(preserve=false){
 if(!client||!membership)return;const generation=++loadId,previous=preserve?{key:group?.key,desired:{...selected},copyId:copy?.id}:null;
 updateBusy(true);message('inventoryNotice','Reading Vault and characters from Bungie…');
 try{
  const raw=await client.profile(membership);if(generation!==loadId)return;
  if(!raw.profileInventory?.data||!raw.characters?.data||!raw.characterInventories?.data||!raw.characterEquipment?.data)throw Error('Bungie did not return the complete private inventory. Check the Read Destiny Inventory and Vault permission.');
  ({characters,copies}=profileCopies(raw,definitions));group=null;copy=null;selected={};cols=[];
  renderInventorySummary();
  renderList(previous);message('inventoryNotice',requestWeapon?'Looking for '+requestWeapon.name+(Object.keys(request.desired).length?' with your selected perks on one owned copy.':'.')+' Only your owned copies are shown; shiny versions are included, and older non-shiny versions are hidden unless enabled.':'Inventory loaded. Duplicate copies are combined. Shiny weapons are always included; older non-shiny versions are hidden by default.');setStatus('Bungie connected',true);
 }catch(e){if(generation!==loadId)return;if(e.code==='AUTH_EXPIRED'){reconnectExpired();return;}message('inventoryNotice',e.message||String(e),true);setStatus('Profile read failed');}
 finally{if(generation===loadId)updateBusy(false);}
}
/** Update profile counts and filter options from current copies without another network request. */
function renderInventorySummary(){
  const count=copies.length,active=copies.filter(w=>ownedVersionKind(w.hash,currentIds,shinyIds)==='current').length,shinyCount=copies.filter(w=>shinyIds.has(w.hash)).length;
  $('inventoryCount').textContent='Live inventory · '+fmt(active)+' current weapon copies'+(shinyCount?' · '+fmt(shinyCount)+' shiny':'');
  $('inventoryMetrics').innerHTML=[[new Set(copies.map(w=>w.hash)).size,'Weapon versions'],[count,'Owned copies'],[copies.filter(w=>w.location==='Vault').length,'Vault'],[copies.filter(w=>w.equipped).length,'Equipped']].map(([v,n])=>'<div class="metric"><strong>'+fmt(v)+'</strong><span>'+n+'</span></div>').join('');
  const values=k=>[...new Set(copies.map(w=>w.definition[k]).filter(Boolean))].sort();
  setOptions('weaponType',[['','All types'],...values('type').map(v=>[v,v])]);setOptions('weaponElement',[['','All elements'],...values('element').map(v=>[v,v])]);setOptions('weaponTier',[['','All tiers'],...[...new Set(copies.map(w=>w.gearTier||0))].sort((a,b)=>b-a).map(v=>[String(v),v?'Tier '+v:'Non-tiered'])]);
  setOptions('ownerChar',[['','All characters'],...characters.map(c=>[c.id,c.name+' · '+c.light])]);
}
/** Apply current/archive policy and all search, slot, tier, location and shared-roll filters to owned instances. */
function filteredCopies(){
 const filters={query:$('ownedSearch').value,slot:slotFilter,type:$('weaponType').value,element:$('weaponElement').value,tier:$('weaponTier').value},loc=$('location').value,owner=$('ownerChar').value,arch=$('includeArchived').checked,match=!$('matchLabel').hidden&&$('matchRequest').checked;
 return copies.filter(w=>{
  if(!showOwnedVersion(w.hash,currentIds,shinyIds,arch))return false;
  const names=filters.query?liveColumns(w.definition,w.sockets,w.reusable).flatMap(c=>c.ids.map(id=>perkDefs[id]?.name||'')):[];
  if(!matchesOwnedWeapon(w,filters,names))return false;
  if(loc&&w.location!==loc)return false;if(owner&&w.characterId!==owner)return false;
  if(match&&requestWeapon){
   if(w.definition.name!==requestWeapon.name||w.definition.type!==requestWeapon.type)return false;
   const actual=liveColumns(w.definition,w.sockets,w.reusable);
   if(!Object.entries(request.desired).every(([idx,id])=>actual.some(c=>c.index===Number(idx)&&c.ids.includes(Number(id)))))return false;
  }return true;
 }).sort((a,b)=>a.definition.name.localeCompare(b.definition.name)||(b.gearTier||0)-(a.gearTier||0)||(b.power||0)-(a.power||0)||locationLabel(a).localeCompare(locationLabel(b)));
}
/** Regroup matching owned copies into icon tiles, retaining the previous selection if possible. */
function renderList(previous=null){
 const state=previous||{key:group?.key,desired:{...selected},copyId:copy?.id};
 const rows=filteredCopies();groups=sortOwnedGroups(groupOwnedCopies(rows,w=>liveColumns(w.definition,w.sockets,w.reusable)),$('weaponSort').value);
 $('slotFilters').querySelectorAll('[data-slot]').forEach(b=>{const active=b.dataset.slot===slotFilter;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
 const applied=[slotFilter,$('location').value,$('ownerChar').value,$('weaponType').value,$('weaponElement').value,$('weaponTier').value,$('includeArchived').checked?'archived':''].filter(Boolean).length;$('filterCount').textContent=applied?applied+' active':'';
 const list=$('copyList');$('ownedCount').textContent=fmt(groups.length)+' weapons · '+fmt(rows.length)+' copies';$('moreCopies').hidden=groups.length<=limit;
 list.innerHTML=groups.length?groups.slice(0,limit).map(g=>{
  const w=g.entries[0].copy,stats=groupStats(g),locations=[...new Set(g.entries.map(e=>locationLabel(e.copy)))];
  return weaponTileMarkup(g,{...stats,locations:locations.join(' / '),current:currentIds.has(w.hash),shiny:shinyIds.has(w.hash)},img,g.key===state.key,busy);
 }).join(''):'<p class="empty">No matching owned weapons. Try another search or include older non-shiny copies.</p>';
 const next=groups.find(g=>g.key===state.key)||groups[0];if(next)selectGroup(next.key,next.key===state.key?state:null);else resetCopy();
}
function resetCopy(){group=null;copy=null;cols=[];selected={};$('copyDetails').hidden=true;$('ownedHero').style.backgroundImage='none';$('ownedHero').innerHTML='<div class="hero-text"><p class="eyebrow">YOUR INVENTORY</p><h2>No weapon selected.</h2><p>Choose a weapon from the catalog.</p></div>';renderEquip();}
function perk(id){return perkDefs[id]||{name:'Perk #'+id,description:'Definition not in the local index. Bungie confirms that this plug exists on an owned copy.',icon:''};}
/** Fetch a bounded number of missing public definitions and update the selected matrix once resolved. */
async function resolveMissingPerks(current){
 const key=client?.apiKey;if(!key||!current)return;
 const ids=[...new Set(current.columns.flatMap(c=>c.ids))].filter(id=>!perkDefs[id]&&!missingPerks.has(id)).slice(0,Math.min(8,perkLookupBudget));
 if(!ids.length)return;for(const id of ids)missingPerks.add(id);perkLookupBudget-=ids.length;let changed=false;
 for(let i=0;i<ids.length;i+=2)await Promise.all(ids.slice(i,i+2).map(async id=>{try{
  const response=await fetch(BUNGIE+'/Platform/Destiny2/Manifest/DestinyInventoryItemDefinition/'+id+'/',{headers:{'X-API-Key':key},credentials:'omit',cache:'force-cache'});
  if(!response.ok)return;const data=await response.json();if(data.ErrorCode!==1)return;const def=normalizePerkDefinition(data.Response);if(def){perkDefs[id]=def;changed=true;}
 }catch{}}));
 if(changed&&group&&client&&group.columns.some(c=>c.ids.some(id=>ids.includes(id)))){const detail=lastPerkDetail;renderRoll();if(detail)showPerkDetail(detail.idx,detail.id);}
}
/** Select one weapon group, restore a compatible roll and display the hero, matrix and recommendation cards. */
function selectGroup(key,restore=null){
 const next=groups.find(g=>g.key===key);if(!next)return;group=next;copy=null;
 const desired=restore?.desired||(requestWeapon?.name===group.definition.name?request.desired:{});
 selected=completeOwnedRoll(group,desired,restore?.copyId)||{};
 const first=group.entries.find(e=>e.copy.id===restore?.copyId)?.copy||group.entries[0].copy;
 $('copyDetails').hidden=false;
 const w=group.definition,hero=$('ownedHero');hero.style.backgroundImage=pathUrl(w.image)?'url("'+pathUrl(w.image)+'")':'none';
 const tiers=[...new Set(group.entries.map(e=>tierLabel(e.copy)))],stats=groupStats(group);lastPerkDetail=null;
 hero.innerHTML='<div class="hero-text"><div class="hero-weapon-icon">'+img(w.icon)+'</div><div class="hero-info"><p class="eyebrow">OWNED WEAPON</p><h2>'+esc(w.name)+'</h2><div class="chips"><span class="chip '+esc(w.rarity.toLowerCase())+'">'+esc(w.rarity)+'</span><span class="chip">'+esc(w.type)+'</span><span class="chip element">'+esc(w.element)+'</span><span class="chip gear-chip tiered">'+esc(tiers.join(' / '))+'</span>'+(stats.power?'<span class="chip power-chip">'+stats.power+' highest power</span>':'')+(shinyIds.has(group.hash)?'<span class="chip shiny-chip">✦ SHINY</span>':'')+'</div><p class="owned-location">'+group.entries.length+' owned '+(group.entries.length===1?'copy':'copies')+'</p><p class="hero-hash">Manifest ID · '+group.hash+' · '+(shinyIds.has(group.hash)?'Owned shiny / holofoil variant':currentIds.has(group.hash)?'Current obtainable version':'Archived copies already owned')+'</p></div></div>';
 $('copyList').querySelectorAll('[data-group]').forEach(b=>{const active=b.dataset.group===key;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
 message('equipStatus','');$('equipSteps').innerHTML='';$('matrixAdjustment').textContent='';const total=uniqueRollCount(group);$('ownedCombTitle').textContent=total.toLocaleString('en-US')+' unique owned '+(total===1n?'roll':'rolls');
 syncMatchingCopy(restore?.copyId||first.id);renderRoll();void resolveMissingPerks(group);
}
/** Choose one actual copy matching all selected plugs and show its active socket state. */
function syncMatchingCopy(preferredId=null){
 const matches=matchingEntries(group,selected);
 const chosen=matches.find(e=>e.copy.id===preferredId)||matches.find(e=>e.copy.id===copy?.id)||matches[0];
 copy=chosen?.copy||null;cols=group?.columns.map((c,i)=>({...c,active:chosen?.columns[i]?.active||0}))||[];
 setOptions('matchingCopy',matches.map(e=>[e.copy.id,locationLabel(e.copy)+' · '+tierLabel(e.copy)+(e.copy.power?' · '+e.copy.power+' Power':'')+' · #'+e.copy.id.slice(-6)]),copy?.id||'');
 $('matchingCount').textContent=matches.length+' of '+(group?.entries.length||0)+' owned '+((group?.entries.length||0)===1?'copy':'copies')+' support this exact roll.';
 $('matchingCopy').disabled=busy||matches.length<2;
}
function showPerkDetail(idx,id){
 const p=perk(id),c=cols.find(c=>c.index===idx);if(!c)return;lastPerkDetail={idx,id};
 const count=group.entries.filter(e=>e.columns.some(col=>col.index===idx&&col.ids.includes(id))).length;
 $('ownedPerkDetail').innerHTML=img(p.icon)+'<div><b>'+esc(p.name)+'</b><p class="matrix-detail-state">'+esc(c.label)+' · '+count+' owned '+(count===1?'copy':'copies')+(id===c.active?' · Active on selected copy':'')+(p.enhanced?' · Enhanced':'')+'</p><p>'+esc(p.description||'')+'</p></div>';
}
/** Render local PvE and PvP suggestions calculated only from owned, feasible rolls. */
function renderRecommendations(){
 recommendedRolls={};const cards=$('godRollCards');
 if(!group||!cols.length){cards.innerHTML='<p class="muted">No selectable owned rolls available.</p>';return;}
 cards.innerHTML=['pve','pvp'].map(mode=>{
  const rec=recommendOwnedRoll(group,mode,perk);recommendedRolls[mode]=rec;if(!rec)return '';
  const match=matchingEntries(group,rec.selection).length,traits=cols.filter(c=>/^trait\s*\d*$/i.test(c.label||'')||c.type==='Trait').map(c=>perk(rec.selection[c.index]).name);
  return '<article class="god-card god-'+mode+'"><div class="god-card-heading"><span class="god-mode-badge">'+(mode==='pve'?'PvE':'PvP')+'</span><span>'+ (mode==='pve'?'Activities / raids':'Crucible / Trials')+'</span></div><p class="god-traits">'+esc(traits.join(' + ')||'Best available roll')+'</p><div class="god-icon-row">'+cols.map(col=>{const p=perk(rec.selection[col.index]);return '<span class="god-icon" title="'+esc(col.label+': '+p.name)+'">'+(img(p.icon,'','')||'<span>'+esc(p.name.slice(0,2).toUpperCase())+'</span>')+'</span>';}).join('')+'</div><p class="god-reason">'+esc(rec.reason)+'</p><div class="god-footer"><span>'+match+' owned '+(match===1?'copy':'copies')+'</span><button type="button" class="subtle god-select" data-recommend="'+mode+'" '+(busy?'disabled':'')+'>Use roll</button></div></article>';
 }).join('');
}
function syncRecommendationSelection(){
 $('godRollCards').querySelectorAll('[data-recommend]').forEach(b=>{const rec=recommendedRolls[b.dataset.recommend];const active=!!rec&&Object.entries(rec.selection).every(([idx,id])=>selected[idx]===id);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));b.textContent=active?'Selected':'Use roll';});
}
/** Update selected, equipped and compatible perk states without rebuilding the full matrix. */
function syncMatrixSelection(){
 for(const button of $('ownedColumns').querySelectorAll('[data-perk]')){
  const idx=Number(button.closest('[data-index]').dataset.index),id=Number(button.dataset.perk),isSelected=selected[idx]===id,active=cols.find(c=>c.index===idx)?.active===id;
  const compatible=canKeepOtherPerks(group,selected,idx,id);
  button.classList.toggle('selected',isSelected);button.classList.toggle('game-active',active);button.classList.toggle('requires-adjustment',!compatible);
  button.setAttribute('aria-pressed',String(isSelected));
  const p=perk(id),label=p.name+(active?' · Active on selected copy':'')+(p.enhanced?' · Enhanced':'')+(!compatible?' · Changes other perk selections':'');
  button.setAttribute('aria-label',label);button.title=label;
  const dot=button.querySelector('.matrix-active-dot');if(dot)dot.hidden=!active;
 }
 syncRecommendationSelection();renderEquip();
}
/** Rebuild the selected owned-roll matrix and recommendations. */
function renderRoll(){
 $('ownedColumns').innerHTML=ownedMatrixMarkup(cols,selected,perk,img,busy);renderRecommendations();
 $('ownedPerkDetail').textContent='Hover over or select a perk to see its name and description.';
 syncMatrixSelection();const detail=cols.find(c=>c.index===lastPerkDetail?.idx&&c.ids.includes(lastPerkDetail?.id))||cols.find(c=>/Trait 1/i.test(c.label))||cols[0];if(detail)showPerkDetail(detail.index,detail.ids.includes(lastPerkDetail?.id)?lastPerkDetail.id:selected[detail.index]);
}
/** Find an exact copy supporting the entire roll that can be sent to this Guardian. */
function targetPlan(target){
 const matches=matchingEntries(group,selected);
 return planSend(matches,copy?.id,target,w=>validateSelection(w,selected,target,characters));
}
/** Render explicit per-Guardian action buttons with the actual copy and destination preview. */
function renderEquip(){
 const root=$('guardianButtons');if(!group||!copy){$('equipPreview').textContent='No owned copy supports this roll.';root.innerHTML='';return;}
 const complete=cols.length>0&&cols.every(c=>selected[c.index]);
 $('equipPreview').innerHTML='<p class="preview-title">SELECTED ROLL</p><div class="selected-roll-chips">'+cols.map(col=>{const p=perk(selected[col.index]);return '<span class="roll-chip" title="'+esc(col.label+': '+p.name)+'">'+img(p.icon,'roll-chip-icon','')+'<span>'+esc(p.name)+'</span></span>';}).join('')+'</div>';
 root.innerHTML=characters.length?characters.map(c=>{
  const plan=complete?targetPlan(c.id):{entry:null,reason:'Select one perk per socket.'};
  const w=plan.entry?.copy,disabled=busy||!w||!client;
  const source=w?locationLabel(w)+' · '+tierLabel(w)+(w.power?' · '+w.power+' Power':'')+' · #'+w.id.slice(-6):plan.reason;
  const action=w?.equipped&&w.characterId===c.id?'Apply perks on '+c.name:'Equip on '+c.name;
  const icon=img(c.emblem,'guardian-emblem','')||'<span class="guardian-emblem guardian-placeholder">'+esc(c.name.slice(0,1))+'</span>';
  return '<button class="guardian-send" type="button" data-target="'+esc(c.id)+'" data-send-copy="'+esc(w?.id||'')+'" '+(disabled?'disabled':'')+' aria-label="'+esc(action+' '+c.light+' Power. '+source)+'" title="'+esc(busy?'Waiting for Bungie…':source)+'">'+icon+'<span><b>'+esc(action)+'</b><small>'+esc(c.light+' Power')+'</small><span class="guardian-source">'+esc(busy?'Sending…':source)+'</span></span><span class="guardian-arrow" aria-hidden="true">→</span></button>';
 }).join(''):'<p class="muted">No Guardians available.</p>';
}
/** Update the complete selection and synchronize the chosen physical copy and controls. */
function setRoll(roll,preferredId=null){selected=roll;syncMatchingCopy(preferredId);syncMatrixSelection();}
/** Execute the clicked Guardian action, report progress, patch verified state locally and refresh full inventory only when necessary. */
async function equipSelected(target,copyId){
 if(busy||!group||!client||!membership)return;
 if(Date.now()>=client.expires){reconnectExpired();return;}
 const c=characters.find(x=>x.id===target),entry=matchingEntries(group,selected).find(e=>e.copy.id===copyId);
 if(!c||!entry){message('equipStatus','This roll or Guardian changed. Select the roll again.',true);return;}
 const picked=entry.copy,desired={...selected};
 try{validateSelection(picked,desired,target,characters);if(!cols.every(col=>desired[col.index]))throw Error('Select one perk per socket.');}
 catch(e){message('equipStatus',e.message,true);return;}
 // The explicit Guardian button click is the instruction to send and equip.
 // No browser confirmation and no automatic gear-write retries.
 syncMatchingCopy(picked.id);syncMatrixSelection();updateBusy(true);$('equipSteps').innerHTML='';message('equipStatus',picked.characterId===target?'Checking '+picked.definition.name+' on '+c.name+'…':'Sending '+picked.definition.name+' to '+c.name+'…');
 try{
  const result=await executeEquip({client,membership,copy:picked,target,selected:desired,characters,onProgress:(line,steps)=>{$('equipSteps').innerHTML=steps.map(s=>'<li>'+esc(s)+'</li>').join('');message('equipStatus',line);}});
  const reconciled=result.verified?reconcileVerifiedEquip(copies,result.current):null;
  if(reconciled){
   // Exact-item verification is enough to update this inventory view. Do not
   // block the next roll on a full account download and reconstruction.
   const previous={key:group?.key,desired,copyId:picked.id};
   copies=reconciled;renderInventorySummary();renderList(previous);
   message('inventoryNotice','Weapon state updated from Bungie. Refresh inventory for changes made elsewhere.');
  }else await refreshInventory(true);
  $('equipSteps').innerHTML=result.steps.map(s=>'<li>'+esc(s)+'</li>').join('');
  const outcome=result.verified?'Equipped on '+c.name+' and verified, including the selected perks.':result.equippedVerified?'Equipped on '+c.name+'; selected perks not yet verified.':'Weapon sent; Bungie accepted equip but has not verified it yet. Refresh inventory in orbit.';
  message('equipStatus',outcome,false,result.verified);
 }catch(e){const steps=e.completedSteps||[];if(e.code==='AUTH_EXPIRED'){authStore.clearAccess(client?.token);if(client)client.expires=0;setStatus('Session expired');}else if(steps.length&&client){await refreshInventory(true);$('equipSteps').innerHTML=steps.map(s=>'<li>'+esc(s)+'</li>').join('');}message('equipStatus','Stopped: '+e.message+' '+(steps.length?'Some steps completed; inventory refreshed.':'No confirmed changes.')+(e.code==='AUTH_EXPIRED'?' Refresh inventory to reconnect; this action will not retry automatically.':''),true);}
 finally{updateBusy(false);}
}
/** Start the public OAuth flow with pending state and the user’s requested browser-session preference. */
function beginAuth(cfg,remember,automatic=false){
 if(reconnecting)return;reconnecting=true;
 const clean={clientId:safeId(cfg.clientId,'client ID'),apiKey:String(cfg.apiKey||'').trim()};
 if(!clean.apiKey)throw Error('Enter your Bungie application API key.');
 const state=freshState();sessionWrite(CONFIG,clean);sessionWrite(PENDING,{state,at:Date.now(),fragment:location.hash,remember:!!remember,automatic});
 $('connectForm').querySelector('button[type=submit]').disabled=true;
 setStatus(automatic?'Reconnecting to Bungie…':'Signing in…');location.assign(authUrl(clean.clientId,state));
}
/** Recover an expired session using the saved nonsecret configuration; never retry a gear write. */
function reconnectExpired(){
 if(reconnecting)return;
 const previousToken=client?.token;authStore.clearAccess(previousToken);
 const remembered=authStore.remember();client=null;membership=null;loadId++;document.body.classList.remove('connected-arsenal');
 $('inventoryPanel').hidden=true;$('authPanel').hidden=false;$('signOut').hidden=true;
 if(remembered){try{beginAuth(remembered,true,true);return;}catch(e){handleAuthError(e);return;}}
 handleAuthError(new Error('Your Bungie session expired. Sign in again to continue.'));
}
/** Bind user interactions for the search, filters, roll icons, recommendation cards, account and Guardian buttons. */
function bind(){
 $('connectForm').onsubmit=e=>{e.preventDefault();if(reconnecting)return;message('authMessage','');
  try{
   const cfg={clientId:$('clientId').value.trim(),apiKey:$('apiKey').value.trim()};
   authStore.forget();beginAuth(cfg,$('rememberBrowser').checked);
  }catch(e){handleAuthError(e);}
 };
 window.addEventListener('storage',e=>{if(e.key===REMEMBER_KEY&&e.newValue===null&&client&&!busy)logout(false);});
 // Returning to an expired tab is safe to reconnect; never retry a gear write automatically.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&client&&!busy&&!reconnecting&&Date.now()>=client.expires)reconnectExpired();});
 $('signOut').onclick=()=>logout();
 $('membership').onchange=()=>{membership=memberships.find(m=>m.membershipId===$('membership').value)||membership;refreshInventory();};
 $('refreshInventory').onclick=()=>refreshInventory(true);
 for(const id of ['ownedSearch','weaponType','weaponElement','weaponTier','weaponSort','location','ownerChar','includeArchived','matchRequest'])$(id).addEventListener(id==='ownedSearch'?'input':'change',()=>{limit=60;renderList();});
 $('slotFilters').onclick=e=>{const button=e.target.closest('[data-slot]');if(button&&!busy){slotFilter=button.dataset.slot;limit=60;renderList();}};
 document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('inventoryPanel').hidden&&!busy&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'')){e.preventDefault();$('ownedSearch').focus();}});
 $('clearOwned').onclick=()=>{slotFilter='';$('ownedSearch').value='';$('location').value='';$('ownerChar').value='';$('weaponType').value='';$('weaponElement').value='';$('weaponTier').value='';$('weaponSort').value='name';$('includeArchived').checked=false;$('matchRequest').checked=false;limit=60;renderList();};
 $('moreCopies').onclick=()=>{limit+=60;renderList();};
 $('copyList').onclick=e=>{const b=e.target.closest('[data-group]');if(b&&!busy)selectGroup(b.dataset.group);};
 const inspectPerk=e=>{const b=e.target.closest('[data-perk]');if(!b)return;showPerkDetail(Number(b.closest('[data-index]').dataset.index),Number(b.dataset.perk));};
 $('ownedColumns').addEventListener('mouseover',inspectPerk);
 $('ownedColumns').addEventListener('focusin',inspectPerk);
 $('ownedColumns').onclick=e=>{const b=e.target.closest('[data-perk]');if(!b||busy||!group)return;const idx=Number(b.closest('[data-index]').dataset.index),id=Number(b.dataset.perk);const next=completeOwnedRoll(group,{...selected,[idx]:id},copy?.id,{index:idx,id});if(!next)return;const adjusted=Object.entries(next).some(([i,h])=>Number(i)!==idx&&selected[i]!==h);setRoll(next);showPerkDetail(idx,id);$('matrixAdjustment').textContent=adjusted?'Other selections adjusted to a combination you actually own.':'';};
 $('godRollCards').onclick=e=>{const b=e.target.closest('[data-recommend]');if(!b||busy)return;const rec=recommendedRolls[b.dataset.recommend];if(!rec)return;setRoll({...rec.selection},rec.copyId);$('matrixAdjustment').textContent=(b.dataset.recommend==='pve'?'PvE':'PvP')+' suggested roll selected. Choose a Guardian to equip it.';};
 $('ownedRandom').onclick=()=>{if(group){setRoll(randomOwnedRoll(group));$('matrixAdjustment').textContent='Random valid owned roll selected.';}};
 $('ownedReset').onclick=()=>{const entry=group?.entries.find(e=>e.copy.id===copy?.id);if(entry){setRoll(activeRoll(entry),entry.copy.id);$('matrixAdjustment').textContent='Restored the selected copy’s active perks.';}};
 $('matchingCopy').onchange=()=>{syncMatchingCopy($('matchingCopy').value);syncMatrixSelection();};
 $('guardianButtons').onclick=e=>{const b=e.target.closest('[data-target][data-send-copy]');if(b&&!b.disabled&&!busy)equipSelected(b.dataset.target,b.dataset.sendCopy);};
}
/** Initialize controls and restore authorization or handle the OAuth return callback. */
async function init(){
 bind();
 const params=new URLSearchParams(location.search),pending=sessionRead(PENDING);
 const remembered=authStore.remember();
 const cached=(!params.has('code')&&!params.has('error'))?authStore.load():null;
 const cfg=(params.has('code')||params.has('error')?sessionRead(CONFIG):cached?.cfg||remembered||sessionRead(CONFIG))||{clientId:APP_CLIENT_ID,apiKey:APP_API_KEY};
 $('clientId').value=cfg.clientId||'';$('apiKey').value=cfg.apiKey||'';
 $('rememberBrowser').checked=!!remembered||pending?.remember===true;
 // Strip authorization codes before private requests. Validate the matching one-time state.
 if(params.has('code')||params.has('error')){
  sessionRemove(PENDING);history.replaceState(null,'',location.pathname+(pending?.fragment?.startsWith('#')?pending.fragment:''));
  request=parseRequest();
  try{
   const code=checkedCallback(params,pending);reconnecting=true;$('connectForm').querySelector('button[type=submit]').disabled=true;message('authMessage','Exchanging authorization with Bungie…');setStatus('Signing in…');
   const auth=await exchangeCode(cfg,code);authStore.save(cfg,auth,pending?.remember===true);await connect(cfg,auth);
  }catch(e){client=null;if(e.code==='AUTH_EXPIRED'||!authStore.load())authStore.forget();handleAuthError(e);}
  return;
 }
 request=parseRequest();
 // A user who used Back instead of completing authorization must not be trapped in a redirect loop.
 if(pending){sessionRemove(PENDING);if(!cached){authStore.forget();handleAuthError(new Error('Sign-in was not completed. Click Sign in with Bungie to try again.'));return;}}
 if(cached){
  try{reconnecting=true;$('connectForm').querySelector('button[type=submit]').disabled=true;message('authMessage','Restoring your saved Bungie session…');await connect(cached.cfg,cached);return;}
  catch(e){client=null;reconnecting=false;if(e.code!=='AUTH_EXPIRED'){handleAuthError(e);return;}authStore.clearAccess(cached.token);}
 }
 if(remembered){try{beginAuth(remembered,true,true);}catch(e){handleAuthError(e);}}
}
init();

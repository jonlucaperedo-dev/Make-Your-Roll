import {BUNGIE,CALLBACK,ORIGIN,authUrl,freshState,checkedCallback,exchangeCode,BungieClient,profileCopies,liveColumns,validateSelection,executeEquip,safeId} from './bungie-account.mjs?v=3';
import {poolSize,rollAt} from './rolls.mjs';
import {APP_CLIENT_ID,APP_API_KEY} from './public-app-config.mjs';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const pathUrl=p=>typeof p==='string'&&/^\/(?:common|img)\/[A-Za-z0-9_./-]+$/.test(p)?BUNGIE+p:'';
const img=(p,cls='',alt='')=>pathUrl(p)?'<img src="'+esc(pathUrl(p))+'" class="'+esc(cls)+'" alt="'+esc(alt)+'" loading="lazy">':'';
const fmt=n=>Number(n).toLocaleString('en-US');
const PAGE=25,CONFIG='myr.public.app',PENDING='myr.oauth.pending';
let client=null,memberships=[],membership=null,definitions={},perkDefs={},catalog=null,currentIds=new Set(),characters=[],copies=[],copy=null,cols=[],selected={},page=0,limit=60,busy=false,request={},requestWeapon=null,loadId=0;
const platformNames={1:'Xbox',2:'PlayStation',3:'Steam',4:'Blizzard',5:'Stadia',6:'Epic',10:'Demon'};
function message(id,text,error=false,success=false){const el=$(id);el.textContent=text;el.className='notice'+(error?' error':success?' success':'');}
function setStatus(text,connected=false){$('loginStatus').className='status'+(connected?' live':'');$('loginStatus').innerHTML='<i></i><span>'+esc(text)+'</span>';}
function sessionRead(key){try{return JSON.parse(sessionStorage.getItem(key)||'null');}catch{return null;}}
function sessionWrite(key,value){sessionStorage.setItem(key,JSON.stringify(value));}
function sessionRemove(key){try{sessionStorage.removeItem(key);}catch{}}
function parseRequest(fragment=location.hash){
 const params=new URLSearchParams(fragment.replace(/^#/,''));const id=Number(params.get('weapon'))||0,desired={};
 const r=params.get('roll')||'';for(const part of r.split(',')){const [idx,h]=part.split(':').map(Number);if(Number.isInteger(idx)&&idx>=0&&Number.isInteger(h)&&h>0&&h<=4294967295)desired[idx]=h;}
 return {id,desired};
}
function setOptions(id,arr,value){const el=$(id),previous=value??el.value;el.innerHTML=arr.map(([v,n])=>'<option value="'+esc(v)+'">'+esc(n)+'</option>').join('');if(arr.some(([v])=>String(v)===String(previous)))el.value=previous;}
function locationLabel(w){if(w.location==='Vault')return 'Vault';const c=characters.find(c=>c.id===w.characterId);return (c?c.name:'Guardian')+(w.equipped?' · Equipped':' · Inventory');}
function tierLabel(w){return w.gearTier?'Tier '+w.gearTier:w.definition.rarity==='Exotic'?'Exotic':'Non-tiered / unreported';}
function updateBusy(value){
 busy=value;for(const id of ['refreshInventory','membership','ownedSearch','location','ownerChar','includeArchived','matchRequest','clearOwned','moreCopies','ownedRandom','ownedReset','ownedPrev','ownedNext','targetChar','signOut'])$(id).disabled=value;
 $('copyList').querySelectorAll('button').forEach(b=>b.disabled=value);
 $('ownedColumns').querySelectorAll('button').forEach(b=>b.disabled=value);
 $('ownedBody').querySelectorAll('button').forEach(b=>b.disabled=value);
 renderEquip();
}
function handleAuthError(err){message('authMessage',err.message||String(err),true);if(/Origin Header|OAuth client/.test(err.message||''))document.querySelector('.auth-settings').open=true;$('signOut').hidden=true;setStatus('Not connected');$('authPanel').hidden=false;$('inventoryPanel').hidden=true;}
function logout(){
 client=null;membership=null;memberships=[];characters=[];copies=[];copy=null;selected={};loadId++;
 sessionRemove(PENDING);$('inventoryPanel').hidden=true;$('authPanel').hidden=false;$('signOut').hidden=true;setStatus('Not connected');message('authMessage','Signed out. Your access token has been cleared.',false,true);
}
async function loadCatalog(){
 const [live,index]=await Promise.all([fetch('./data.json?schema=2',{cache:'no-cache'}),fetch('./owned-index.json?v=1',{cache:'no-cache'})]);
 if(!live.ok||!index.ok)throw Error('Could not load weapon definitions.');
 catalog=await live.json();const owned=await index.json();
 if(catalog.availabilitySchema!==2)throw Error('Current drop catalog unavailable; reload the page.');
 currentIds=new Set(catalog.weapons.map(w=>w.id));
 definitions={...owned.weapons,...Object.fromEntries(catalog.weapons.map(w=>[w.id,w]))};perkDefs={...owned.perks,...catalog.perks};
 requestWeapon=definitions[request.id]||null;
 if(requestWeapon){$('ownedSearch').value=requestWeapon.name;$('matchLabel').hidden=!Object.keys(request.desired).length;$('matchRequest').checked=true;}
}
async function connect(cfg,auth){
 client=new BungieClient({...auth,apiKey:cfg.apiKey});
 setStatus('Reading profile…',true);
 await loadCatalog();
 const account=await client.memberships();memberships=(account.destinyMemberships||[]).filter(m=>Number(m.membershipType)>0&&m.membershipId).map(m=>({...m,membershipId:safeId(m.membershipId,'membership')}));
 if(!memberships.length)throw Error('Bungie has no linked Destiny 2 account.');
 const primary=String(account.primaryMembershipId||'');
 membership=memberships.find(m=>m.membershipId===primary)||memberships.find(m=>Number(m.crossSaveOverride)===Number(m.membershipType))||memberships[0];
 const title=account.bungieNetUser?.displayName||membership.bungieGlobalDisplayName||membership.displayName||'Your account';
 $('profileTitle').textContent=title;setOptions('membership',memberships.map(m=>[m.membershipId,(platformNames[m.membershipType]||'Platform '+m.membershipType)+' · '+(m.bungieGlobalDisplayName||m.displayName||m.membershipId)]),membership.membershipId);
 $('authPanel').hidden=true;$('inventoryPanel').hidden=false;$('signOut').hidden=false;setStatus('Bungie connected',true);
 await refreshInventory();
}
async function refreshInventory(preserve=false){
 if(!client||!membership)return;const generation=++loadId,existing=preserve?copy?.id:null,previous=preserve?{...selected}:null;
 updateBusy(true);message('inventoryNotice','Reading Vault and characters from Bungie…');
 try{
  const raw=await client.profile(membership);if(generation!==loadId)return;
  if(!raw.profileInventory?.data||!raw.characters?.data||!raw.characterInventories?.data||!raw.characterEquipment?.data)throw Error('Bungie did not return the complete private inventory. Check the Read Destiny Inventory and Vault permission.');
  ({characters,copies}=profileCopies(raw,definitions));copy=null;selected={};cols=[];page=0;
  const count=copies.length,active=copies.filter(w=>currentIds.has(w.hash)).length;
  $('inventoryCount').textContent=fmt(count)+' weapon copies • '+fmt(active)+' current drop versions • '+fmt(copies.filter(w=>w.location==='Vault').length)+' in Vault';
  setOptions('ownerChar',[['','All characters'],...characters.map(c=>[c.id,c.name+' · '+c.light])]);
  setOptions('targetChar',[['','Choose a Guardian'],...characters.map(c=>[c.id,c.name+' · '+c.light])], $('targetChar').value);
  const list=filteredCopies();const first=existing?list.find(w=>w.id===existing):list[0];
  if(first)selectCopy(first.id,previous);else resetCopy();
  renderList();message('inventoryNotice',requestWeapon?'Looking for '+requestWeapon.name+(Object.keys(request.desired).length?' with your selected perks on one owned copy.':'.')+' Only your owned copies are shown; older versions are hidden unless enabled.':'Inventory loaded. Only your actual owned copies are shown; older versions are hidden by default.');setStatus('Bungie connected',true);
 }catch(e){if(generation!==loadId)return;message('inventoryNotice',e.message||String(e),true);setStatus('Profile read failed');}
 finally{if(generation===loadId)updateBusy(false);}
}
function filteredCopies(){
 const q=$('ownedSearch').value.trim().toLowerCase(),loc=$('location').value,owner=$('ownerChar').value,arch=$('includeArchived').checked,match=!$('matchLabel').hidden&&$('matchRequest').checked;
 return copies.filter(w=>{
  if(!arch&&!currentIds.has(w.hash))return false;
  if(q&&!w.definition.name.toLowerCase().includes(q)&&!String(w.hash).includes(q))return false;
  if(loc&&w.location!==loc)return false;if(owner&&w.characterId!==owner)return false;
  if(match&&requestWeapon){
   if(w.definition.name!==requestWeapon.name||w.definition.type!==requestWeapon.type)return false;
   const actual=liveColumns(w.definition,w.sockets,w.reusable);
   if(!Object.entries(request.desired).every(([idx,id])=>actual.some(c=>c.index===Number(idx)&&c.ids.includes(Number(id)))))return false;
  }return true;
 }).sort((a,b)=>a.definition.name.localeCompare(b.definition.name)||(b.gearTier||0)-(a.gearTier||0)||(b.power||0)-(a.power||0)||locationLabel(a).localeCompare(locationLabel(b)));
}
function renderList(){
 const rows=filteredCopies(),list=$('copyList');$('ownedCount').textContent=fmt(rows.length)+' copies';$('moreCopies').hidden=rows.length<=limit;
 list.innerHTML=rows.length?rows.slice(0,limit).map(w=>'<button type="button" class="weapon '+(w.id===copy?.id?'active':'')+'" data-instance="'+w.id+'" '+(busy?'disabled':'')+'><span class="weapon-thumb">'+img(w.definition.icon)+'</span><span class="weapon-info"><span class="name">'+esc(w.definition.name)+'</span><span class="meta">'+esc(locationLabel(w)+' · '+tierLabel(w)+(w.power?' · '+w.power:''))+'</span><span class="variant-mark '+(currentIds.has(w.hash)?'':'owned-archived')+'">'+esc(currentIds.has(w.hash)?'Current drop version':'Owned archived version')+' · #'+w.hash+'</span></span></button>').join(''):'<p class="empty">No matching owned copies. Try another search or include your archived copies.</p>';
 if(copy&&!rows.some(w=>w.id===copy.id))resetCopy();
}
function resetCopy(){copy=null;cols=[];selected={};$('copyDetails').hidden=true;$('ownedHero').innerHTML='<div class="hero-text"><p class="eyebrow">YOUR INVENTORY</p><h2>No weapon selected.</h2><p>Choose an owned copy from the catalog.</p></div>';renderEquip();}
function perk(id){return perkDefs[id]||{name:'Perk #'+id,description:'Definition not in the local index. Bungie confirms that this plug exists on this copy.',icon:''};}
function selectCopy(id,restore=null){
 const next=copies.find(w=>w.id===id);if(!next)return;
 copy=next;cols=liveColumns(copy.definition,copy.sockets,copy.reusable);page=0;selected={};
 for(const c of cols){
  const chosen=restore?.[c.index]??(requestWeapon?.name===copy.definition.name?request.desired[c.index]:undefined);
  selected[c.index]=c.ids.includes(Number(chosen))?Number(chosen):c.ids.includes(c.active)?c.active:c.ids[0];
 }
 $('copyDetails').hidden=false;
 const w=copy.definition;const hero=$('ownedHero');hero.style.backgroundImage=pathUrl(w.image)?'url("'+pathUrl(w.image)+'")':'none';
 hero.innerHTML='<div class="hero-text"><p class="eyebrow">OWNED COPY</p><h2>'+esc(w.name)+'</h2><div class="chips"><span class="chip '+esc(w.rarity.toLowerCase())+'">'+esc(w.rarity)+'</span><span class="chip">'+esc(w.type)+'</span><span class="chip element">'+esc(w.element)+'</span><span class="chip gear-chip tiered">'+esc(tierLabel(copy))+'</span>'+(copy.power?'<span class="chip">'+copy.power+' Power</span>':'')+'</div><p class="owned-location">'+esc(locationLabel(copy))+'</p><p class="hero-hash">Manifest ID · '+copy.hash+' · '+(currentIds.has(copy.hash)?'Current obtainable version':'Archived copy already owned')+'</p></div>';
 if(copy.characterId)$('targetChar').value=copy.characterId;
 else $('targetChar').value='';
 message('equipStatus','');$('equipSteps').innerHTML='';renderList();renderRoll();renderEquip();
}
function renderRoll(){
 $('ownedColumns').innerHTML=cols.length?cols.map(c=>'<div class="perk-col" data-index="'+c.index+'"><div class="perk-col-heading"><b>'+esc(c.label)+'</b><small>'+c.ids.length+' selectable</small></div>'+c.ids.map(id=>{const p=perk(id);return '<button type="button" class="perk-button '+(selected[c.index]===id?'selected':'')+'" data-perk="'+id+'" aria-pressed="'+(selected[c.index]===id)+'" '+(busy?'disabled':'')+'>'+img(p.icon)+'<span class="perk-name">'+esc(p.name)+(id===c.active?'<span class="currently">ACTIVE IN GAME</span>':'')+(p.enhanced?'<span class="enhance-badge">ENHANCED</span>':'')+'</span></button>';}).join('')+'</div>').join(''):'<p class="empty">Bungie did not expose active/selectable weapon sockets for this item. Refresh before equipping.</p>';
 renderMatrix();renderEquip();
}
function renderMatrix(){
 const pools=cols.map(c=>c.ids),total=cols.length?poolSize(pools):0,pages=Math.max(1,Math.ceil(total/PAGE));page=Math.max(0,Math.min(pages-1,page));$('ownedCombTitle').textContent=fmt(total)+' owned '+(total===1?'combination':'combinations');
 $('ownedHead').innerHTML='<tr><th>Roll</th>'+cols.map(c=>'<th>'+esc(c.label)+'</th>').join('')+'<th>Preview</th></tr>';let html='';
 for(let i=page*PAGE;i<Math.min(total,(page+1)*PAGE);i++){
  const roll=rollAt(i,pools);html+='<tr><td>'+fmt(i+1)+'</td>'+roll.map(id=>'<td><span class="cell-perk">'+img(perk(id).icon)+'<span>'+esc(perk(id).name)+'</span></span></td>').join('')+'<td><button class="load-roll" data-roll="'+roll.join(',')+'" '+(busy?'disabled':'')+'>Load</button></td></tr>';
 }
 $('ownedBody').innerHTML=html;$('ownedPage').textContent=total?fmt(page*PAGE+1)+'–'+fmt(Math.min(total,(page+1)*PAGE))+' of '+fmt(total):'No combinations available';$('ownedPrev').disabled=busy||page===0;$('ownedNext').disabled=busy||page>=pages-1;
}
function renderEquip(){
 const target=$('targetChar').value,button=$('equipButton');button.disabled=true;if(!copy){$('equipPreview').textContent='Select a copy first.';return;}
 const c=characters.find(x=>x.id===target);const changes=cols.filter(x=>selected[x.index]!==x.active);
 $('equipPreview').innerHTML='<b>'+esc(copy.definition.name)+'</b> · '+esc(locationLabel(copy))+'<br>Destination: '+esc(c?c.name+' · '+c.light:'Not selected')+'<br>Selected perks: '+esc(cols.map(col=>perk(selected[col.index]).name).join(' · ')||'None')+'<br>'+changes.length+' perk '+(changes.length===1?'change':'changes');
 if(busy){$('equipHint').textContent='Waiting for Bungie…';return;}
 try{validateSelection(copy,selected,target,characters);if(!cols.every(c=>selected[c.index]))throw Error('Select one perk per socket.');button.disabled=false;$('equipHint').textContent='You will review the action before it is sent to Bungie.';}catch(e){$('equipHint').textContent=e.message;}
}
function setRoll(roll){selected=Object.fromEntries(cols.map((c,i)=>[c.index,roll[i]]));renderRoll();}
async function equipSelected(){
 if(busy||!copy)return;const target=$('targetChar').value,c=characters.find(x=>x.id===target);
 try{validateSelection(copy,selected,target,characters);}catch(e){message('equipStatus',e.message,true);return;}
 const plan=cols.map(col=>col.label+': '+perk(selected[col.index]).name).join('\n');
 if(!window.confirm('Equip '+copy.definition.name+' on '+c.name+' ('+c.light+' Power)?\nCurrent location: '+locationLabel(copy)+'\n\n'+plan+'\n\nThis moves the selected weapon copy if necessary and changes only owned, selectable perks.'))return;
 const picked=copy,desired={...selected};updateBusy(true);$('equipSteps').innerHTML='';message('equipStatus','Checking exact item and current sockets…');
 try{
  const result=await executeEquip({client,membership,copy:picked,target,selected:desired,characters,onProgress:(line,steps)=>{$('equipSteps').innerHTML=steps.map(s=>'<li>'+esc(s)+'</li>').join('');message('equipStatus',line);}});
  if(result.verified){await refreshInventory(true);$('equipSteps').innerHTML=result.steps.map(s=>'<li>'+esc(s)+'</li>').join('');}
  message('equipStatus',result.verified?'Equipped and verified in your Destiny account.':'Bungie accepted the actions; final state is not yet verified. Refresh inventory.',false,result.verified);
 }catch(e){message('equipStatus','Stopped: '+e.message+' '+(e.completedSteps?.length?'Some steps completed; check the status list and refresh.':'No confirmed changes.'),true);}
 finally{updateBusy(false);}
}
function bind(){
 $('connectForm').onsubmit=e=>{e.preventDefault();message('authMessage','');
  try{
   const cfg={clientId:safeId($('clientId').value.trim(),'client ID'),apiKey:$('apiKey').value.trim()};
   if(!cfg.apiKey)throw Error('Enter your Bungie application API key.');
   const state=freshState();sessionWrite(CONFIG,cfg);sessionWrite(PENDING,{state,at:Date.now(),fragment:location.hash});
   location.assign(authUrl(cfg.clientId,state));
  }catch(e){handleAuthError(e);}
 };
 $('signOut').onclick=logout;
 $('membership').onchange=()=>{membership=memberships.find(m=>m.membershipId===$('membership').value)||membership;$('targetChar').value='';refreshInventory();};
 $('refreshInventory').onclick=()=>refreshInventory(true);
 for(const id of ['ownedSearch','location','ownerChar','includeArchived','matchRequest'])$(id).addEventListener(id==='ownedSearch'?'input':'change',()=>{limit=60;renderList();});
 $('clearOwned').onclick=()=>{$('ownedSearch').value='';$('location').value='';$('ownerChar').value='';$('includeArchived').checked=false;$('matchRequest').checked=false;limit=60;renderList();};
 $('moreCopies').onclick=()=>{limit+=60;renderList();};
 $('copyList').onclick=e=>{const b=e.target.closest('[data-instance]');if(b&&!busy)selectCopy(b.dataset.instance);};
 $('ownedColumns').onclick=e=>{const b=e.target.closest('[data-perk]');if(!b||busy)return;const idx=Number(b.closest('[data-index]').dataset.index),id=Number(b.dataset.perk);selected[idx]=id;const p=perk(id);$('ownedPerkDetail').innerHTML=img(p.icon)+'<div><b>'+esc(p.name)+'</b><p>'+esc(p.description||'')+'</p></div>';const scroll=$('ownedColumns').scrollLeft;renderRoll();$('ownedColumns').scrollLeft=scroll;};
 $('ownedRandom').onclick=()=>{if(cols.length)setRoll(cols.map(c=>c.ids[Math.floor(Math.random()*c.ids.length)]));};
 $('ownedReset').onclick=()=>setRoll(cols.map(c=>c.ids.includes(c.active)?c.active:c.ids[0]));
 $('ownedPrev').onclick=()=>{page--;renderMatrix();};$('ownedNext').onclick=()=>{page++;renderMatrix();};
 $('ownedBody').onclick=e=>{const b=e.target.closest('[data-roll]');if(b&&!busy)setRoll(b.dataset.roll.split(',').map(Number));};
 $('targetChar').onchange=renderEquip;$('equipButton').onclick=equipSelected;
}
async function init(){
 bind();
 const cfg=sessionRead(CONFIG)||{clientId:APP_CLIENT_ID,apiKey:APP_API_KEY};
 $('clientId').value=cfg.clientId||'';$('apiKey').value=cfg.apiKey||'';
 const params=new URLSearchParams(location.search);
 // Strip the authorization code immediately before any private API or image requests.
 if(params.has('code')||params.has('error')){
  const pending=sessionRead(PENDING);sessionRemove(PENDING);
  history.replaceState(null,'',location.pathname+(pending?.fragment?.startsWith('#')?pending.fragment:''));
  request=parseRequest();
  if(!cfg?.clientId||!cfg?.apiKey){handleAuthError(new Error('Application credentials are missing. Start sign-in again.'));return;}
  try{const code=checkedCallback(params,pending);message('authMessage','Exchanging authorization with Bungie…');setStatus('Signing in…');const auth=await exchangeCode(cfg,code);await connect(cfg,auth);}catch(e){client=null;handleAuthError(e);}
 }else request=parseRequest();
}
init();

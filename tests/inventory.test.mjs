/**
 * Offline regression suite using synthetic API responses and IDs only. Tests OAuth/storage, owned copies and plug validation, matrix/tiles, recommendations, equip paths, cache lag and action pacing.
 */
import assert from 'node:assert/strict';
import {authUrl,checkedCallback,oauthError,safeId,profileCopies,liveColumns,matchingOwned,validateSelection,executeEquip,BungieClient,exchangeCode,reconcileVerifiedEquip} from '../src/account/bungie-account.mjs';
const id='6917530123456789234',guardian='2305843009261234567',other='2305843009269999999';
const definition={id:111,name:'Test weapon',columns:[{index:0,label:'Frame'},{index:1,label:'Trait 1'},{index:2,label:'Trait 2'}]};
const baseSockets=[{plugHash:10,isVisible:true,isEnabled:true},{plugHash:11,isVisible:true,isEnabled:true},{plugHash:21,isVisible:true,isEnabled:true}];
const reusable={0:[],1:[{plugItemHash:12,canInsert:true,enabled:true},{plugItemHash:13,canInsert:false,enabled:true},{plugItemHash:14,canInsert:true,enabled:false}],2:[{plugItemHash:22,canInsert:true,enabled:true}]};
const makeProfile=(loc='vault',equipped=false)=>({profileInventory:{data:{items:loc==='vault'?[{itemHash:111,itemInstanceId:id,location:2,transferStatus:0}]:[]}},characters:{data:{[guardian]:{characterId:guardian,classType:0,light:550},[other]:{characterId:other,classType:1,light:540}}},characterInventories:{data:{[other]:{items:loc==='other'&&!equipped?[{itemHash:111,itemInstanceId:id,location:1,transferStatus:0}]:[]}}},characterEquipment:{data:{[other]:{items:equipped?[{itemHash:111,itemInstanceId:id,location:1,transferStatus:1}]:[]}}},itemComponents:{instances:{data:{[id]:{gearTier:5,primaryStat:{value:550}}}},sockets:{data:{[id]:{sockets:baseSockets}}},reusablePlugs:{data:{[id]:{plugs:reusable}}}}});
const {copies,characters}=profileCopies(makeProfile(),{111:definition});const copy=copies[0];
assert.equal(copy.id,id);assert.equal(copy.location,'Vault');assert.equal(copy.gearTier,5);
assert.deepEqual(liveColumns(definition,baseSockets,reusable).map(c=>c.ids),[[10],[11,12],[21,22]]);
assert.equal(matchingOwned(copies,111,{1:12,2:22}).length,1);assert.equal(matchingOwned(copies,111,{1:13}).length,0);
assert.throws(()=>validateSelection(copy,{1:13},guardian,characters),/not available/);
assert.throws(()=>validateSelection(profileCopies(makeProfile('other',true),{111:definition}).copies[0],{1:12},guardian,characters),/Unequip/);
assert.equal(safeId(id),id);assert.throws(()=>safeId(Number(id)),/Unsafe/);
const u=new URL(authUrl('12345','state'));assert.equal(u.hostname,'www.bungie.net');assert.equal(u.searchParams.get('response_type'),'code');assert.equal(u.searchParams.get('scope'),null);
assert.equal(checkedCallback(new URLSearchParams({code:'example',state:'state'}),{state:'state',at:1},2),'example');
assert.throws(()=>checkedCallback(new URLSearchParams({code:'example',state:'wrong'}),{state:'state',at:1},2),/state/);
const writes=[];let phase=0;
const client={profile:async()=>makeProfile(),transfer:async(m,w,ch,toVault)=>{writes.push(['transfer',w.id,ch,toVault]);},item:async()=>{
 phase++;return {characterId:phase===1?null:guardian,item:{data:{itemHash:111,itemInstanceId:id,location:phase===1?2:1,transferStatus:0}},sockets:{data:{sockets:phase<=2?baseSockets:[baseSockets[0],{...baseSockets[1],plugHash:12},{...baseSockets[2],plugHash:22}]}},reusablePlugs:{data:{plugs:reusable}},instance:{data:{isEquipped:phase>2,canEquip:true}}};
},setPerk:async(m,i,ch,idx,h)=>writes.push(['perk',i,ch,idx,h]),equip:async(m,i,ch)=>writes.push(['equip',i,ch])};
const member={membershipType:3,membershipId:'4611686012345678901'};
const outcome=await executeEquip({client,membership:member,copy,target:guardian,selected:{0:10,1:12,2:22},characters});
assert.equal(outcome.verified,true);assert.deepEqual(writes,[['transfer',id,guardian,false],['perk',id,guardian,1,12],['perk',id,guardian,2,22],['equip',id,guardian]]);
const failedWrites=[];const broken={...client,item:async()=>({}),profile:async()=>makeProfile(),transfer:async()=>{failedWrites.push('transfer');throw Error('blocked')},setPerk:async()=>failedWrites.push('perk'),equip:async()=>failedWrites.push('equip')};
await assert.rejects(executeEquip({client:broken,membership:member,copy,target:guardian,selected:{1:12},characters}),/blocked/);assert.deepEqual(failedWrites,['transfer']);
let body;
const fakeFetch=async(url,opts)=>{body={url,opts};return {ok:true,json:async()=>({ErrorCode:1,Response:{ok:true}})};};
const api=new BungieClient({apiKey:'public-test',token:'test-token',expires:Date.now()+60000},fakeFetch);
await api.setPerk(member,id,guardian,1,12);
assert.deepEqual(JSON.parse(body.opts.body),{itemId:id,characterId:guardian,membershipType:3,plug:{socketIndex:1,socketArrayType:0,plugItemHash:12}});
assert.equal(body.opts.headers.Authorization,'Bearer test-token');
const token=await exchangeCode({clientId:'123',apiKey:'test-key'},'mock-code',async(url,opts)=>{assert.ok(url.endsWith('/App/OAuth/token/'));assert.equal(opts.body.get('client_id'),'123');assert.equal(opts.body.get('client_secret'),null);return {ok:true,json:async()=>({access_token:'test',expires_in:3600})}});
assert.equal(token.token,'test');
assert.match(oauthError('server_error','OriginHeaderDoesNotMatchKey'),/https:\/\/jonlucaperedo-dev.github.io/);
await assert.rejects(exchangeCode({clientId:'123',apiKey:'test-key'},'mock-code',async()=>({ok:false,status:400,json:async()=>({error:'server_error',error_description:'OriginHeaderDoesNotMatchKey'})})),/Origin Header/);
console.log('PASS: OAuth state and public-client token exchange; exact 64-bit IDs; profile Vault and characters; owned-only plugs; transfer, perk insertion, equip, verification, rejection paths.');

 // Simulate browser fetch which requires its global receiver.
 const savedFetch=globalThis.fetch;
 try {
  globalThis.fetch=async function(url,options){
   assert.equal(this,globalThis,'fetch must be invoked on its global receiver');
   if(url.endsWith('/App/OAuth/token/'))return {ok:true,json:async()=>({access_token:'browser-token',expires_in:3600})};
   return {ok:true,json:async()=>({ErrorCode:1,Response:{ok:true}})};
  };
  const session=await exchangeCode({clientId:'123',apiKey:'test-key'},'mock-code');
  assert.equal(session.token,'browser-token');
  const browserClient=new BungieClient({...session,apiKey:'test-key'});
  assert.deepEqual(await browserClient.memberships(),{ok:true});
 } finally { globalThis.fetch=savedFetch; }
 console.log('PASS: browser-native fetch receiver for OAuth and API calls.');

const {ownedMatrixMarkup}=await import('../src/arsenal/owned-matrix.mjs');
const matrixColumns=liveColumns(definition,baseSockets,reusable);
const matrix=ownedMatrixMarkup(matrixColumns,{0:10,1:12,2:21},hash=>({name:'Perk '+hash,icon:'',enhanced:hash===12}),()=>'',false);
assert.equal((matrix.match(/class="matrix-column"/g)||[]).length,3);
assert.equal((matrix.match(/data-perk="/g)||[]).length,5); // 1+2+2, not 4 rows of combinations
assert.equal((matrix.match(/aria-pressed="true"/g)||[]).length,3);
assert.match(matrix,/class="matrix-perk selected enhanced" data-perk="12"/);
assert.match(matrix,/class="matrix-perk selected game-active" data-perk="21"/);
assert.doesNotMatch(matrix,/data-perk="(?:13|14)"/);
assert.match(ownedMatrixMarkup(matrixColumns,{},()=>({name:'<unsafe>'}),()=>'',true),/&lt;unsafe&gt;/);
assert.match(ownedMatrixMarkup([],{},()=>({}),()=>''),/did not expose/);
console.log('PASS: compact owned matrix, one selectable icon per plug, active/selected/enhanced indicators.');

const {groupOwnedCopies,uniqueRollCount,matchingEntries,canKeepOtherPerks,completeOwnedRoll,activeRoll,randomOwnedRoll}=await import('../src/arsenal/owned-groups.mjs');
const mock=(id,hash,sets)=>({id,hash,definition,sets});
const makeCols=w=>w.sets.map((ids,i)=>({index:i,label:'Socket '+i,ids,active:ids[0]}));
const grouped=groupOwnedCopies([mock('a',111,[[1],[11,12],[21]]),mock('b',111,[[1],[12],[21,22]]),mock('c',111,[[1],[11,12],[21]]),mock('d',222,[[1],[11],[22]])],makeCols);
assert.equal(grouped.length,2);const g=grouped[0];assert.equal(g.entries.length,3);
assert.deepEqual(g.columns.map(c=>c.ids),[[1],[11,12],[21,22]]);
assert.equal(uniqueRollCount(g),3n); // not 4, and duplicate copies aren't counted twice
assert.equal(matchingEntries(g,{0:1,1:11,2:22}).length,0);
assert.equal(matchingEntries(g,{0:1,1:12,2:21}).length,3);
assert.equal(canKeepOtherPerks(g,{0:1,1:11,2:21},2,22),false);
assert.deepEqual(completeOwnedRoll(g,{0:1,1:11,2:22},'a',{index:2,id:22}),{0:1,1:12,2:22});
assert.equal(matchingEntries(g,randomOwnedRoll(g,()=>0.99)).length,3);
assert.deepEqual(activeRoll(g.entries[0]),{0:1,1:11,2:21});
const diffLayout=groupOwnedCopies([mock('a',111,[[1],[11,12],[21]]),mock('b',111,[[1],[12]])],makeCols);assert.equal(diffLayout.length,2);
for(let i=0;i<60;i++){
 const cs=Array.from({length:5},(_,j)=>mock('copy'+j,111,Array.from({length:3},()=>[1,2,3].filter(()=>Math.random()>.5)).map(a=>a.length?a:[1])));
 const group=groupOwnedCopies(cs,makeCols)[0],brute=new Set();
 for(const c of cs)for(const a of c.sets[0])for(const b of c.sets[1])for(const d of c.sets[2])brute.add([a,b,d].join(','));
 assert.equal(uniqueRollCount(group),BigInt(brute.size));
}
console.log('PASS: grouped copies, exact union of rolls, no impossible cross-copy combinations, randomized count verification.');

const {createAuthStore,ACCESS_KEY,REMEMBER_KEY}=await import('../src/account/auth-store.mjs');
const fakeStorage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
let now=1000;const tab=fakeStorage(),browser=fakeStorage(),clock=()=>now,cfg={clientId:'123',apiKey:'public-key'};
const sessions=createAuthStore(tab,browser,clock);
sessions.save(cfg,{token:'test-token',expires:now+30000},false);
assert.equal(sessions.load().token,'test-token');assert.equal(browser.getItem(ACCESS_KEY),null);assert.equal(sessions.remember(),null);
sessions.save(cfg,{token:'remembered',expires:now+30000},true);
assert.equal(createAuthStore(fakeStorage(),browser,clock).load().token,'remembered');
assert.deepEqual(sessions.remember(),cfg);
now+=30001;assert.equal(sessions.load(),null);assert.equal(browser.getItem(ACCESS_KEY),null);assert.deepEqual(sessions.remember(),cfg);
sessions.save(cfg,{token:'new-token',expires:now+30000},true);sessions.clearAccess('other-token');assert.equal(sessions.load().token,'new-token');
sessions.forget();assert.equal(sessions.load(),null);assert.equal(browser.getItem(REMEMBER_KEY),null);
assert.throws(()=>sessions.save(cfg,{token:'expired',expires:now-1},true),/unusable/);
const revoked=new BungieClient({apiKey:'test',token:'revoked',expires:Date.now()+60000},async()=>({ok:false,status:401,json:async()=>({})}));
await assert.rejects(revoked.memberships(),e=>e.code==='AUTH_EXPIRED');
const expired=new BungieClient({apiKey:'test',token:'expired',expires:Date.now()-1},async()=>{throw Error('Should not call')});
await assert.rejects(expired.memberships(),e=>e.code==='AUTH_EXPIRED');
console.log('PASS: remembered browser, reload, expiration cleanup, sign-out, rejected token, no refresh secret.');

const {planSend}=await import('../src/arsenal/owned-groups.mjs');
const preferred={copy:{...copy,id:'1',equipped:true,characterId:other,location:'Equipped',transferStatus:1}};
const vault={copy:{...copy,id:'2'}};
const onTarget={copy:{...copy,id:'3',characterId:guardian,location:'Character'}};
const selectedRoll={0:10,1:12,2:22};
const canSend=w=>validateSelection(w,selectedRoll,guardian,characters);
assert.equal(planSend([preferred,vault,onTarget],'1',guardian,canSend).entry.copy.id,'3');
assert.equal(planSend([preferred,vault,onTarget],'2',guardian,canSend).entry.copy.id,'2');
assert.equal(planSend([preferred],'1',guardian,canSend).entry,null);
assert.match(planSend([preferred],'1',guardian,canSend).reason,/Unequip/);
assert.equal(planSend([],null,guardian,canSend).entry,null);
console.log('PASS: one-click Guardian plans choose a valid exact copy, honor preferred copy, or disable unsupported destinations.');

const {matchesOwnedWeapon,normalizeSlot,groupStats,sortOwnedGroups,normalizePerkDefinition}=await import('../src/arsenal/arsenal-view.mjs');
const solar={...copy,gearTier:5,power:550,definition:{...definition,name:'Abyss Defiant',type:'Auto Rifle',slot:'Energy slot',element:'Solar',rarity:'Legendary'}};
assert.equal(normalizeSlot('Energy slot'),'energy');
assert.equal(matchesOwnedWeapon(solar,{query:'solar heal clip',slot:'energy',tier:'5'},['Heal Clip','Incandescent']),true);
assert.equal(matchesOwnedWeapon(solar,{query:'solar kill clip'},['Heal Clip']),false);
assert.equal(matchesOwnedWeapon(solar,{slot:'power'},[]),false);
assert.equal(matchesOwnedWeapon(solar,{type:'Hand Cannon'},[]),false);
assert.equal(sortOwnedGroups(grouped,'copies')[0].entries.length,3);
assert.deepEqual(groupStats({entries:[{copy:solar}]}),{copies:1,power:550,tier:5});
assert.equal(normalizePerkDefinition({displayProperties:{name:'Precision Frame',description:'Test',icon:'/common/test.png'},itemTypeDisplayName:'Intrinsic'}).name,'Precision Frame');
assert.equal(normalizePerkDefinition({}),null);
console.log('PASS: owned search tokens and filters, group sorting, missing perk definition normalization.');

const {elementInfo,weaponTileMarkup}=await import('../src/arsenal/weapon-tiles.mjs');
for(const element of ['Kinetic','Arc','Solar','Void','Stasis','Strand'])assert.match(elementInfo(element).icon,/^\/common\/destiny2_content\/icons\/DestinyDamageTypeDefinition_/);
assert.equal(elementInfo('Unknown').icon,'');
assert.equal(elementInfo('constructor').key,'unknown');
const tileGroup={key:'111:0,1',definition:{name:'Test & Weapon',element:'Solar',type:'Auto Rifle',icon:'/common/test.png'},entries:[{copy:solar}]};
const tile=weaponTileMarkup(tileGroup,{copies:1,power:550,tier:5,current:true,locations:'Vault'},(p,cl)=>p?'<img src="'+p+'" class="'+cl+'">':'',true,false);
assert.match(tile,/weapon-tile active/);assert.match(tile,/element-solar/);assert.match(tile,/aria-pressed="true"/);assert.match(tile,/Test &amp; Weapon/);assert.match(tile,/weapon-tile-image/);assert.match(tile,/weapon-element-icon/);assert.doesNotMatch(tile,/weapon-info/);
console.log('PASS: icon-only weapon tiles, Bungie element badges, selection accessibility and safe fallbacks.');

const moreTile=weaponTileMarkup({...tileGroup,entries:[{copy:solar},{copy:solar}]},{copies:2,current:true},()=>'',false,false);
assert.match(moreTile,/weapon-duplicate-badge[^>]*>\+1<\/span>/);
assert.doesNotMatch(tile,/weapon-duplicate-badge/);
assert.match(weaponTileMarkup(tileGroup,{copies:4,current:true},()=>''),/weapon-duplicate-badge[^>]*>\+3<\/span>/);
const delayedWrites=[];let equipped=false;
const delayedClient={profile:async()=>makeProfile(),transfer:async()=>delayedWrites.push('transfer'),item:async()=>({characterId:null,instance:{data:{isEquipped:false,canEquip:false}}}),character:async()=>({
 equipment:{data:{items:equipped?[{itemHash:111,itemInstanceId:id,location:1}]:[]}},inventory:{data:{items:equipped?[]:[{itemHash:111,itemInstanceId:id,location:1}]}},itemComponents:{instances:{data:{[id]:{canEquip:false,isEquipped:equipped}}},sockets:{data:{[id]:{sockets:baseSockets}}},reusablePlugs:{data:{[id]:{plugs:reusable}}}}
}),setPerk:async()=>{throw Error('no perk change required');},equip:async()=>{delayedWrites.push('equip');equipped=true;}};
const delayed=await executeEquip({client:delayedClient,membership:member,copy,target:guardian,selected:{0:10,1:11,2:21},characters,sleep:async()=>{}});
assert.equal(delayed.verified,true);assert.deepEqual(delayedWrites,['transfer','equip']);
const rejected={...delayedClient,equip:async()=>{throw Error('DestinyCannotEquipItem')}};
equipped=false;await assert.rejects(executeEquip({client:rejected,membership:member,copy,target:guardian,selected:{0:10,1:11,2:21},characters,sleep:async()=>{}}),e=>/could not equip/.test(e.message)&&e.completedSteps.some(s=>s.includes('Transferred')));
const unconfirmed={...delayedClient,equip:async()=>{},character:async()=>({inventory:{data:{items:[{itemHash:111,itemInstanceId:id}]}},equipment:{data:{items:[]}},itemComponents:{sockets:{data:{[id]:{sockets:baseSockets}}},reusablePlugs:{data:{[id]:{plugs:reusable}}}}})};
const pending=await executeEquip({client:unconfirmed,membership:member,copy,target:guardian,selected:{0:10,1:11,2:21},characters,sleep:async()=>{}});
assert.equal(pending.verified,false);assert.equal(pending.equippedVerified,false);
await api.character(member,guardian);assert.match(body.url,/\/Character\/2305843009261234567\/\?components=201,205,300,305,310$/);
await api.item(member,id);assert.match(body.url,/components=300,305,307,310$/);
console.log('PASS: duplicate count badges, destination cache fallback, explicit equip despite stale canEquip, rejection and verified/not-verified results.');

const {recommendOwnedRoll,scorePerk}=await import('../src/arsenal/god-rolls.mjs');
const demoDefs={10:{name:'Frame'},11:{name:'Heal Clip'},12:{name:'Keep Away'},21:{name:'Incandescent'},22:{name:'Precision Instrument'},23:{name:'Demolitionist'}};
const godDef={name:'Solar Auto',type:'Auto Rifle',element:'Solar',ammo:'Primary',slot:'Energy slot'};
const cg=(id,sets,tier=5)=>({id,hash:999,definition:godDef,sets,gearTier:tier,power:500});
const colFor=w=>w.sets.map((ids,i)=>({index:i,label:i===0?'Frame':'Trait '+i,type:i===0?'Intrinsic':'Trait',ids,active:ids[0]}));
const groupGod=groupOwnedCopies([cg('pve',[[10],[11],[21]]),cg('pvp',[[10],[12],[22]]),cg('other',[[10],[23],[21]])],colFor)[0];
const pve=recommendOwnedRoll(groupGod,'pve',id=>demoDefs[id]),pvp=recommendOwnedRoll(groupGod,'pvp',id=>demoDefs[id]);
assert.deepEqual(pve.selection,{0:10,1:11,2:21});assert.equal(pve.copyId,'pve');
assert.deepEqual(pvp.selection,{0:10,1:12,2:22});assert.equal(pvp.copyId,'pvp');
assert.equal(matchingEntries(groupGod,pve.selection).length,1);assert.equal(matchingEntries(groupGod,pvp.selection).length,1);
assert.equal(recommendOwnedRoll({columns:[],entries:[]},'pve',()=>({})),null);
assert.ok(scorePerk({name:'Bait and Switch'},{label:'Trait 2'},{type:'Rocket Launcher',ammo:'Heavy'},'pve').score>scorePerk({name:'Bait and Switch'},{label:'Trait 2'},{type:'Rocket Launcher',ammo:'Heavy'},'pvp').score);
for(let i=0;i<30;i++){const cs=Array.from({length:4},(_,j)=>cg('x'+j,[[10],[11,12,23].filter(()=>Math.random()>.5),[21,22].filter(()=>Math.random()>.5)].map(a=>a.length?a:[10])));const g=groupOwnedCopies(cs,colFor)[0];for(const mode of ['pve','pvp'])assert.ok(matchingEntries(g,recommendOwnedRoll(g,mode,id=>demoDefs[id]).selection).length);}
console.log('PASS: PvE/PvP recommendations choose distinct compatible owned rolls, contextual scoring and no fabricated combinations.');

const {collectShinyIds,ownedVersionKind,showOwnedVersion}=await import('../src/catalog/shiny-variants.mjs');
const currentSet=new Set([111]),shinySet=new Set([222]);
assert.equal(ownedVersionKind(111,currentSet,shinySet),'current');assert.equal(ownedVersionKind(222,currentSet,shinySet),'shiny');assert.equal(ownedVersionKind(333,currentSet,shinySet),'archived');
assert.equal(showOwnedVersion(222,currentSet,shinySet),true);assert.equal(showOwnedVersion(333,currentSet,shinySet),false);assert.equal(showOwnedVersion(333,currentSet,shinySet,true),true);
assert.deepEqual(collectShinyIds({a:{itemType:3,equippable:true,displayProperties:{name:'Shiny'},isHolofoil:true,hash:222},b:{itemType:3,equippable:true,displayProperties:{name:'Old'},isHolofoil:false,hash:333},c:{itemType:2,equippable:true,displayProperties:{name:'Armor'},isHolofoil:true,hash:444}}),[222]);
const shinyTile=weaponTileMarkup(tileGroup,{copies:1,shiny:true,current:false},()=>'',false,false);assert.match(shinyTile,/Owned shiny \/ holofoil variant/);assert.doesNotMatch(shinyTile,/Owned archived version/);
console.log('PASS: owned shiny variants remain visible without claiming retired regular versions are current drops.');

 // Model the critical path against API mocks: a large profile fetch is forbidden
 // on fast paths, while exact identity, socket permission and final state remain mandatory.
const snapshot=(loc,eq=false,sockets=baseSockets,instanceId=id)=>({characterId:loc==='Vault'?null:loc==='Other'?other:guardian,item:{data:{itemHash:111,itemInstanceId:instanceId,location:loc==='Vault'?2:1,transferStatus:eq?1:0}},instance:{data:{isEquipped:eq,gearTier:5,primaryStat:{value:550}}},sockets:{data:{sockets}},reusablePlugs:{data:{plugs:reusable}}});
const finalSockets=[baseSockets[0],{...baseSockets[1],plugHash:12},baseSockets[2]];
function fastMock({start='Vault',equipped=false,sockets=baseSockets,staleReads=0}={}){
 let loc=start,eq=equipped,active=sockets,readsAfter=0;const calls=[];
 const api={
  profile:async()=>{calls.push('profile');throw Error('Unexpected full profile read');},
  item:async()=>{calls.push('item');if(eq&&active!==sockets&&readsAfter++<staleReads)return snapshot(loc,eq,sockets);return snapshot(loc,eq,active);},
  transfer:async(m,w,ch,toVault)=>{calls.push(toVault?'to-vault':'from-vault');assert.equal(w.id,id);loc=toVault?'Vault':'Target';eq=false;},
  setPerk:async(m,i,ch,index,hash)=>{calls.push('perk:'+index);assert.equal(i,id);assert.equal(ch,guardian);assert.equal(loc,'Target');active=active.map((s,j)=>j===index?{...s,plugHash:hash}:s);},
  equip:async(m,i,ch)=>{calls.push('equip');assert.equal(i,id);assert.equal(ch,guardian);assert.equal(loc,'Target');eq=true;}
 };
 return {api,calls};
}
const desiredFast={0:10,1:11,2:21};
const candidate=(loc,eq=false)=>({...copy,definition:{...definition,slot:'Energy slot'},characterId:loc==='Vault'?null:loc==='Other'?other:guardian,location:loc==='Vault'?'Vault':eq?'Equipped':'Character',equipped:eq});
async function testFast(opts,desired,expected){
 const {api,calls}=fastMock(opts);
 const result=await executeEquip({client:api,membership:member,copy:candidate(opts.start||'Vault',opts.equipped),target:guardian,selected:desired,characters,sleep:async()=>{}});
 assert.equal(result.verified,true);assert.deepEqual(calls,expected);assert.equal(result.current.id,id);return result;
}
await testFast({start:'Target',equipped:true},desiredFast,['item']); // no writes and no follow-up read
await testFast({start:'Target',equipped:true},{...desiredFast,1:12},['item','perk:1','item']);
await testFast({start:'Target'},desiredFast,['item','equip','item']);
await testFast({start:'Vault'},desiredFast,['item','from-vault','equip','item']);
await testFast({start:'Other'},desiredFast,['item','to-vault','from-vault','equip','item']);
await testFast({start:'Vault'},{...desiredFast,1:12},['item','from-vault','item','perk:1','equip','item']);
await testFast({start:'Target',equipped:true,staleReads:2},{...desiredFast,1:12},['item','perk:1','item','item','item']);
const changed=fastMock({start:'Other'});
await assert.rejects(executeEquip({client:changed.api,membership:member,copy:candidate('Vault'),target:guardian,selected:desiredFast,characters}),/location changed/);
assert.deepEqual(changed.calls,['item']);
const mismatch=fastMock({start:'Vault'});mismatch.api.item=async()=>snapshot('Vault',false,baseSockets,'123');
await assert.rejects(executeEquip({client:mismatch.api,membership:member,copy:candidate('Vault'),target:guardian,selected:desiredFast,characters}),/different weapon instance/);
assert.deepEqual(mismatch.calls,[]);
const invalid=fastMock({start:'Target',equipped:true});
await assert.rejects(executeEquip({client:invalid.api,membership:member,copy:candidate('Target',true),target:guardian,selected:{...desiredFast,1:13},characters}),/not available/);
assert.deepEqual(invalid.calls,['item']);
const final=await testFast({start:'Target',equipped:true},{...desiredFast,1:12},['item','perk:1','item']);
const previous={...candidate('Target',true),id:'2',hash:222,transferStatus:1};
const untouched={...candidate('Target',true),id:'3',hash:333,definition:{...definition,slot:'Kinetic slot'}};
const next=reconcileVerifiedEquip([candidate('Target',true),previous,untouched],final.current);
assert.equal(next[0].sockets[1].plugHash,12);assert.equal(next[1].equipped,false);assert.equal(next[1].location,'Character');assert.equal(next[2],untouched);
assert.equal(reconcileVerifiedEquip([previous],final.current),null);
console.log('PASS: fast-path request counts, no-op equip, perk-only change, direct Vault/character transfers, cache lag, strict preflight, verified local inventory reconciliation.');

 // Virtual time: verify API limits without flaky real-time assertions.
let tick=1000;const stamps=[],waits=[];
const rateClient=new BungieClient({apiKey:'test',token:'test',expires:60000},async(url,opts)=>{
 stamps.push([url.split('/').filter(Boolean).at(-1),tick,opts.method]);
 return {ok:true,json:async()=>({ErrorCode:1,Response:{},ThrottleSeconds:url.includes('/EquipItem/')?2:0})};
},{now:()=>tick,sleep:async ms=>{waits.push(ms);tick+=ms;}});
await rateClient.transfer(member,copy,other,true);
await rateClient.transfer(member,copy,guardian,false);
await rateClient.setPerk(member,id,guardian,1,12);
await rateClient.setPerk(member,id,guardian,2,22);
await rateClient.equip(member,id,guardian);
await rateClient.item(member,id);
assert.deepEqual(stamps.map(x=>x[1]),[1000,1150,1300,1850,2000,4000]);
assert.deepEqual(waits,[150,150,550,150,2000]);
let writeAttempts=0;
const blockedRate=new BungieClient({apiKey:'test',token:'test',expires:60000},async()=>{writeAttempts++;return {ok:false,status:429,json:async()=>({ErrorCode:36,ErrorStatus:'ThrottleLimitExceeded',ThrottleSeconds:2})}},{now:()=>tick,sleep:async ms=>{tick+=ms;}});
await assert.rejects(blockedRate.equip(member,id,guardian),/ThrottleLimitExceeded/);assert.equal(writeAttempts,1);
console.log('PASS: serial write pacing, transfer/equip at 150ms, socket inserts at 550ms, server throttle respected without replaying failed writes.');

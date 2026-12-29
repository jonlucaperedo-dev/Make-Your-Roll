/**
 * Bungie OAuth and authenticated inventory API. Validates exact instances, serializes write actions, and verifies transfer, socket and equip results. IDs are strings to avoid JavaScript integer precision loss.
 */
export const BUNGIE='https://www.bungie.net';
export const CALLBACK='https://jonlucaperedo-dev.github.io/Make-Your-Roll/inventory.html';
export const ORIGIN='https://jonlucaperedo-dev.github.io';
const PLATFORM=BUNGIE+'/Platform';
// Native browser fetch must retain its Window/global receiver when used by the client.
const browserFetch=(...args)=>globalThis.fetch(...args);
export const COMPONENTS='100,102,200,201,205,300,305,310';
const ID=/^\d{1,20}$/;
/** Validate a numeric ID without rounding a 64-bit Bungie identifier. Reject unsafe numeric inputs. */
export function safeId(value,label='ID'){if(typeof value==='number'&&!Number.isSafeInteger(value))throw Error('Unsafe '+label+' received from Bungie');const s=String(value??'');if(!ID.test(s))throw Error('Invalid '+label);return s;}
/** Build the public-client authorization URL with a caller-generated state nonce. */
export function authUrl(clientId,state){
 const u=new URL(BUNGIE+'/en/OAuth/Authorize');u.searchParams.set('client_id',safeId(clientId,'client ID'));u.searchParams.set('response_type','code');u.searchParams.set('state',state);return u.href;
}
/** Generate a cryptographically random OAuth state nonce. */
export function freshState(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');}
/** Translate common OAuth failures into actionable, redacted messages. */
export function oauthError(error,description=''){
 const detail=String(description||'').trim();
 if(/OriginHeaderDoesNotMatchKey|Origin header does not match/i.test(detail))return 'Bungie rejected this site’s Origin Header. In your Bungie application settings set Origin Header to '+ORIGIN+' (no path or trailing slash), save, and sign in again.';
 if(/invalid_client|confidential|client_secret|Cannot parse client_id/i.test(error+' '+detail))return 'Bungie rejected the OAuth client. Confirm the application uses Public client type and the correct client ID/API key. Do not enter a client secret.';
 if(/invalid_grant|expired|authorization code/i.test(error+' '+detail))return 'The Bungie authorization code is invalid or expired. Click Sign in with Bungie again to create a new session.';
 if(/access_denied|denied/i.test(error+' '+detail))return 'Bungie authorization was declined. Sign in again and accept the requested permissions.';
 const safeDetail=detail.replace(/[A-Za-z0-9_-]{24,}/g,'[redacted]').slice(0,160);
 return 'Bungie sign-in failed ('+String(error||'unknown error')+').'+(safeDetail?' '+safeDetail:' Check application settings and try again.');
}
/** Validate pending state and age before returning the single-use authorization code. */
export function checkedCallback(params,pending,now=Date.now()){
 if(!pending||typeof pending.state!=='string'||pending.state!==params.get('state')||now-pending.at>600000||pending.at>now)throw Error('Sign-in session expired or state did not match. Start again.');
 if(params.get('error'))throw Error(oauthError(params.get('error'),params.get('error_description')));
 const code=params.get('code');if(!code)throw Error('Bungie did not return an authorization code.');
 return code;
}
/** Exchange an authorization code for a bounded short-lived access token using the public client. */
export async function exchangeCode(cfg,code,fetcher=browserFetch){
 const res=await fetcher(PLATFORM+'/App/OAuth/token/',{method:'POST',credentials:'include',cache:'no-store',headers:{'Content-Type':'application/x-www-form-urlencoded','X-API-Key':cfg.apiKey},body:new URLSearchParams({grant_type:'authorization_code',code,client_id:cfg.clientId})});
 let json;try{json=await res.json();}catch{throw Error('Bungie token endpoint did not return JSON. Verify your registered Origin and public client.');}
 if(!res.ok||!json.access_token){throw Error(oauthError(json.error||json.ErrorStatus||res.status,json.error_description||json.Message));}
 const seconds=Number(json.expires_in);if(!Number.isFinite(seconds)||seconds<=15)throw Error('Bungie returned an invalid token expiry.');
 return {token:json.access_token,expires:Date.now()+Math.max(0,Math.min(seconds,3600)-15)*1000};
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
export class AuthExpiredError extends Error{constructor(){super('Bungie sign-in expired; reconnect to continue.');this.name='AuthExpiredError';this.code='AUTH_EXPIRED';}}
/** Authenticated API client with injected fetch and timing for deterministic tests. Writes are queued; reads and writes respect server throttle hints. */
export class BungieClient{
 constructor({apiKey,token,expires},fetcher=browserFetch,{now=Date.now,sleep=delay}={}){this.apiKey=apiKey;this.token=token;this.expires=expires;this.fetcher=fetcher;this.now=now;this.sleep=sleep;this.lastWrite=-Infinity;this.lastAction=new Map();this.throttleUntil=0;this.writeQueue=Promise.resolve();}
 async call(path,body){
  if(body===undefined)return this.request(path,body);
  // Keep writes ordered, with documented action-specific limits (plus a small margin).
  // Never replay a write automatically: a failed response may still have changed the game.
  const job=this.writeQueue.then(()=>this.request(path,body));
  this.writeQueue=job.catch(()=>{});return job;
 }
 async request(path,body){
  if(!path.startsWith('/')||/^\/\//.test(path))throw Error('Invalid Bungie API path');
  const write=body!==undefined;
  const gap=path.endsWith('/InsertSocketPlugFree/')?550:150;
  if(this.now()>=this.expires)throw new AuthExpiredError();
  const now=this.now(),wait=Math.max(0,this.throttleUntil-now,write?Math.max(150-(now-this.lastWrite),gap-(now-(this.lastAction.get(path)??-Infinity))):0);
  if(wait)await this.sleep(wait);
  if(this.now()>=this.expires)throw new AuthExpiredError();
  if(write){this.lastWrite=this.now();this.lastAction.set(path,this.lastWrite);}
  const r=await this.fetcher(PLATFORM+path,{method:write?'POST':'GET',credentials:'include',cache:'no-store',headers:{'X-API-Key':this.apiKey,Authorization:'Bearer '+this.token,...(write?{'Content-Type':'application/json'}:{})},...(write?{body:JSON.stringify(body)}:{})});
  if(r.status===401)throw new AuthExpiredError();
  let j;try{j=await r.json();}catch{throw Error('Bungie returned an unreadable response (HTTP '+r.status+').');}
  const throttle=Number(j.ThrottleSeconds||0);
  if(Number.isFinite(throttle)&&throttle>0)this.throttleUntil=Math.max(this.throttleUntil,this.now()+throttle*1000);
  if(!r.ok||j.ErrorCode!==1)throw Error((j.ErrorStatus||'HTTP '+r.status)+(j.Message?': '+j.Message:''));
  return j.Response;
 }
 memberships(){return this.call('/User/GetMembershipsForCurrentUser/');}
 profile(m){return this.call('/Destiny2/'+safeId(m.membershipType)+'/Profile/'+safeId(m.membershipId)+'/?components='+COMPONENTS);}
 item(m,id){return this.call('/Destiny2/'+safeId(m.membershipType)+'/Profile/'+safeId(m.membershipId)+'/Item/'+safeId(id)+'/?components=300,305,307,310');}
 character(m,id){return this.call('/Destiny2/'+safeId(m.membershipType)+'/Profile/'+safeId(m.membershipId)+'/Character/'+safeId(id)+'/?components=201,205,300,305,310');}
 transfer(m,item,characterId,transferToVault){
  return this.call('/Destiny2/Actions/Items/TransferItem/',{itemReferenceHash:Number(item.hash),stackSize:1,transferToVault:!!transferToVault,itemId:safeId(item.id),characterId:safeId(characterId),membershipType:Number(m.membershipType)});
 }
 setPerk(m,id,characterId,index,hash){
  if(!Number.isInteger(index)||index<0||!Number.isInteger(hash)||hash<=0||hash>4294967295)throw Error('Invalid socket or plug');
  return this.call('/Destiny2/Actions/Items/InsertSocketPlugFree/',{itemId:safeId(id),characterId:safeId(characterId),membershipType:Number(m.membershipType),plug:{socketIndex:index,socketArrayType:0,plugItemHash:hash}});
 }
 equip(m,id,characterId){return this.call('/Destiny2/Actions/Items/EquipItem/',{itemId:safeId(id),characterId:safeId(characterId),membershipType:Number(m.membershipType)});}
}
/** Normalize profile inventory, character inventory and equipment into unique exact weapon instances plus Guardian summaries. Excludes Postmaster and unknown definitions. */
export function profileCopies(profile,definitions){
 const all=new Map();
 const charData=profile.characters?.data||{};
 const characters=Object.values(charData).map(c=>({id:safeId(c.characterId,'character'),name:({0:'Titan',1:'Hunter',2:'Warlock'})[c.classType]||'Guardian',light:c.light||0,emblem:c.emblemPath||'',classType:c.classType}));
 const add=(raw,location,characterId=null,equipped=false)=>{
  if(!raw?.itemInstanceId)return;const hash=Number(raw.itemHash),definition=definitions[hash];if(!definition)return;
  // Postmaster is not the vault or normal character inventory. Do not attempt to transfer from it.
  if(raw.bucketHash===215593132||raw.location===4||raw.location===3)return;
  const id=safeId(raw.itemInstanceId,'weapon instance');
  const instance=profile.itemComponents?.instances?.data?.[id]||{};
  const sockets=profile.itemComponents?.sockets?.data?.[id]?.sockets||[];
  const reusable=profile.itemComponents?.reusablePlugs?.data?.[id]?.plugs||{};
  all.set(id,{id,hash,definition,location,characterId,equipped,gearTier:instance.gearTier??null,power:instance.primaryStat?.value??null,transferStatus:raw.transferStatus??null,instance,sockets,reusable});
 };
 for(const item of profile.profileInventory?.data?.items||[])add(item,'Vault');
 for(const [id,p] of Object.entries(profile.characterInventories?.data||{}))for(const item of p.items||[])add(item,'Character',safeId(id));
 for(const [id,p] of Object.entries(profile.characterEquipment?.data||{}))for(const item of p.items||[])add(item,'Equipped',safeId(id),true);
 return {characters,copies:[...all.values()]};
}
/** Derive selectable socket options from visible active plugs and explicitly enabled, insertable reusable plugs on this exact copy. */
export function liveColumns(definition,sockets,reusable){
 const columns=[];
 for(const col of definition.columns||[]){
  const socket=sockets[col.index];if(!socket||socket.isVisible!==true)continue;
  const active=Number(socket.plugHash||0);
  const owned=[];
  if(active&&socket.isEnabled!==false)owned.push(active);
  // Never use the manifest's hypothetical/randomized pools for an owned weapon.
  // Bungie must explicitly say the alternative is both insertable and enabled.
  for(const p of reusable[col.index]||[])if(p.canInsert===true&&p.enabled===true&&Number(p.plugItemHash)>0)owned.push(Number(p.plugItemHash));
  const ids=[...new Set(owned)];if(ids.length)columns.push({...col,ids,active});
 }
 return columns;
}
/** Return physical copies that support every requested socket selection; a definition hash optionally limits matches. */
export function matchingOwned(copies,requestedWeapon,desired){
 return copies.filter(copy=>{
  if(requestedWeapon&&copy.hash!==Number(requestedWeapon))return false;
  const cols=liveColumns(copy.definition,copy.sockets,copy.reusable);
  return Object.entries(desired||{}).every(([idx,id])=>cols.some(c=>c.index===Number(idx)&&c.ids.includes(Number(id))));
 });
}
/** Reject missing characters, invalid transfer states, equipped weapons on another Guardian, and unavailable plugs before any write. */
export function validateSelection(copy,selection,target,characters){
 if(!copy||!characters.some(c=>c.id===target))throw Error('Choose an owned weapon and a destination character.');
 if(copy.equipped&&copy.characterId!==target)throw Error('Unequip this weapon on its current character first; equipped weapons cannot be transferred.');
 if(copy.characterId!==target&&copy.transferStatus!==null&&(copy.transferStatus&2))throw Error('This item cannot be transferred.');
 const columns=liveColumns(copy.definition,copy.sockets,copy.reusable);
 if(!columns.length)throw Error('Bungie did not expose this copy’s usable sockets. Refresh inventory.');
 for(const [index,hash] of Object.entries(selection)){
  const c=columns.find(c=>c.index===Number(index));if(!c||!c.ids.includes(Number(hash)))throw Error('Selected perk is not available on this exact copy.');
 }
 return columns;
}
// Prefer the small exact-item endpoint. Never infer a vault location from null characterId alone.
/** Normalize a complete GetItem response; ambiguous location or socket data falls back to the full profile. */
function itemSnapshot(response,actual){
 const raw=response?.item?.data,instance=response?.instance?.data;
 if(raw?.itemInstanceId&&String(raw.itemInstanceId)!==actual.id||raw?.itemHash&&Number(raw.itemHash)!==actual.hash)throw Error('Bungie returned a different weapon instance.');
 if(!raw||String(raw.itemInstanceId)!==actual.id||Number(raw.itemHash)!==actual.hash||!instance)return null;
 if(raw.bucketHash===215593132||[3,4].includes(Number(raw.location)))throw Error('Weapon is no longer in the Vault or normal character inventory. Refresh inventory.');
 const vault=Number(raw.location)===2,character=Number(raw.location)===1;
 const characterId=response.characterId?String(response.characterId):null;
 if(vault&&characterId||character&&!characterId||!vault&&!character||character&&typeof instance.isEquipped!=='boolean')return null;
 const sockets=response.sockets?.data?.sockets,reusable=response.reusablePlugs?.data?.plugs;
 if(!Array.isArray(sockets)||!reusable||typeof reusable!=='object')return null;
 const equipped=character&&instance.isEquipped===true;
 return {...actual,characterId,location:vault?'Vault':equipped?'Equipped':'Character',equipped,instance,gearTier:instance.gearTier??actual.gearTier,power:instance.primaryStat?.value??actual.power,transferStatus:raw.transferStatus??null,sockets,reusable};
}
// GetItem can lag after a transfer. Character inventory is an independent source.
/** Accept the item snapshot only when its character ID matches the intended destination. */
function destinationFromItem(response,actual,target){
 if(String(response?.characterId)!==target)return null;
 return itemSnapshot(response,actual);
}
/** Recover exact item and socket state from the destination inventory or equipment if GetItem is stale. */
function destinationFromCharacter(response,actual,target){
 const same=w=>String(w?.itemInstanceId)===actual.id&&Number(w?.itemHash)===actual.hash&&w.bucketHash!==215593132&&![3,4].includes(Number(w.location));
 const equipped=(response?.equipment?.data?.items||[]).find(same);
 const owned=equipped||(response?.inventory?.data?.items||[]).find(same);
 if(!owned)return null;
 const components=response?.itemComponents||{},instance=components.instances?.data?.[actual.id]||{};
 const sockets=components.sockets?.data?.[actual.id]?.sockets,reusable=components.reusablePlugs?.data?.[actual.id]?.plugs;
 if(!Array.isArray(sockets)||!reusable||typeof reusable!=='object')return null;
 return {...actual,characterId:target,location:equipped?'Equipped':'Character',equipped:!!equipped,instance,gearTier:instance.gearTier??actual.gearTier,power:instance.primaryStat?.value??actual.power,transferStatus:owned.transferStatus??actual.transferStatus,sockets,reusable};
}
/** Require every desired socket to be active and not disabled. */
function selectedAreActive(current,selected){
 return !!current&&Object.entries(selected).every(([idx,h])=>{const s=current.sockets[Number(idx)];return Number(s?.plugHash)===Number(h)&&s?.isEnabled!==false;});
}
function fatalRead(e){return e.code==='AUTH_EXPIRED'||/different weapon instance|no longer in the Vault/.test(e.message);}
/** Attempt a small item read, optionally using the character endpoint as a fallback; retain state for truthful partial results. */
async function readDestination(client,membership,actual,target,acceptable,allowCharacter=true){
 let retained=null,readError=null;
 try{const current=destinationFromItem(await client.item(membership,actual.id),actual,target);if(current){retained=current;if(acceptable(current))return {current,accepted:true};}}
 catch(e){if(fatalRead(e))throw e;readError=e;}
 if(allowCharacter&&typeof client.character==='function'){
  try{const current=destinationFromCharacter(await client.character(membership,target),actual,target);if(current){retained=current;if(acceptable(current))return {current,accepted:true};}}
  catch(e){if(fatalRead(e))throw e;readError=e;}
 }
 return {current:retained,accepted:false,readError};
}
/** Read the exact item first; fall back to the profile only when required. Reject stale location and invalid rolls before writes. */
async function preflight(client,membership,copy,characters,selected,target){
 let actual=null,owners=characters;
 try{actual=itemSnapshot(await client.item(membership,copy.id),copy);}catch(e){if(fatalRead(e))throw e;}
 // Only use the big profile read when GetItem lacks authoritative location/socket data.
 if(!actual){
  const before=profileCopies(await client.profile(membership),{[copy.hash]:copy.definition});
  actual=before.copies.find(w=>w.id===copy.id);owners=before.characters;
 }
 validateSelection(actual,selected,target,owners);
 if(actual.location!==copy.location||actual.characterId!==copy.characterId)throw Error('Weapon location changed. Refresh inventory and select the roll again.');
 return {actual,owners};
}
// Reconcile only a positively verified item. A successful equip displaces the
// previous weapon in the same slot on that Guardian; no other items are changed.
/** Patch local inventory with verified weapon state and mark the prior weapon in the same destination slot unequipped. Return null if reconciliation is unsafe. */
export function reconcileVerifiedEquip(copies,current){
 if(!current?.equipped||!current.characterId||!copies.some(w=>w.id===current.id&&w.hash===current.hash))return null;
 const slot=w=>String(w.definition?.slot||'').toLowerCase().replace(/\s+slot$/,'');
 const targetSlot=slot(current);
 if(!['kinetic','energy','power'].includes(targetSlot))return null;
 return copies.map(w=>w.id===current.id?current:w.equipped&&w.characterId===current.characterId&&slot(w)===targetSlot?{...w,equipped:false,location:'Character',instance:{...w.instance,isEquipped:false},transferStatus:w.transferStatus==null?null:w.transferStatus&~1}:w);
}
const POLL=[0,350,750,1500,2500,4000];
/** Apply an explicit user-selected roll to one Guardian. Skip redundant reads/writes, move through Vault if necessary, verify final selected plugs and equipped state, and preserve completed steps on failure. */
export async function executeEquip({client,membership,copy,target,selected,characters,onProgress=()=>{},sleep=delay}){
 const steps=[];
 const note=message=>{steps.push(message);onProgress(message,steps.slice());};
 const verified=current=>{note('Verified equipped weapon and every selected perk.');return {verified:true,equippedVerified:true,perksVerified:true,current,steps};};
 const {actual,owners}=await preflight(client,membership,copy,characters,selected,target);
 try{
  const transferred=actual.characterId!==target;
  let current=actual;
  if(transferred){
   if(actual.characterId){await client.transfer(membership,actual,actual.characterId,true);note('Moved weapon from source character into Vault.');}
   await client.transfer(membership,actual,target,false);note('Transferred weapon to destination character.');
   // If no perk changes are needed, explicit EquipItem can immediately follow
   // the accepted transfer; its server checks the exact destination instance.
   // For changed perks, confirm destination sockets before writing.
   if(!selectedAreActive(actual,selected)){
    let validationError=null,readError=null;current=null;
    for(let i=0;i<POLL.length;i++){
     if(POLL[i])await sleep(POLL[i]);
     const result=await readDestination(client,membership,actual,target,state=>{
      try{validateSelection(state,selected,target,owners);return true;}catch(e){validationError=e;return false;}
     },i===0||i===2||i===POLL.length-1);
     readError=result.readError||readError;
     if(result.accepted){current=result.current;break;}
    }
    if(!current){if(validationError)throw Error('Weapon reached the destination, but Bungie could not confirm the selected perks: '+validationError.message);throw Error('Bungie has not yet confirmed the exact weapon on the destination Guardian.'+(readError?' '+readError.message:''));}
    note('Confirmed the exact weapon on the destination Guardian.');
   }
  }else note('Weapon is already on destination character.');
  // Reuse preflight state for weapons already on the target. For transfers with
  // no changes required, avoid an unnecessary second read prior to equip.
  validateSelection(current,selected,target,owners);
  let changed=false;
  for(const [index,hash] of Object.entries(selected)){
   if(!selectedAreActive(current,{[index]:hash})){await client.setPerk(membership,actual.id,target,Number(index),Number(hash));changed=true;note('Applied socket '+index+' (perk '+hash+').');}
  }
  if(!transferred&&current.equipped&&!changed)return verified(current);
  if(transferred||!current.equipped){
   onProgress('Equipping weapon on destination Guardian…',steps.slice());
   try{await client.equip(membership,actual.id,target);}
   catch(e){if(e.code==='AUTH_EXPIRED')throw e;throw Error('Bungie could not equip the weapon: '+e.message+' (Equip requires orbit, a social space, or offline; check level and Exotic restrictions.)');}
   note('Bungie accepted the equip request.');
  }else note('Weapon was already equipped on destination character.');
  onProgress('Checking equipped weapon and selected perks…',steps.slice());
  let equippedVerified=false,perksVerified=false;
  for(let i=0;i<POLL.length;i++){
   if(POLL[i])await sleep(POLL[i]);
   const result=await readDestination(client,membership,actual,target,state=>state.equipped&&selectedAreActive(state,selected),i===0||i===2||i===POLL.length-1);
   if(result.current){equippedVerified=result.current.equipped;perksVerified=selectedAreActive(result.current,selected);}
   if(result.accepted)return verified(result.current);
  }
  note(equippedVerified?'Weapon equipped, but Bungie has not confirmed all selected perks.':'Equip request accepted, but the equipped state has not yet appeared in Bungie inventory.');
  return {verified:false,equippedVerified,perksVerified,steps};
 }catch(e){e.completedSteps=steps;throw e;}
}

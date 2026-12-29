export const BUNGIE='https://www.bungie.net';
export const CALLBACK='https://jonlucaperedo-dev.github.io/Make-Your-Roll/inventory.html';
export const ORIGIN='https://jonlucaperedo-dev.github.io';
const PLATFORM=BUNGIE+'/Platform';
// Native browser fetch must retain its Window/global receiver when used by the client.
const browserFetch=(...args)=>globalThis.fetch(...args);
export const COMPONENTS='100,102,200,201,205,300,305,310';
const ID=/^\d{1,20}$/;
export function safeId(value,label='ID'){if(typeof value==='number'&&!Number.isSafeInteger(value))throw Error('Unsafe '+label+' received from Bungie');const s=String(value??'');if(!ID.test(s))throw Error('Invalid '+label);return s;}
export function authUrl(clientId,state){
 const u=new URL(BUNGIE+'/en/OAuth/Authorize');u.searchParams.set('client_id',safeId(clientId,'client ID'));u.searchParams.set('response_type','code');u.searchParams.set('state',state);return u.href;
}
export function freshState(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');}
export function oauthError(error,description=''){
 const detail=String(description||'').trim();
 if(/OriginHeaderDoesNotMatchKey|Origin header does not match/i.test(detail))return 'Bungie rejected this site’s Origin Header. In your Bungie application settings set Origin Header to '+ORIGIN+' (no path or trailing slash), save, and sign in again.';
 if(/invalid_client|confidential|client_secret|Cannot parse client_id/i.test(error+' '+detail))return 'Bungie rejected the OAuth client. Confirm the application uses Public client type and the correct client ID/API key. Do not enter a client secret.';
 if(/invalid_grant|expired|authorization code/i.test(error+' '+detail))return 'The Bungie authorization code is invalid or expired. Click Sign in with Bungie again to create a new session.';
 if(/access_denied|denied/i.test(error+' '+detail))return 'Bungie authorization was declined. Sign in again and accept the requested permissions.';
 const safeDetail=detail.replace(/[A-Za-z0-9_-]{24,}/g,'[redacted]').slice(0,160);
 return 'Bungie sign-in failed ('+String(error||'unknown error')+').'+(safeDetail?' '+safeDetail:' Check application settings and try again.');
}
export function checkedCallback(params,pending,now=Date.now()){
 if(!pending||typeof pending.state!=='string'||pending.state!==params.get('state')||now-pending.at>600000||pending.at>now)throw Error('Sign-in session expired or state did not match. Start again.');
 if(params.get('error'))throw Error(oauthError(params.get('error'),params.get('error_description')));
 const code=params.get('code');if(!code)throw Error('Bungie did not return an authorization code.');
 return code;
}
export async function exchangeCode(cfg,code,fetcher=browserFetch){
 const res=await fetcher(PLATFORM+'/App/OAuth/token/',{method:'POST',credentials:'include',cache:'no-store',headers:{'Content-Type':'application/x-www-form-urlencoded','X-API-Key':cfg.apiKey},body:new URLSearchParams({grant_type:'authorization_code',code,client_id:cfg.clientId})});
 let json;try{json=await res.json();}catch{throw Error('Bungie token endpoint did not return JSON. Verify your registered Origin and public client.');}
 if(!res.ok||!json.access_token){throw Error(oauthError(json.error||json.ErrorStatus||res.status,json.error_description||json.Message));}
 const seconds=Number(json.expires_in);if(!Number.isFinite(seconds)||seconds<=15)throw Error('Bungie returned an invalid token expiry.');
 return {token:json.access_token,expires:Date.now()+Math.max(0,Math.min(seconds,3600)-15)*1000};
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
export class AuthExpiredError extends Error{constructor(){super('Bungie sign-in expired; reconnect to continue.');this.name='AuthExpiredError';this.code='AUTH_EXPIRED';}}
export class BungieClient{
 constructor({apiKey,token,expires},fetcher=browserFetch){this.apiKey=apiKey;this.token=token;this.expires=expires;this.fetcher=fetcher;this.lastWrite=0;}
 async call(path,body){
  if(Date.now()>=this.expires)throw new AuthExpiredError();
  if(!path.startsWith('/')||/^\/\//.test(path))throw Error('Invalid Bungie API path');
  const write=body!==undefined;if(write){await delay(Math.max(0,650-(Date.now()-this.lastWrite)));this.lastWrite=Date.now();}
  const r=await this.fetcher(PLATFORM+path,{method:write?'POST':'GET',credentials:'include',cache:'no-store',headers:{'X-API-Key':this.apiKey,Authorization:'Bearer '+this.token,...(write?{'Content-Type':'application/json'}:{})},...(write?{body:JSON.stringify(body)}:{})});
  if(r.status===401)throw new AuthExpiredError();
  let j;try{j=await r.json();}catch{throw Error('Bungie returned an unreadable response (HTTP '+r.status+').');}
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
export function matchingOwned(copies,requestedWeapon,desired){
 return copies.filter(copy=>{
  if(requestedWeapon&&copy.hash!==Number(requestedWeapon))return false;
  const cols=liveColumns(copy.definition,copy.sockets,copy.reusable);
  return Object.entries(desired||{}).every(([idx,id])=>cols.some(c=>c.index===Number(idx)&&c.ids.includes(Number(id))));
 });
}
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
// GetItem can lag after a transfer. A destination character's inventory/equipment
// is a second official source of location and equipment state for the exact instance.
function destinationFromItem(response,actual,target){
 if(String(response?.characterId)!==target)return null;
 const raw=response.item?.data,instance=response.instance?.data||{};
 if(raw?.itemInstanceId&&String(raw.itemInstanceId)!==actual.id||raw?.itemHash&&Number(raw.itemHash)!==actual.hash)throw Error('Bungie returned a different weapon instance.');
 return {...actual,characterId:target,location:instance.isEquipped===true?'Equipped':'Character',equipped:instance.isEquipped===true,instance,transferStatus:raw?.transferStatus??actual.transferStatus,sockets:response.sockets?.data?.sockets||[],reusable:response.reusablePlugs?.data?.plugs||{}};
}
function destinationFromCharacter(response,actual,target){
 const same=w=>String(w?.itemInstanceId)===actual.id&&Number(w?.itemHash)===actual.hash;
 const equipped=(response?.equipment?.data?.items||[]).find(same);
 const owned=equipped||(response?.inventory?.data?.items||[]).find(same);
 if(!owned)return null;
 const components=response?.itemComponents||{},instance=components.instances?.data?.[actual.id]||{};
 return {...actual,characterId:target,location:equipped?'Equipped':'Character',equipped:!!equipped,instance,transferStatus:owned.transferStatus??actual.transferStatus,sockets:components.sockets?.data?.[actual.id]?.sockets||[],reusable:components.reusablePlugs?.data?.[actual.id]?.plugs||{}};
}
function selectedAreActive(current,selected){
 return !!current&&Object.entries(selected).every(([idx,h])=>Number(current.sockets[Number(idx)]?.plugHash)===Number(h));
}
async function readDestination(client,membership,actual,target,acceptable){
 let retained=null,readError=null;
 try{const current=destinationFromItem(await client.item(membership,actual.id),actual,target);if(current){retained=current;if(acceptable(current))return {current,accepted:true};}}
 catch(e){if(e.code==='AUTH_EXPIRED'||/different weapon instance/.test(e.message))throw e;readError=e;}
 if(typeof client.character==='function'){
  try{const current=destinationFromCharacter(await client.character(membership,target),actual,target);if(current){retained=current;if(acceptable(current))return {current,accepted:true};}}
  catch(e){if(e.code==='AUTH_EXPIRED')throw e;readError=e;}
 }
 return {current:retained,accepted:false,readError};
}
export async function executeEquip({client,membership,copy,target,selected,characters,onProgress=()=>{},sleep=delay}){
 const steps=[];
 const note=message=>{steps.push(message);onProgress(message,steps.slice());};
 const before=profileCopies(await client.profile(membership),{[copy.hash]:copy.definition});
 const actual=before.copies.find(w=>w.id===copy.id);
 validateSelection(actual,selected,target,before.characters);
 if(actual.location!==copy.location||actual.characterId!==copy.characterId)throw Error('Weapon location changed. Refresh inventory and select the roll again.');
 try{
  const transferred=actual.characterId!==target;
  if(transferred){
   if(actual.characterId){await client.transfer(membership,actual,actual.characterId,true);note('Moved weapon from source character into Vault.');}
   await client.transfer(membership,actual,target,false);note('Transferred weapon to destination character.');
  }else note('Weapon is already on destination character.');
  // Wait for Bungie's read caches to confirm ownership and selectable sockets before writes.
  let current=null,validationError=null,readError=null;
  for(const ms of [0,1000,2000,3500,5000]){
   if(ms)await sleep(ms);
   const result=await readDestination(client,membership,actual,target,state=>{
    try{validateSelection(state,selected,target,before.characters);return true;}catch(e){validationError=e;return false;}
   });
   readError=result.readError||readError;
   if(result.accepted){current=result.current;break;}
  }
  if(!current){if(validationError)throw Error('Weapon reached the destination, but Bungie could not confirm the selected perks: '+validationError.message);throw Error('Bungie has not yet confirmed the exact weapon on the destination Guardian.'+(readError?' '+readError.message:''));}
  note('Confirmed the exact weapon on the destination Guardian.');
  const cols=validateSelection(current,selected,target,before.characters);
  for(const [index,hash] of Object.entries(selected)){
   const c=cols.find(c=>c.index===Number(index));
   if(c.active!==Number(hash)){await client.setPerk(membership,actual.id,target,Number(index),Number(hash));note('Applied socket '+index+' (perk '+hash+').');}
  }
  // Equip is a separate, explicit Bungie write. A stale canEquip flag after transfer
  // is not authoritative; EquipItem itself enforces any game restrictions.
  if(transferred||!current.equipped){
   onProgress('Equipping weapon on destination Guardian…',steps.slice());
   try{await client.equip(membership,actual.id,target);}
   catch(e){if(e.code==='AUTH_EXPIRED')throw e;throw Error('Bungie could not equip the weapon: '+e.message+' (Equip requires orbit, a social space, or offline; check level and Exotic restrictions.)');}
   note('Bungie accepted the equip request.');
  }else note('Weapon was already equipped on destination character.');
  let equippedVerified=false,perksVerified=false;
  for(const ms of [0,1200,2500,4000,6000]){
   if(ms)await sleep(ms);
   const result=await readDestination(client,membership,actual,target,state=>state.equipped&&selectedAreActive(state,selected));
   if(result.current){equippedVerified=result.current.equipped;perksVerified=selectedAreActive(result.current,selected);}
   if(result.accepted){note('Verified equipped weapon and every selected perk.');return {verified:true,equippedVerified:true,perksVerified:true,steps};}
  }
  note(equippedVerified?'Weapon equipped, but Bungie has not confirmed all selected perks.':'Equip request accepted, but the equipped state has not yet appeared in Bungie inventory.');
  return {verified:false,equippedVerified,perksVerified,steps};
 }catch(e){e.completedSteps=steps;throw e;}
}

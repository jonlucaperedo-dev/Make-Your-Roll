/**
 * Browser session store. Always uses short-lived public-client tokens, optionally remembers them on a trusted browser, and removes expired or mismatched records.
 */
// Only short-lived Bungie public-client access tokens are retained. No client secret or refresh token.
export const ACCESS_KEY='myr.oauth.access.v1', REMEMBER_KEY='myr.oauth.remember.v1';
const validConfig=c=>!!c&&/^\d{1,20}$/.test(String(c.clientId))&&typeof c.apiKey==='string'&&c.apiKey.length>0;
const configOf=c=>({clientId:String(c.clientId),apiKey:c.apiKey});
const read=(s,k)=>{try{return JSON.parse(s?.getItem(k)||'null');}catch{return null;}};
const write=(s,k,v)=>{try{if(!s)return false;s.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
const remove=(s,k)=>{try{s?.removeItem(k);}catch{}};
const sameConfig=(a,b)=>a?.clientId===b?.clientId&&a?.apiKey===b?.apiKey;
/** Construct a store using injected session/local storage and clock; returns load, save, remember, clearAccess and forget methods. */
export function createAuthStore(tab,browser,clock=Date.now){
 function remember(){const cfg=read(browser,REMEMBER_KEY);return validConfig(cfg)?configOf(cfg):null;}
 function valid(record){return record&&validConfig(record.cfg)&&typeof record.token==='string'&&record.token.length>0&&Number.isFinite(record.expires)&&record.expires>clock()&&record.expires<=clock()+3600000;}
 function clearAccess(expected=null){for(const storage of [tab,browser]){const item=read(storage,ACCESS_KEY);if(!expected||item?.token===expected)remove(storage,ACCESS_KEY);}}
 function forget(){clearAccess();remove(browser,REMEMBER_KEY);}
 function load(){
  const local=read(browser,ACCESS_KEY),session=read(tab,ACCESS_KEY),pref=remember();
  if(!valid(local)||!pref||!sameConfig(local.cfg,pref))remove(browser,ACCESS_KEY);
  if(!valid(session))remove(tab,ACCESS_KEY);
  const candidates=[session,valid(local)&&pref&&sameConfig(local.cfg,pref)?local:null].filter(valid);
  return candidates.sort((a,b)=>b.expires-a.expires)[0]||null;
 }
 function save(cfg,auth,rememberBrowser){
  const record={cfg:configOf(cfg),token:auth.token,expires:auth.expires};
  if(!valid(record))throw Error('Bungie returned an unusable session.');
  write(tab,ACCESS_KEY,record);
  if(rememberBrowser){if(write(browser,REMEMBER_KEY,record.cfg))write(browser,ACCESS_KEY,record);}
  else{remove(browser,ACCESS_KEY);remove(browser,REMEMBER_KEY);}
  return record;
 }
 return {load,save,remember,clearAccess,forget};
}

/**
 * Historical catalog web worker, retained with the old UI. Receives check/refresh actions and posts version, progress, catalog, or error messages.
 */
import {getMeta,downloadManifest} from '../src/catalog/manifest.mjs?v=2';
self.onmessage=async e=>{
  try {
    const meta=await getMeta();
    if(e.data.action==='check'){self.postMessage({type:'version',version:meta.version});return;}
    const data=await downloadManifest(meta,message=>self.postMessage({type:'progress',message}));
    self.postMessage({type:'catalog',data});
  }catch(err){self.postMessage({type:'error',message:err.message||'Unable to connect to Bungie'});}
};

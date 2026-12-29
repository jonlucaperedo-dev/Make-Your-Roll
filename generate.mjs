import fs from 'node:fs';
import {compactManifest,components,downloadManifest,getMeta} from './manifest.mjs';
const data=process.argv[2]==='--local'
 ?compactManifest(JSON.parse(fs.readFileSync('/tmp/bungie-manifest.json','utf8')).Response.version,...components.map(k=>JSON.parse(fs.readFileSync('/tmp/'+k+'.json','utf8'))))
 :await downloadManifest(await getMeta(),console.log);
fs.writeFileSync('data.json',JSON.stringify(data));
console.log(data.version,data.weapons.length,'weapons',Object.keys(data.perks).length,'perks');

/**
 * Node CLI to regenerate data/data.json from official manifest components. The --local option consumes cached raw components under /tmp for offline development.
 */
import fs from 'node:fs';
import {compactManifest,components,downloadManifest,getMeta} from '../src/catalog/manifest.mjs';
const data=process.argv[2]==='--local'
 ?compactManifest(JSON.parse(fs.readFileSync('/tmp/bungie-current.json','utf8')).Response.version,...components.map(k=>JSON.parse(fs.readFileSync('/tmp/'+k+'.json','utf8'))))
 :await downloadManifest(await getMeta(),console.log);
fs.writeFileSync(new URL('../data/data.json',import.meta.url),JSON.stringify(data));
console.log(data.version,data.weapons.length,'weapons',Object.keys(data.perks).length,'perks');

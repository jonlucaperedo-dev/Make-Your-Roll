/**
 * Stage the production static site without bundling or additional dependencies.
 * Only public runtime paths are copied; tests, documentation and legacy code
 * remain in the Git repository. Running this script recreates dist/.
 */
import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
const runtimePaths = ['index.html', 'inventory.html', '.nojekyll', 'src', 'styles', 'data'];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const name of runtimePaths) {
  await cp(path.join(root, name), path.join(output, name), { recursive: true, force: true });
}
console.log('Production site staged in dist/');

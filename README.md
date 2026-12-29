# Make Your Roll
An unofficial Destiny 2 weapon and perk explorer built with static HTML, CSS, and native JavaScript modules.

## Data
The site checks Bungie's public [GetDestinyManifest](https://bungie-net.github.io/multi/operation_get_Destiny2-GetDestinyManifest.html) endpoint. The compact snapshot in `data.json` is created from official English inventory, plug set, stat, and damage type definitions. The refresh button checks the version and, if it changed, downloads and indexes the new definitions in a background web worker. The updated compact catalog is cached in IndexedDB. No API key or Bungie account is required for these public manifest endpoints.

Rolls are the Cartesian product of perk socket plug hashes from randomized plug sets first, otherwise reusable/fixed plugs; a plug must be visible and roll-eligible in its manifest pool. The display excludes mods, trackers, masterworks, cosmetics, and catalysts. These are theoretical manifest combinations, not a guarantee of droppable or craftable rolls; Bungie can enforce additional server-side restrictions. Distinct plug hashes can share names.

## Development
- `node generate.mjs`: refresh the checked-in catalog from Bungie (requires outbound HTTPS).
- `node test.mjs`: validate data references and roll enumeration, including exact selected-perk matching.
- Serve the repository root with a local static web server; no build dependencies.
- `manifest.mjs`: data normalization and public API fetching.
- `rolls.mjs`: combinatorial enumeration and selection filters.
- `app.mjs`: interface, search, roll selection, local saving and sharing.

Destiny 2 and its artwork are owned by Bungie. This application is unofficial.

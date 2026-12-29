# Make Your Roll
An unofficial Destiny 2 weapon and perk explorer built with static HTML, CSS, and native JavaScript modules.

## Data
The site checks Bungie's public [GetDestinyManifest](https://bungie-net.github.io/multi/operation_get_Destiny2-GetDestinyManifest.html) endpoint. The compact snapshot in `data.json` is created from official English inventory, plug set, stat, damage type, collectible, vendor, and activity definitions. The refresh button checks the version and, if it changed, downloads and indexes the new definitions in a background web worker. The updated compact catalog is cached in IndexedDB. No API key or Bungie account is required for these public manifest endpoints.

Rolls are the Cartesian product of perk socket plug hashes from randomized plug sets first, otherwise reusable/fixed plugs; a plug must be visible and roll-eligible in its manifest pool. The display excludes mods, trackers, masterworks, cosmetics, and catalysts. These are theoretical manifest combinations, not a guarantee of droppable or craftable rolls; Bungie can enforce additional server-side restrictions. Distinct plug hashes can share names.

## Current drop availability
The catalog includes only positively sourced, currently obtainable versions. It uses the manifest's actively dropped vendor categories, activity rewards, drop attunement records and currently supported raid, dungeon, destination, exotic mission and random-engrams pools from [Bungie Update 9.7.0](https://www.bungie.net/7/en/News/Article/destiny_update_9_7_0), [Return of the Director](https://www.bungie.net/7/en/News/Article/dev_insights_return_of_the_director), the [May 29, 2026 TWID](https://www.bungie.net/7/en/News/Article/twid_05_29_2026), and [documented classic Exotic mission pools](https://www.bungie.net/7/en/News/Article/this_week_in_destiny_08102023). The availability evidence and release/gear metadata are visible in the catalog. Only the latest known obtainable release of each weapon name/type is included; cosmetic Holofoil variants and older perk pools are excluded. Adept names are distinct when they have supported sources. Direct vendor-only purchases and arbitrary historic collections records are not eligible. Availability is deliberately conservative: a weapon without positive evidence is omitted. Some sources rotate or depend on expansion ownership, triumph completion, crafting progress, or difficulty; the public manifest does not guarantee a drop for every account at this moment.

## Development
- `node generate.mjs`: refresh the checked-in catalog from Bungie (requires outbound HTTPS).
- `node test.mjs`: validate data references and roll enumeration, including exact selected-perk matching.
- Serve the repository root with a local static web server; no build dependencies.
- `manifest.mjs`: data normalization and public API fetching.
- `availability.mjs`: active-pool/source evidence, gear tier classification and newest obtainable versions.
- `rolls.mjs`: combinatorial enumeration and selection filters.
- `app.mjs`: interface, search, roll selection, local saving and sharing.

Destiny 2 and its artwork are owned by Bungie. This application is unofficial.

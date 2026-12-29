# Make Your Roll

The homepage now opens My Arsenal. Signing in is required to see any weapons; the live-drop dataset is used only as an internal definition and version lookup, not a browsable unowned catalog.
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

## My Arsenal: sign in, inspect owned rolls, equip
The homepage redirects to `inventory.html`. The visible catalog is populated exclusively from the signed-in player’s Vault and character inventory; the live-drop dataset is an internal lookup. Holofoil/shiny weapons that the player actually owns remain visible by default, with their own shiny status. Older non-shiny owned copies are available only through the opt-in inventory toggle. Shiny status is not a claim that the cosmetic version can drop today.

Register a Public OAuth client at https://www.bungie.net/en/Application with:
- Website: https://jonlucaperedo-dev.github.io/Make-Your-Roll/
- Origin: https://jonlucaperedo-dev.github.io
- Redirect URL: https://jonlucaperedo-dev.github.io/Make-Your-Roll/inventory.html
- Scopes: ReadBasicUserProfile, ReadDestinyInventoryAndVault, MoveEquipDestinyItems

The public app ID and API key are in `public-app-config.mjs`; the user may override them in the sign-in form. Bungie public clients do not require a client secret. Do not add one to this static site. OAuth state is randomly generated and checked once on the return callback; authorization codes are removed from the URL. A short-lived access token is saved in the tab's session storage until expiration. If the user explicitly checks Remember me, it is also retained in browser local storage until expiration with a non-secret application configuration and reconnection preference. Use this only on a trusted browser: other scripts on the same origin can access browser storage. On later visits the app restores valid authorization or redirects through Bungie's OAuth page. Public clients cannot refresh tokens directly, so Bungie can require authorization or sign-in again. Sign out clears saved authorization and reconnect preferences. No confidential client secret or refresh token is used. No player inventory or access token is sent to a Make Your Roll backend.

- `bungie-account.mjs`: public OAuth flow, GetProfile, exact-copy reusable plug validation, TransferItem, InsertSocketPlugFree and EquipItem. Preserves 64-bit IDs as strings.
- `auth-store.mjs`: opt-in remembered browser sessions, expiration checks and sign-out cleanup.
- `weapon-tiles.mjs`: compact weapon icons, official element badges, and +N extra-copy counts; hover or focus for weapon details.
- `god-rolls.mjs`: local mode-specific perk scoring and synergistic recommendations, restricted to real owned copies; not community popularity data.
- `arsenal-view.mjs`: actual-owned weapon search, filters, grouping sort and definition normalization.
- `inventory-ui.mjs`: renders the signed-in account, Vault/characters, per-copy available perk combinations, one-click Guardian action buttons beside the perk matrix. Clicking a Guardian is the explicit transfer/equip instruction; no browser popup is shown. Each button previews the matching physical copy.
- `owned-index.json`: definition lookup for actual owned instances, including legacy copies; independent of the active-drop catalog. Regenerate with `node generate-owned.mjs`; it also updates the manifest-derived `shiny-index.json`.
- `node inventory-test.mjs`: mock OAuth and API tests for allowed combinations, transfers, perks, equip, refusal and verification. No real account writes are performed by tests.

The application will not invent a roll, craft or unlock perks, spend materials, dismantle items, or automatically unequip a weapon from another character. Bungie controls which free socket changes can be made and may restrict actions in-game. A partial failure stops at the failed step and reports what already completed. The site confirms transfer and usable sockets, explicitly calls EquipItem when necessary, and checks GetItem or the destination Guardian’s equipment and sockets. It reports any transfer-only or unverified result accurately. Bungie allows equip only while in orbit, a social space, or offline; game restrictions may prevent it.

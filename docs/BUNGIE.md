# Bungie integration

## Production public OAuth application

Register a **Public** OAuth application in the [Bungie application portal](https://www.bungie.net/en/Application).

| Setting | Value |
| --- | --- |
| Website | https://jonlucaperedo-dev.github.io/Make-Your-Roll/ |
| Origin Header | https://jonlucaperedo-dev.github.io |
| Redirect URL | https://jonlucaperedo-dev.github.io/Make-Your-Roll/inventory.html |
| Permissions | ReadBasicUserProfile, ReadDestinyInventoryAndVault, MoveEquipDestinyItems |

The root redirect also preserves OAuth query parameters for an existing registration that returns to the root. Do not change the production paths without coordinating the registered callback. The Origin Header is an origin, not a path or a URL with a trailing slash.

The public application ID and public API key in `src/account/public-app-config.mjs` are visible to browsers. Users can override them in the developer settings. A confidential client secret, account password, private access token or refresh token must never be added to source control.

## OAuth and privacy

The app generates a cryptographic random state, retains the pending request in session storage, rejects mismatched/expired callback state, exchanges the single-use code through Bungie, and strips the code from the URL. Tokens expire; the app stores short-lived access tokens in session storage. The optional trusted-browser “Remember me” preference stores the same short-lived token and nonsecret app configuration in local storage. Browser scripts sharing the origin can access browser storage, so use the option only on a trusted device. Public clients cannot refresh tokens directly. The app attempts to authorize through Bungie again when necessary; Bungie may require sign-in again. Sign out removes the retained authorization and preference.

Production has no Make Your Roll backend receiving player inventory, account credentials or tokens.

## API actions

| Endpoint | Purpose |
| --- | --- |
| GetMembershipsForCurrentUser | Find linked Destiny memberships. |
| GetProfile | Vault, character inventory, equipped gear, instance and socket state. |
| GetItem | Smaller exact-instance preflight and verification; checks identity, location, active and reusable sockets. |
| GetCharacter | Verification fallback when GetItem lags. |
| TransferItem | Transfer via the Vault to a destination character when needed. |
| InsertSocketPlugFree | Apply explicitly enabled, insertable, free and reversible perk selections. |
| EquipItem | Equip the exact weapon instance on the target character. |

The Guardian button is the user's instruction; no browser confirmation is used. An already-equipped matching roll requires only a preflight read with no writes. Perk-only changes skip transfers and equip writes; successful writes are followed by exact-instance verification. A Vault-to-character transfer with all perks already active can proceed directly to equip. Changed-perk transfers confirm the destination sockets before writing. Writes are sequential; transfer/equip spacing is at least 150 ms, socket inserts at least 550 ms, and Bungie's server throttle hints take precedence. The app does not automatically retry a gear write, spend materials, craft, unlock perks, dismantle items or unequip an unrelated weapon on another Guardian.

If the result is positively verified, the current inventory view updates locally rather than downloading the entire profile again. On partial or unconfirmed outcomes, the app reports the completed steps and refreshes inventory. Exact latency depends on Bungie's services and read-cache propagation.

## Troubleshooting

- **OriginHeaderDoesNotMatchKey:** check the exact registered Origin Header, client ID and public API key. Sign in again after saving application settings.
- **Invalid OAuth client or expired state:** make sure the app is Public, the callback matches the registration, and start a new sign-in.
- **Missing inventory:** check Read Destiny Inventory and Vault permission and the selected linked membership.
- **Cannot change perks/equip:** be offline, in orbit or in a social space. Bungie can refuse unavailable or disabled perks, insufficient space, character/Exotic restrictions or equipped weapons on another Guardian. Do not assume an accepted transfer implies an accepted equip.
- **Not seeing a recent update:** reload the current page (Ctrl+F5 on desktop) and check the GitHub Pages workflow.
- **Item moved or roll changed elsewhere:** Refresh inventory before selecting a new roll.

Official API reference: [OAuth](https://github.com/Bungie-net/api/wiki/OAuth-Documentation), [GetItem](https://bungie-net.github.io/multi/operation_get_Destiny2-GetItem.html), [TransferItem](https://bungie-net.github.io/multi/operation_post_Destiny2-TransferItem.html), [InsertSocketPlugFree](https://bungie-net.github.io/multi/operation_post_Destiny2-InsertSocketPlugFree.html), [EquipItem](https://bungie-net.github.io/multi/operation_post_Destiny2-EquipItem.html).

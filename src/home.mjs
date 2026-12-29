/**
 * Homepage redirect. Keeps the public entry URL and forwards OAuth query parameters and shared-roll fragments unchanged.
 */
// The main site is now an authenticated, owned-inventory-only experience.
// Preserve an OAuth callback or an existing saved-roll link if the app lands on the root.
const target=new URL('inventory.html',location.href);target.search=location.search;target.hash=location.hash;location.replace(target.href);

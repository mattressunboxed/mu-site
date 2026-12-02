# Images

Every file the site uses that Webflow hosts is copied into R2 (bucket `mu-images-eu`) under a tidy name, served at `https://images.mattressunboxed.co.uk/assets/<name>`. Webflow's ID prefixes are dropped (`…/60492f9a7811a0109b3b0557_mattress-unboxed.jpg` becomes `assets/mattress-unboxed.jpg`); when two different files would share a name, the later one gets `-2`, `-3` and so on. 315 files on 2 Dec 2026, all checked as served:

- everything Supabase points at: mattress and size page images, brand and retailer logos, brand images, article and author images, images inside articles, and every image in the Webflow archive;
- Webflow's asset library (`data/images/webflow-library.txt`): static-page images, icons, the share image, favicon and touch icon. Fonts are left out (licensed; the new site uses Geist), and one library entry Webflow holds at 0 bytes.

**The matching table** (original Webflow address, tidy address, size) is `data/images/asset-map.csv` in the repo and `site_assets` in Supabase. Names already given never change on a re-run. Re-run the GitHub Action "Copy Webflow images to R2" after the content freeze; it only adds files.

**How the site uses them.** Supabase keeps the Webflow addresses, because the live site still uses them. The new site swaps each one for its tidy copy as it renders, through `src/generated/asset-map.json` (the same table, written by the Action): `asset()` for one address, `assetsInHtml()` for rich text (`src/lib/assets.ts`). The smoke test fails if a page still loads anything from Webflow. At the switch, the stored addresses are rewritten to the tidy ones; `site_assets` stays as the record of where each file came from.

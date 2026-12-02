# Images

Every file the site uses that Webflow hosts is copied into R2 (bucket `mu-images-eu`), served at `https://images.mattressunboxed.co.uk/webflow/<the Webflow path>`. On 2 Dec 2026: 316 files, all checked as served:

- everything Supabase points at: mattress and size page images, brand and retailer logos, brand images, article and author images, images inside articles, and every image in the Webflow archive;
- Webflow's asset library (`data/images/webflow-library.txt`): static-page images, icons, the share image. Fonts are left out (licensed; the new site uses Geist), and one library entry Webflow holds at 0 bytes;
- Webflow addresses that were in the repo (favicon, touch icon, logo), which now point at their copies.

The list of copies is `data/images/webflow-assets.csv` (the repo's three files aren't in it, since the repo no longer holds their Webflow addresses). Re-run the GitHub Action "Copy Webflow images to R2" after the content freeze; it only adds files it doesn't already have and never overwrites or deletes.

**How the site uses them.** Supabase keeps the Webflow addresses, because the live site still uses them. The new site swaps the host as it renders, with `asset()` for one address and `assetsInHtml()` for rich text (`src/lib/assets.ts`); every template that shows a Supabase image goes through one of them. The smoke test fails if a page still loads anything from Webflow. After the switch the stored addresses can be rewritten in one update, but nothing depends on it.

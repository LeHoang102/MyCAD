# Self-hosting MyCAD

## Web app
`web/` is a static site. Put it on any HTTPS host (Netlify, GitHub Pages, Cloudflare Pages, your own server). All
paths are relative, so it also works in a sub-folder. HTTPS is needed for the offline service worker and for
installing to a phone's home screen. Give MyCAD its own full-height page; if you embed it in an iframe, use
`allow="camera; clipboard-write"` and do not point the iframe back at the page that contains it.

When you change files, change `VERSION` in `web/sw.js` so browsers fetch the new version.

AGPL-3.0 section 13: if you modify MyCAD and let other people use it over a network, offer them your modified source
code. Point *File → Source code* (search `a==='source'` in `web/index.html`) at your repository.

## Accounts, cloud saves and live sessions (optional)
Without settings MyCAD works fully offline in the browser; the account and *Collaborate* menu items are hidden.
To switch them on:

1. Create a project at supabase.com.
2. **Authentication**: enable e-mail sign-up (and Google if you want it). Under *URL Configuration* add your site's
   address to *Site URL* / *Redirect URLs*. For the desktop version's Google login also add
   `http://127.0.0.1:53682/**` … `http://127.0.0.1:53685/**`.
3. **Storage**: create a **private** bucket named `mycad`. Each user may only read and write objects under their own
   folder `<user id>/…`. Example policies (SQL editor):

   ```sql
   create policy "mycad own read"   on storage.objects for select to authenticated
     using (bucket_id = 'mycad' and (storage.foldername(name))[1] = auth.uid()::text);
   create policy "mycad own insert" on storage.objects for insert to authenticated
     with check (bucket_id = 'mycad' and (storage.foldername(name))[1] = auth.uid()::text);
   create policy "mycad own update" on storage.objects for update to authenticated
     using (bucket_id = 'mycad' and (storage.foldername(name))[1] = auth.uid()::text);
   create policy "mycad own delete" on storage.objects for delete to authenticated
     using (bucket_id = 'mycad' and (storage.foldername(name))[1] = auth.uid()::text);
   ```
   MyCAD stores `<user id>/<drawing id>.json` and `<user id>/_index.json` and keeps each user under 10 MB; set a
   bucket file size limit as a server-side backstop.
4. **Realtime** (live sessions): keep Realtime on and allow public channels (Project Settings → Realtime → untick
   "Allow only private channels"). Sessions use broadcast on channels named `mycad-<code>`; nothing is stored.
5. Put the project URL and the **publishable (anon) key** in `web/config.js`. Never the secret / service_role key.

## Feedback messages (optional)
Help → *Send feedback* stores messages (with an optional error log and drawing) in a table `mycad_feedback` of the
same Supabase project: run [feedback.sql](feedback.sql) once in the SQL editor. Users can only add messages; read
them in the Supabase dashboard. Without the table MyCAD opens a prefilled GitHub issue instead.

User profiles (own shortcuts, styles, templates) are saved as `<user id>/_profile.json` in the same storage bucket as
the drawings – no extra setup.

## Library packs (optional)
`web/config.js` may list extra library scripts: `libPacks: ["https://example.com/my-pack.js"]`. A pack calls
`MYCAD_LIBPACK(A => ({ items: [...], meta: { 'Item name': { fam: 'Family', cp: 'top' } } }))`; `A` holds MyCAD's drawing
helpers (`PL`, `LN`, `CI`, `TX`, `DM`, `rect`, `arcPts`, `fmt`, `offsetEnt`, …, see `LIBAPI` in `web/index.html`). Items use
the same format as the built-in library (`name`, `cat`, `params`, `sizes`, `gen`). See `tests/libpack-test.py` for an example.
The official builds load the agency standard details this way; they are not part of this repository.

Check your row-level security before going live: with the publishable key anyone can call your project's API.

## Desktop version
See `desktop/README.md`. Community builds use the empty `web/config.js` (no accounts) unless you fill it in before
`npm run sync`. Change the name, icons and `appId` if you distribute a modified build (see TRADEMARKS.md).

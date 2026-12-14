# Security

Please report security problems **privately** – not in a public issue:
use GitHub's **"Report a vulnerability"** button (Security tab → Advisories) on this repository, or the contact form on
[myformulas.net](https://myformulas.net/index.html#contact) with the subject "MyCAD security".

Useful details: what an attacker could do, steps or a test file to reproduce, the version (web release shown in the
service worker `VERSION`, or *About MyCAD for Windows*), browser / Windows version.

We aim to reply within 7 days and to fix confirmed problems in the next release. Please give us reasonable time to fix
the problem before you publish details.

Scope: the code in this repository (web app, desktop app, DWG worker). Problems in a self-hosted copy's server
settings (for example your own Supabase row rules) belong to whoever runs that copy. Never put a Supabase
`service_role` / secret key in `web/config.js` – only the publishable (anon) key, which is meant to be public and only
works with correct row-level security rules.

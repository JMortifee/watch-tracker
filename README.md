# Watch Tracker

A private app for keeping track of a watch collection: photos, values, receipts, and one of your own watches as a working clock at the top.

- **Real app:** a Cloudflare Worker (`src/`, `public/`, `migrations/`). `npm install`, then `npm start`, then open http://localhost:8787. Without the login settings below it only answers on this computer.
- **Going online:** `npm run deploy` makes the database and photo store the first time, then puts the app on Cloudflare. It has no address and turns everyone away until three things are set in the Cloudflare dashboard: Access on the Worker for all traffic, with a policy listing who may sign in; the variables `ACCESS_TEAM` (like `name.cloudflareaccess.com`) and `ACCESS_AUD` (the Access application's audience tag); and an address. For the address use a proxied DNS record (`AAAA`, `100::`) plus a Worker route, not a Worker custom domain: a custom domain gets its own certificate, and that puts the address in public certificate lists. Keep the address and people's emails out of this repository, because it's public.
- **Updates:** Cloudflare puts whatever is on the `live` branch online by itself, so work on other branches and move `live` forward only when a change is ready. Database changes in `migrations/` are not applied that way: run `npx wrangler d1 migrations apply watches --remote` first.
- **Demo:** `docs/` on GitHub Pages. It has test watches only, can't read shop links, and keeps changes in each visitor's own browser. Rebuild it with `npm run demo`.
- **Claude artifact:** `npm run demo` also makes `artifact/`, the same pages with everything kept inside the page, ready to publish.
- **Design:** black, thin large type and one lit stage, to match the Mortifee Digital, ReloControl and FitroControl sites. Plain photo backgrounds are taken off in the browser (`public/cut.js`).
- **Tests:** `npm test`

Watch photos and brand names belong to their owners and are only here to show the demo.
https://jmortifee.github.io/watch-tracker/ 

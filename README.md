# Watch Tracker

A private app for keeping track of a watch collection: photos, values, receipts, and one of your own watches as a working clock at the top.

- **Real app:** a Cloudflare Worker (`src/`, `public/`, `migrations/`). `npm install`, then `npm start`, then open http://localhost:8787. It only answers on this computer until a login is added.
- **Demo:** `docs/` on GitHub Pages. It has test watches only, can't read shop links, and keeps changes in each visitor's own browser. Rebuild it with `npm run demo`.
- **Claude artifact:** `npm run demo` also makes `artifact/`, the same pages with everything kept inside the page, ready to publish.
- **Design:** black, thin large type and one lit stage, to match the Mortifee Digital, ReloControl and FitroControl sites. Plain photo backgrounds are taken off in the browser (`public/cut.js`).
- **Tests:** `npm test`

Watch photos and brand names belong to their owners and are only here to show the demo.
https://jmortifee.github.io/watch-tracker/ 

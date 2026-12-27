#!/bin/bash
# Starts the app and opens it in the browser. Close this window to stop it.
cd "$(dirname "$0")" || exit 1
export PATH="$PWD/.node/bin:$PATH"
if curl -s -o /dev/null http://localhost:8787; then xdg-open http://localhost:8787; exit; fi
(for _ in $(seq 60); do curl -s -o /dev/null http://localhost:8787 && xdg-open http://localhost:8787 && break; sleep 1; done) &
npm start || read -rp "The app didn't start. Press Enter to close."

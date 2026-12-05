#!/usr/bin/env bash
# Usage: scripts/deploy.sh "message" — commits, pushes main, and republishes web/ to GitHub Pages (gh-pages branch).
set -euo pipefail
cd "$(dirname "$0")/.."
node --test tests/*.test.mjs > /tmp/anchor-predeploy.log 2>&1 || { echo "tests failed"; tail -20 /tmp/anchor-predeploy.log; exit 1; }
git add -A
git -c user.name="Gin-CS" commit -q -m "${1:-Update Anchor}" || true
git push -q origin main
git branch -D gh-pages -q 2>/dev/null || true
git subtree split --prefix web -b gh-pages >/dev/null
git push -q -f origin gh-pages
echo "deployed: https://gin-cs.github.io/anchor-f1/"

#!/usr/bin/env bash
# Usage: demo/record.sh  -- records story, part A, part B and the closing card into demo/build/v4/*.mp4
# Needs the app server on :5173. Each recording starts on a black cover that the script removes at its t0.
set -u
cd "$(dirname "$0")"
OUT="$PWD/build/v4"
APP="http://localhost:5181"
LIVE="http://localhost:5173"
STORY="file://$PWD/story.html"
trap 'devtools stop >/dev/null 2>&1' EXIT

ev() { devtools evaluate_script "$1" --pageId 2 2>&1 | grep -v '^```' | grep -v '^#' | grep -v '^$' | head -3; }
cover='() => { const d = document.createElement("div"); d.id = "blk"; d.style.cssText = "position:fixed;inset:0;background:#000;z-index:2147483647"; document.body.appendChild(d); return 1 }'
reset() { ev "() => { localStorage.clear(); localStorage.setItem('anchor.theme','light'); localStorage.setItem('anchor.lang','en'); location.hash='$1'; location.reload(); return 1 }" >/dev/null; sleep 3.5; }
uncover() { sed 's/t0 = performance.now();/t0 = performance.now(); document.getElementById("blk")?.remove();/' "$1"; }

devtools start >/dev/null 2>&1
devtools new_page "$APP/#today" >/dev/null 2>&1
devtools emulate 2 --viewport 1440x900x1 >/dev/null 2>&1
sleep 2

rec() { # name, script-text
  ev "$cover" >/dev/null
  devtools screencast_start 2 --filePath "$OUT/$1.mp4" >/dev/null 2>&1
  sleep 1
  echo "$1: $(ev "$2" | tail -1)"
  sleep 0.6
  devtools screencast_stop 2 >/dev/null 2>&1
}

reset "#today"
rec part-a "$(uncover build/v4/drive-a.built.js)"
reset "#calendar"
rec part-c "$(uncover build/v4/drive-c.built.js)"
reset "#ask"
rec part-b "$(uncover build/v4/drive-b.built.js)"

# Live parts: the same app served by the server that talks to Qoder (MiniMax-M4).
golive() { ev "() => { localStorage.clear(); localStorage.setItem('anchor.theme','light'); localStorage.setItem('anchor.lang','en'); location.href='$LIVE/$1'; return 1 }" >/dev/null; sleep 4.5; }
golive "#inbox"
rec part-d1 "$(uncover build/v4/drive-d1.built.js)"
golive "#money"
rec part-d2 "$(uncover build/v4/drive-d2.built.js)"
golive "#watch"
rec part-d3 "$(uncover build/v4/drive-d3.built.js)"

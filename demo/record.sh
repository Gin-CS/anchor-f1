#!/usr/bin/env bash
# Usage: demo/record.sh  -- records story, part A, part B and the closing card into demo/build/v3/*.mp4
# Needs the app server on :5173. Each recording starts on a black cover that the script removes at its t0.
set -u
cd "$(dirname "$0")"
OUT="$PWD/build/v3"
APP="http://localhost:5173"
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
rec part-a "$(uncover build/v3/drive-a.built.js)"
reset "#calendar"
rec part-c "$(uncover build/v3/drive-c.built.js)"
reset "#ask"
rec part-b "$(uncover build/v3/drive-b.built.js)"

devtools navigate_page 2 --url "$STORY" >/dev/null 2>&1
sleep 2
rec story '() => { document.getElementById("blk")?.remove(); return window.playStory(); }'
devtools navigate_page 2 --url "$STORY" >/dev/null 2>&1
sleep 2
rec close '() => { document.getElementById("blk")?.remove(); return window.playClose(); }'

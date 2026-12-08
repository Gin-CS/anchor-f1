#!/usr/bin/env bash
# Usage: demo/record-v10.sh [part ...]   parts: r0 r1 r2 (default: all)
# 2560x1600 recordings (layout stays 1440 CSS px wide via html zoom) into demo/build/v10.
# r0 and r2 use static mode (recorded live runs replayed); r1 runs Qoder MiniMax-M4 live on :5173.
set -u
cd "$(dirname "$0")"
OUT="$PWD/build/v10"
APP="http://localhost:5173"
trap 'devtools stop >/dev/null 2>&1' EXIT
PARTS="${*:-r0 r1 r2}"

ev() { devtools evaluate_script "$1" --pageId 2 2>&1 | grep -v '^```' | grep -v '^#' | grep -v '^$' | grep -v 'Page navigated' | head -3; }
cover='() => { const d = document.createElement("div"); d.id = "blk"; d.style.cssText = "position:fixed;inset:0;background:#000;z-index:2147483647"; document.body.appendChild(d); return 1 }'
open_at() { ev "() => { localStorage.clear(); localStorage.setItem('anchor.theme','light'); localStorage.setItem('anchor.lang','en'); localStorage.setItem('anchor.introHidden','1'); location.href='$1'; return 1 }" >/dev/null; sleep 1; ev "() => { location.reload(); return 1 }" >/dev/null; sleep 4; }
uncover() { sed 's/t0 = performance.now();/t0 = performance.now(); document.getElementById("blk")?.remove();/' "$1"; }

devtools start >/dev/null 2>&1
devtools new_page "$APP/?static#today" >/dev/null 2>&1
devtools emulate 2 --viewport 2560x1600x1 >/dev/null 2>&1
sleep 2

rec() { # name, script-text
  ev "$cover" >/dev/null
  devtools screencast_start 2 --filePath "$OUT/$1.mp4" >/dev/null 2>&1
  sleep 1
  echo "$1: $(ev "$2" | tail -1)"
  sleep 0.6
  devtools screencast_stop 2 >/dev/null 2>&1
}
liveok='() => { const t = document.body.innerText; return /MiniMax-M4|Qoder agent: live/.test(t) && !/because Qoder.s summary failed|Ran offline|Live agent unavailable|timed out|Recorded live run/i.test(t) ? "LIVE-OK" : "LIVE-BAD" }'

recr1() {
  for try in 1 2 3; do
    open_at "$APP/#inbox"
    ev "$cover" >/dev/null
    devtools screencast_start 2 --filePath "$OUT/r1.mp4" >/dev/null 2>&1
    sleep 1
    echo "r1 run: $(ev "$(uncover build/v10/drive-r1.built.js)" | tail -1)"
    for w in 1 2 3 4; do r=$(ev "$(cat build/v10/r1-wait.js)" | tail -1); echo "  wait $w: $r"; case "$r" in *pending*) ;; *) break;; esac; done
    v=$(ev "$liveok" | tail -1)
    echo "r1 post: $(ev "$(cat build/v10/r1-post.js)" | tail -1)"
    sleep 0.6
    devtools screencast_stop 2 >/dev/null 2>&1
    echo "  r1 try $try: $v"
    case "$v" in *LIVE-OK*) return 0;; esac
  done
}

for p in $PARTS; do
  case $p in
    r0) open_at "$APP/?static#today"; rec r0 "$(uncover build/v10/drive-r0.built.js)";;
    r1) recr1;;
    r2) open_at "$APP/?static#travel"; rec r2 "$(uncover build/v10/drive-r2.built.js)";;
  esac
done

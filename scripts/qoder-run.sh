#!/usr/bin/env bash
# Usage: scripts/qoder-run.sh <step-name> <prompt-file>
# Runs one Qoder CLI build step, saves the transcript to docs/qoder-logs/ and appends docs/qoder-log.json.
set -u
cd "$(dirname "$0")/.."
name="$1"; prompt_file="$2"
stamp="$(date +%H%M%S)"
out="docs/qoder-logs/${stamp}-${name}.json"
prompt="$(cat "$prompt_file")"
start="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
npx qodercli -p "$prompt" -n "anchor-${name}" --permission-mode accept_edits -o json > "$out" 2> "docs/qoder-logs/${stamp}-${name}.stderr"
code=$?
end="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
node -e '
const fs=require("fs");const [f,name,pf,out,start,end,code]=process.argv.slice(1);
let log=[];try{log=JSON.parse(fs.readFileSync(f,"utf8"))}catch{}
let summary="";try{const j=JSON.parse(fs.readFileSync(out,"utf8"));summary=String(j.result??j.text??"").slice(0,600)}catch{summary=fs.readFileSync(out,"utf8").slice(-600)}
log.push({step:name,tool:"Qoder CLI (qodercli -p)",prompt:fs.readFileSync(pf,"utf8"),started:start,finished:end,exit:Number(code),summary,transcript:out});
fs.writeFileSync(f,JSON.stringify(log,null,2));
' docs/qoder-log.json "$name" "$prompt_file" "$out" "$start" "$end" "$code"
echo "exit=$code transcript=$out"

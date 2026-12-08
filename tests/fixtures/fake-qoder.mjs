#!/usr/bin/env node
// Stand-in for the Qoder CLI in server tests. It answers the health probe with OK, logs every model call (and keeps the last prompt), and prints
// whatever reply the test wrote to $FAKE_QODER_DIR/reply (or exits with the code in $FAKE_QODER_DIR/exit).
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = process.env.FAKE_QODER_DIR;
const args = process.argv.slice(2);
const prompt = args[args.indexOf("-p") + 1] || "";
if (prompt === "Reply with OK") {
  process.stdout.write("OK\n");
  process.exit(0);
}
appendFileSync(path.join(dir, "calls"), "call\n");
writeFileSync(path.join(dir, "prompt"), prompt);
const sleepFile = path.join(dir, "sleep");
if (existsSync(sleepFile)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(readFileSync(sleepFile, "utf8")));
const exitFile = path.join(dir, "exit");
if (existsSync(exitFile)) process.exit(Number(readFileSync(exitFile, "utf8")) || 1);
process.stdout.write(readFileSync(path.join(dir, "reply"), "utf8"));

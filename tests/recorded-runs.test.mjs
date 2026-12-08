import test from "node:test";
import assert from "node:assert/strict";

import { RECORDED_RUNS } from "../web/data/recorded-runs.js";
import { SAMPLES, DEMO_TODAY } from "../web/data/persona.js";
import { findRecorded, recordKey, canonicalBody, stableStringify, recordedLabel, recordedSummary } from "../web/engine/replay.js";
import { translate } from "../web/i18n/index.js";

// agent.js decides at import time whether there is a server; pretend to be the public GitHub Pages copy. Static imports
// are hoisted, so everything that loads agent.js (demo-requests.mjs too) is imported after this line.
globalThis.location = { hostname: "demo.github.io", search: "" };
const agent = await import("../web/engine/agent.js");
const { demoRequests } = await import("../scripts/demo-requests.mjs");

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

test("replay: every recorded entry is a real live run with a model, a positive time and an ISO date", () => {
  const entries = Object.entries(RECORDED_RUNS);
  assert.ok(entries.length >= SAMPLES.length, "has recordings");
  for (const [id, entry] of entries) {
    assert.equal(entry.response?.engine, "qoder", `${entry.label}: engine`);
    assert.ok(typeof entry.model === "string" && entry.model.length > 0, `${entry.label}: model`);
    assert.ok(Number.isFinite(entry.ms) && entry.ms > 0, `${entry.label}: ms`);
    assert.match(entry.recordedAt, ISO, `${entry.label}: recordedAt`);
    assert.ok(!Number.isNaN(Date.parse(entry.recordedAt)), `${entry.label}: recordedAt parses`);
    assert.equal(id, recordKey(entry.path, entry.body).id, `${entry.label}: key matches its own path and body`);
  }
});

test("replay: the test runs as the static site", () => {
  assert.equal(agent.NO_SERVER, true);
});

test("replay: every built-in sample hits its recording and an edited text misses", async () => {
  for (const sample of SAMPLES) {
    const body = agent.agentRequestBody(sample.text.trim(), DEMO_TODAY);
    assert.ok(await findRecorded("api/agent", body), `${sample.id} has a recording`);
    const edited = agent.agentRequestBody(`${sample.text.trim()} Thanks!`, DEMO_TODAY);
    assert.equal(await findRecorded("api/agent", edited), null, `${sample.id} edited misses`);
    const oneChar = agent.agentRequestBody(sample.text.trim().replace(/\d/, (d) => String((Number(d) + 1) % 10)), DEMO_TODAY);
    assert.equal(await findRecorded("api/agent", oneChar), null, `${sample.id} with one digit changed misses`);
    assert.equal(await findRecorded("api/agent", agent.agentRequestBody(sample.text.trim(), "2026-12-09")), null, `${sample.id} on another day misses`);
    assert.equal(await findRecorded("api/ask", body), null, `${sample.id} on another endpoint misses`);
  }
});

test("replay: every built-in demo request (Ask chips, Money, Watcher, Travel) has a recording", async () => {
  const missing = [];
  for (const req of demoRequests()) if (!(await findRecorded(req.path, req.body))) missing.push(`${req.feature} · ${req.label}`);
  assert.deepEqual(missing, []);
});

test("replay: the key ignores key order and the fresh flag but nothing else", () => {
  const a = recordKey("api/money", { today: "2026-12-08", items: [{ id: "x", amount: 5 }] });
  const b = recordKey("api/money", { items: [{ amount: 5, id: "x" }], today: "2026-12-08", fresh: true });
  assert.equal(a.full, b.full);
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, recordKey("api/money", { today: "2026-12-08", items: [{ id: "x", amount: 6 }] }).id);
  assert.deepEqual(canonicalBody({ a: undefined, b: 1, fresh: true }), { b: 1 });
  assert.equal(stableStringify({ b: [2, { d: 1, c: 0 }], a: "x" }), '{"a":"x","b":[2,{"c":0,"d":1}]}');
});

test("replay: a map entry under the right hash but for another body is never replayed", async () => {
  const body = { text: "Pay $412 by Dec 15", today: DEMO_TODAY };
  const { id } = recordKey("api/agent", body);
  const runs = {
    [id]: { path: "api/agent", body: { text: "Pay $999 by Dec 15", today: DEMO_TODAY }, response: { engine: "qoder", items: [] }, ms: 1000, model: "MiniMax-M4", recordedAt: "2026-12-08T20:00:00.000Z" },
  };
  assert.equal(await findRecorded("api/agent", body, runs), null);
  runs[id].body = body;
  assert.ok(await findRecorded("api/agent", body, runs));
  runs[id].response = { engine: "offline", items: [] };
  assert.equal(await findRecorded("api/agent", body, runs), null, "an offline reply is never shown as a live run");
});

test("replay: runAgent on the static site replays a sample with its trace and runs edited text offline", async () => {
  const sample = SAMPLES.find((s) => s.id === "loan");
  const steps = [];
  const started = Date.now();
  const res = await agent.runAgent(sample.text.trim(), { today: DEMO_TODAY, onStep: (s) => steps.push(s) });
  const elapsed = Date.now() - started;
  const hit = await findRecorded("api/agent", agent.agentRequestBody(sample.text.trim(), DEMO_TODAY));
  assert.equal(res.engine, "qoder");
  assert.deepEqual(res.items, hit.response.items);
  assert.deepEqual(res.recorded, { at: hit.recordedAt, ms: hit.ms });
  assert.equal(res.model, hit.model);
  assert.equal(steps.filter((s) => s.status === "done").length, 5, "all five steps finish");
  assert.ok(elapsed >= 1500 && elapsed < 4000, `animation takes about 2-3 s (${elapsed} ms)`);

  const edited = await agent.runAgent(`${sample.text.trim()}\nPS: new due date December 20, 2026.`, { today: DEMO_TODAY });
  assert.equal(edited.engine, "offline");
  assert.equal(edited.recorded, undefined);
});

test("replay: Ask, Money and AI tasks replay their demo requests through the same checks as a live reply", async () => {
  const reqs = demoRequests();
  const ask = reqs.find((r) => r.path === "api/ask");
  const res = await agent.askAnchor(ask.body.question, { today: ask.body.today, profile: ask.body.profile, items: ask.body.items });
  assert.equal(res.engine, "qoder");
  assert.ok(res.answer && res.recorded && res.recorded.ms > 0);
  const typed = await agent.askAnchor(`${ask.body.question} Please answer briefly.`, { today: ask.body.today, profile: ask.body.profile, items: ask.body.items });
  assert.equal(typed.engine, "offline");
  assert.equal(typed.recorded, undefined);

  const money = reqs.find((r) => r.path === "api/money");
  const m = await agent.reviewMoney(money.body.items, money.body.today, { fresh: true });
  assert.equal(m.engine, "qoder");
  assert.ok(m.actions.length && m.recorded);
  const other = await agent.reviewMoney(money.body.items.slice(1), money.body.today);
  assert.equal(other.engine, "offline");

  for (const r of reqs.filter((x) => x.path.startsWith("api/ai/"))) {
    const task = r.path.slice("api/ai/".length);
    const out = await agent.runAiTask(task, r.body);
    assert.equal(out.engine, "qoder", `${r.label} replays`);
    assert.ok(out.recorded, `${r.label} is labeled recorded`);
  }
  const dso = reqs.find((r) => r.path === "api/ai/dso-email");
  const edited = await agent.runAiTask("dso-email", { ...dso.body, body: `${dso.body.body}\nP.S. I can come in on Monday.` });
  assert.equal(edited.engine, "offline");
});

test("replay: the label shows the real recorded time and Pacific date, in English and Chinese", async () => {
  // 03:12 UTC on Dec 9 is the evening of Dec 8 in California, where the run happened.
  const label = recordedLabel({ at: "2026-12-09T03:12:00.000Z", ms: 31_400 }, "MiniMax-M4");
  assert.equal(label, "Recorded live run · Qoder MiniMax-M4 · 31 s · Dec 8");
  assert.equal(recordedLabel({ at: "2026-12-08T20:00:00.000Z", ms: 200 }), "Recorded live run · Qoder MiniMax-M4 · 1 s · Dec 8");
  assert.equal(translate(label), "录制的在线运行 · Qoder MiniMax-M4 · 31 秒 · 12月8日");
  assert.equal(translate("Samples replay recorded live runs · Typed text runs in your browser"), "示例回放录制的在线运行 · 你输入的内容在浏览器中运行");
  // Next to "Results · N" the label also gives the clock time, in Pacific time.
  const timed = recordedLabel({ at: "2026-12-08T11:14:00.000Z", ms: 63_452 }, "MiniMax-M4", { time: true });
  assert.equal(timed, "Recorded live run · Qoder MiniMax-M4 · 63 s · Dec 8, 3:14 AM");
  assert.equal(translate(timed), "录制的在线运行 · Qoder MiniMax-M4 · 63 秒 · 12月8日 上午3:14");
  const summary = await recordedSummary();
  assert.equal(summary.count, Object.keys(RECORDED_RUNS).length);
  assert.ok(summary.avgMs > 0);
});

test("build log: every entry carries a full date and time, so the page shows one format", async () => {
  const { readFileSync } = await import("node:fs");
  const log = JSON.parse(readFileSync(new URL("../web/qoder-log.json", import.meta.url), "utf8"));
  for (const entry of log) assert.match(entry.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/, entry.step);
});

test("recorded runs: the rule engine's record counts every deadline once", async () => {
  const run = (items, trace = []) => ({ path: "api/agent", ms: 1000, recordedAt: "2026-12-08T10:00:00Z", response: { engine: "qoder", items, trace } });
  const s = await recordedSummary({
    a: run(
      [
        { title: "A", date: "2027-02-13", dateChecked: true, why: "" },
        { title: "B", date: "2027-07-13", why: "x Rule engine set the date to 2027-07-13 (model said 2027-07-20)." },
        { title: "C", date: "2026-12-18", why: "" },
      ],
      ["Extract: …", "Classify: …", "Ground: …", "Reason: … Rule engine rejected 2 items whose date is neither in the email nor computed by the rule engine."],
    ),
  });
  assert.deepEqual(s.dates, { runs: 1, total: 5, confirmed: 1, corrected: 1, stated: 1, dropped: 2 });
  const real = (await recordedSummary(RECORDED_RUNS)).dates;
  assert.equal(real.confirmed + real.corrected + real.stated + real.dropped, real.total);
  assert.ok(real.runs >= 5 && real.total >= 15, JSON.stringify(real));
});

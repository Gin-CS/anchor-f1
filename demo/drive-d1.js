// Part D1 (live): Agent Inbox on the internship offer. Step 1 of 3: paste and click Run; helpers stay on window for
// the later steps, because one live run can outlast a single browser evaluation.
async () => {
  /*COMMON*/
  t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;
  await at(0.8);
  byText("button", /Internship offer email/)?.click();
  await at(2.2);
  pulse($("textarea"), 1800);
  await at(3.6);
  $('[data-act="run"]')?.click();
  window.__d1 = { t0, c: now(), center, pulse, $$, sleep };
  return JSON.stringify({ c: window.__d1.c });
};

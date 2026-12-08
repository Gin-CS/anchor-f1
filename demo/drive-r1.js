// v10 R1 (live): Agent Inbox on the internship offer. Step 1: paste and run. Helpers stay on window for step 2.
async () => {
  /*COMMON*/
  t0 = performance.now();
  const now = () => +((performance.now() - t0) / 1000).toFixed(2);
  await at(0.8);
  byText("button", /Internship offer email/)?.click();
  await at(2.0);
  pulse($("textarea"), 1600);
  await at(3.4);
  $('[data-act="run"]')?.click();
  window.__r1 = { t0, run: now(), center, pulse, $, $$, byText, sleep, go };
  return JSON.stringify({ run: window.__r1.run });
};

// Part D3 (live): Watcher explains the proposed OPT fee.
async () => {
  /*COMMON*/
  t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;
  const card = () => $$(".watch-item").find((e) => /Practical Training Fees/.test(e.innerText));
  await at(0.6);
  card()?.scrollIntoView({ behavior: "smooth", block: "center" });
  await at(1.6);
  pulse(card(), 1600);
  await at(2.6);
  card()?.querySelector('[data-act="watch-explain"]')?.click();
  const c = now();
  for (let i = 0; i < 200 && !card()?.querySelector(".ai-answer"); i++) await sleep(500);
  const d = now();
  await sleep(300);
  const ans = card()?.querySelector(".ai-answer");
  center(ans);
  await sleep(600);
  pulse(ans, 6000);
  await sleep(9000);
  return JSON.stringify({ c, d, ans: !!ans });
};

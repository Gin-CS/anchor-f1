// Part D2 (live): Money plan with Qoder.
async () => {
  /*COMMON*/
  t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;
  await at(1.0);
  const btn = $('[data-act="money-review"]');
  pulse(btn, 1200);
  await at(2.0);
  btn?.click();
  const c = now();
  for (let i = 0; i < 200 && !$(".money-plan .ai-answer"); i++) await sleep(500);
  const d = now();
  await sleep(300);
  const plan = $(".money-plan");
  plan?.scrollIntoView({ behavior: "smooth", block: "start" });
  await sleep(800);
  const loan = $$(".money-actions li").find((li) => /autopay/i.test(li.innerText)) || $(".money-actions li");
  pulse(loan, 6000);
  await sleep(9000);
  return JSON.stringify({ c, d, loan: !!loan });
};

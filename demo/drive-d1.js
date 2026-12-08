// Part D1 (live): Agent Inbox on the internship offer. Returns when the click happened and when results landed.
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
  const c = now();
  for (let i = 0; i < 200 && !(document.querySelectorAll("article.item").length && !$(".skel-wrap")); i++) await sleep(500);
  const d = now();
  await sleep(300);
  const opt = $$("article.item").find((a) => /OPT, not CPT/.test(a.innerText));
  center(opt);
  await sleep(700);
  pulse(opt, 6000);
  await sleep(11000);
  return JSON.stringify({ c, d, opt: !!opt });
};

async () => {
  const { t0, pulse, $, $$, sleep, go } = window.__r1;
  const now = () => +((performance.now() - t0) / 1000).toFixed(2);
  const m = { post: now() };
  // All three beats sit on the OPT verdict card: scroll to it once, then the camera pans between the beats without
  // zooming out (each pulse starts before the last one's hold ends) and without scrolling while zoomed.
  const opt = $$("article.item").find((a) => /OPT, not CPT/.test(a.innerText)) || $$("article.item")[0];
  opt?.scrollIntoView({ behavior: "smooth", block: "center" });
  await sleep(1400);
  const checkedEl = opt?.querySelector(".engine-act") || opt?.querySelector(".src-checked") || $(".src-checked");
  m.checked = now();
  pulse(checkedEl?.parentElement || checkedEl, 2400);
  await sleep(2600);
  const quoteEl = opt?.querySelector(".prov") || $(".prov");
  m.quote = now();
  pulse(quoteEl, 2900);
  await sleep(3100);
  m.opt = now();
  pulse(opt?.children[1] || opt, 4800);
  await sleep(5400);
  window.scrollTo({ top: 0, behavior: "smooth" });
  await sleep(900);
  m.addall = now();
  $('[data-act="addall"]')?.click();
  await sleep(1300);
  await go("#today");
  await sleep(600);
  m.today = now();
  pulse(document.querySelector(".ring")?.closest(".card"), 3200);
  await sleep(4000);
  m.end = now();
  m.optFound = !!opt && /OPT, not CPT/.test(opt.innerText);
  m.hasChecked = !!opt?.querySelector(".src-checked");
  m.hasQuote = !!opt?.querySelector(".prov");
  return JSON.stringify(m);
}

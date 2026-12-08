async () => {
  const { t0, pulse, $, $$, sleep, go } = window.__r1;
  const now = () => +((performance.now() - t0) / 1000).toFixed(2);
  const m = { post: now() };
  // Scroll first and let it settle, then zoom: the camera measures the element, so it must not be moving.
  const settle = async (el, block) => { el?.scrollIntoView({ behavior: "smooth", block }); await sleep(1300); };
  // The rule-engine beat: the first card that carries a "Date checked" mark, zoomed to that row.
  const checkedEl = $(".src-checked");
  const checkedCard = checkedEl?.closest("article.item");
  await settle(checkedCard, "center");
  m.checked = now();
  pulse(checkedEl?.parentElement || checkedEl, 2300);
  await sleep(2600);
  // The quote beat: the first card whose quote states its date.
  const quoteEl = $$(".prov").find((q) => /From the email/.test(q.innerText)) || $(".prov");
  await settle(quoteEl?.closest("article.item"), "center");
  m.quote = now();
  pulse(quoteEl, 2400);
  await sleep(2900);
  m.hasChecked = !!checkedEl;
  const opt = $$("article.item").find((a) => /OPT, not CPT/.test(a.innerText));
  await settle(opt, "center");
  m.opt = now();
  pulse(opt?.children[1] || opt, 4800);  // the title, explanation and steps column: narrow enough for the camera to zoom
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
  m.optFound = !!opt;
  return JSON.stringify(m);
}

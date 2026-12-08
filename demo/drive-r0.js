// v10 R0: Today, under the intro line (i1). Returns time marks for the editor.
async () => {
  /*COMMON*/
  t0 = performance.now();
  const now = () => +((performance.now() - t0) / 1000).toFixed(2);
  const m = {};
  await at(5.0);
  m.deadlines = now();
  pulse(byText(".card.stat", /Deadlines/), 2600);
  await at(8.2);
  const item = $$("main .src-verified")[0]?.closest("article, li, .item, .card");
  center(item);
  await at(9.0);
  m.verified = now();
  pulse($$("main .src-verified")[0], 2200);
  await at(11.4);
  window.scrollTo({ top: 0, behavior: "smooth" });
  await at(12.0);
  m.moves = now();
  pulse(byText("h2", /Next 3 moves/)?.closest(".card"), 3200);
  await at(16.0);
  return JSON.stringify(m);
};

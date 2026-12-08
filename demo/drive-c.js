// Part C: Calendar, Add to Google Calendar, plain-English terms. Times match narration n05b.
async () => {
  /*COMMON*/
  t0 = performance.now();
  await at(0.8);
  pulse($(".cal-card"), 2400);
  await at(3.2);
  $("#cal-d-2026-12-12")?.click();
  await sleep(250);
  pulse($(".cal-panel"), 2600);
  await at(5.6);
  const g = byText(".cal-panel a, .cal-panel button", /Add to Google Calendar/);
  pulse(g, 2600);
  await at(8.0);
  const term = $$(".cal-panel abbr.term").find((e) => e.textContent === "DSO") || $(".cal-panel abbr.term");
  term?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
  await at(11.6);
  term?.dispatchEvent(new PointerEvent("pointerout", { bubbles: true }));
  return { panel: !!$(".cal-panel"), google: !!g, term: term?.textContent || null };
};

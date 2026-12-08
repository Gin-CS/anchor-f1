async () => {
  const done = () => document.querySelectorAll("article.item").length && !document.querySelector(".skel-wrap");
  for (let i = 0; i < 100 && !done(); i++) await new Promise((r) => setTimeout(r, 500));
  return done() ? JSON.stringify({ done: +((performance.now() - window.__r1.t0) / 1000).toFixed(2) }) : "pending";
}

async function main() {
  const base = "http://127.0.0.1:8756";
  const strategyRes = await fetch(base + "/api/strategy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brief: {
        name: "Лампа",
        niche: "салон красоты",
        city: "Казань",
        offer: "стрижка и уход",
        audience: "женщины рядом с домом",
        tone: "friendly",
        cta: "записаться"
      }
    })
  });
  const strategy = await strategyRes.json();
  if (!strategyRes.ok) {
    console.log("STRATEGY_FAIL", strategyRes.status, strategy.message || strategy);
    process.exit(1);
  }
  console.log("STRATEGY_OK", {
    demo: !!strategy.strategy.demo,
    provider: strategy.strategy.provider || null,
    hasBusiness: !!strategy.strategy.business,
    businessPreview: String(strategy.strategy.business || "").slice(0, 120)
  });

  const planRes = await fetch(base + "/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brief: {
        name: "Лампа",
        niche: "салон красоты",
        offer: "стрижка и уход",
        audience: "женщины рядом с домом",
        cta: "записаться"
      },
      strategy: strategy.strategy,
      free: true
    })
  });
  const plan = await planRes.json();
  if (!planRes.ok) {
    console.log("PLAN_FAIL", planRes.status, plan.message || plan);
    process.exit(1);
  }
  console.log("PLAN_OK", {
    count: (plan.plan || []).length,
    topics: (plan.plan || []).map((item) => item.topic).slice(0, 3)
  });
}

main().catch((error) => {
  console.log("LIVE_FAIL", error.message);
  process.exit(1);
});

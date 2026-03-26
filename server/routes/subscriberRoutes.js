const { nanoid } = require("nanoid");

function registerSubscriberRoutes(app, ctx) {
  const {
    auth,
    stripe,
    APP_BASE_URL,
    MIN_CHARITY_PERCENT,
    getStore,
    saveStore,
    monthKey,
    planPrice,
    nextRenewalDate,
    publicUser,
    getUserLatestScores,
    collectIndependentDonation,
    collectContribution,
    enforceLatestFiveScores,
    sendEmail
  } = ctx;

  function requireActiveSubscriber(user, res) {
    if (!user || user.role !== "subscriber") {
      res.status(403).json({ error: "Subscribers only" });
      return false;
    }

    if (user.subscription?.status !== "active") {
      res.status(403).json({ error: "Only active subscribers can access this feature" });
      return false;
    }

    return true;
  }

  app.post("/api/subscription/checkout-session", auth, async (req, res) => {
    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!user || !user.subscription) {
      return res.status(404).json({ error: "Subscription profile not found" });
    }

    const requestedPlan = req.body.plan || user.subscription.plan;
    const plan = requestedPlan === "yearly" ? "yearly" : "monthly";
    user.subscription.plan = plan;

    if (!stripe) {
      collectContribution(store, user);
      await saveStore(store);
      return res.json({
        mode: "mock",
        message: "Stripe not configured. Subscription activated in local mode."
      });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      success_url: `${APP_BASE_URL}/?checkout=success`,
      cancel_url: `${APP_BASE_URL}/?checkout=cancelled`,
      metadata: {
        userId: user.id,
        plan
      },
      customer_email: user.email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: process.env.STRIPE_CURRENCY || "usd",
            recurring: { interval: plan === "yearly" ? "year" : "month" },
            product_data: {
              name: `Golf Charity ${plan === "yearly" ? "Yearly" : "Monthly"} Subscription`
            },
            unit_amount: Math.round(planPrice(plan) * 100)
          }
        }
      ]
    });

    await saveStore(store);
    return res.json({
      mode: "stripe",
      checkoutUrl: session.url,
      sessionId: session.id
    });
  });

  app.get("/api/scores", auth, (req, res) => {
    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!requireActiveSubscriber(user, res)) {
      return;
    }
    const list = getUserLatestScores(store, req.auth.userId);
    return res.json(list);
  });

  app.post("/api/scores", auth, async (req, res) => {
    const { score, date } = req.body;
    const numeric = Number(score);

    if (Number.isNaN(numeric) || numeric < 1 || numeric > 45 || !date) {
      return res.status(400).json({ error: "Valid score (1-45) and date are required" });
    }

    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!requireActiveSubscriber(user, res)) {
      return;
    }

    store.scores.push({
      id: nanoid(),
      userId: req.auth.userId,
      score: numeric,
      date,
      createdAt: new Date().toISOString()
    });

    enforceLatestFiveScores(store, req.auth.userId);

    await saveStore(store);
    return res.status(201).json(getUserLatestScores(store, req.auth.userId));
  });

  app.put("/api/scores/:scoreId", auth, async (req, res) => {
    const { score, date } = req.body;
    const numeric = Number(score);
    if (Number.isNaN(numeric) || numeric < 1 || numeric > 45 || !date) {
      return res.status(400).json({ error: "Valid score (1-45) and date are required" });
    }

    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!requireActiveSubscriber(user, res)) {
      return;
    }

    const target = store.scores.find((entry) => entry.id === req.params.scoreId && entry.userId === req.auth.userId);
    if (!target) {
      return res.status(404).json({ error: "Score not found" });
    }

    target.score = numeric;
    target.date = date;
    await saveStore(store);
    return res.json(getUserLatestScores(store, req.auth.userId));
  });

  app.post("/api/subscription/renew", auth, async (req, res) => {
    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!user || !user.subscription) {
      return res.status(400).json({ error: "No subscription found" });
    }

    collectContribution(store, user);
    await saveStore(store);

    await sendEmail({
      to: user.email,
      subject: "Subscription Renewed",
      text: `Your ${user.subscription.plan} subscription has been renewed.`
    });

    return res.json({ subscription: user.subscription });
  });

  app.post("/api/subscription/plan", auth, async (req, res) => {
    const { plan } = req.body;
    if (!["monthly", "yearly"].includes(plan)) {
      return res.status(400).json({ error: "Plan must be monthly or yearly" });
    }

    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!user || !user.subscription) {
      return res.status(400).json({ error: "No subscription found" });
    }

    user.subscription.plan = plan;
    user.subscription.renewalDate = nextRenewalDate(plan);
    await saveStore(store);
    return res.json({ subscription: user.subscription });
  });

  app.post("/api/subscription/charity", auth, async (req, res) => {
    const { charityId, charityPercent } = req.body;
    const pct = Number(charityPercent);

    const store = getStore();
    const charity = store.charities.find((entry) => entry.id === charityId);
    if (!charity) {
      return res.status(400).json({ error: "Invalid charity" });
    }

    if (Number.isNaN(pct) || pct < MIN_CHARITY_PERCENT) {
      return res.status(400).json({ error: `Charity percent must be >= ${MIN_CHARITY_PERCENT}` });
    }

    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!user || !user.subscription) {
      return res.status(400).json({ error: "No subscription found" });
    }

    user.subscription.charityId = charityId;
    user.subscription.charityPercent = pct;
    await saveStore(store);
    return res.json({ subscription: user.subscription });
  });

  app.get("/api/dashboard", auth, (req, res) => {
    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const myScores = getUserLatestScores(store, user.id);
    const myDrawPayouts = store.draws.flatMap((draw) => {
      return draw.payouts
        .filter((payout) => payout.userId === user.id)
        .map((payout) => ({ ...payout, drawMonth: draw.month, drawId: draw.id }));
    });
    const drawsEntered = store.draws.filter((draw) => {
      const entrants = draw.entrantUserIds || [];
      if (entrants.length) {
        return entrants.includes(user.id);
      }
      return draw.payouts.some((payout) => payout.userId === user.id);
    }).length;

    const totalWon = myDrawPayouts.reduce((acc, row) => acc + row.amount, 0);
    const pendingCount = myDrawPayouts.filter((row) => row.status !== "paid").length;

    const charityTotals = store.contributions
      .filter((row) => row.charityId === user.subscription?.charityId)
      .reduce((acc, row) => acc + row.charityAmount, 0);

    return res.json({
      profile: publicUser(user),
      scores: myScores,
      participation: {
        drawsEntered,
        upcomingDrawMonth: monthKey()
      },
      winnings: {
        totalWon: Number(totalWon.toFixed(2)),
        pendingCount,
        payouts: myDrawPayouts
      },
      selectedCharityTotalRaised: Number(charityTotals.toFixed(2))
    });
  });

  app.post("/api/subscription/cancel", auth, async (req, res) => {
    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!user || !user.subscription) {
      return res.status(400).json({ error: "No subscription found" });
    }

    user.subscription.status = "cancelled";
    await saveStore(store);
    return res.json({ subscription: user.subscription });
  });

  app.post("/api/donations", auth, async (req, res) => {
    const { charityId, amount } = req.body;
    const store = getStore();
    const charity = store.charities.find((entry) => entry.id === charityId);
    if (!charity) {
      return res.status(400).json({ error: "Invalid charity" });
    }

    try {
      collectIndependentDonation(store, {
        userId: req.auth.userId,
        charityId,
        amount,
        email: ""
      });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }

    await saveStore(store);
    return res.status(201).json({ message: "Donation recorded" });
  });

  app.post("/api/winners/:drawId/proof", auth, async (req, res) => {
    const { screenshotUrl } = req.body;
    if (!screenshotUrl) {
      return res.status(400).json({ error: "screenshotUrl is required" });
    }

    const store = getStore();
    const draw = store.draws.find((entry) => entry.id === req.params.drawId);
    if (!draw) {
      return res.status(404).json({ error: "Draw not found" });
    }

    const winner = draw.payouts.find((entry) => entry.userId === req.auth.userId);
    if (!winner) {
      return res.status(403).json({ error: "Only winners can upload proof" });
    }

    const alreadySubmitted = store.proofs.find(
      (entry) => entry.drawId === draw.id && entry.userId === req.auth.userId
    );
    if (alreadySubmitted) {
      return res.status(409).json({ error: "Proof already submitted for this draw" });
    }

    const proof = {
      id: nanoid(),
      drawId: draw.id,
      userId: req.auth.userId,
      tier: winner.tier,
      screenshotUrl,
      status: "pending",
      notes: "",
      submittedAt: new Date().toISOString()
    };

    store.proofs.push(proof);
    await saveStore(store);
    return res.status(201).json(proof);
  });
}

module.exports = {
  registerSubscriberRoutes
};

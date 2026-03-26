const { nanoid } = require("nanoid");

function registerAdminRoutes(app, ctx) {
  const { auth, adminOnly, getStore, saveStore, monthKey, evaluateDraw, publicUser, sendEmail } = ctx;

  app.post("/api/admin/draws/simulate", auth, adminOnly, (req, res) => {
    const { month = monthKey(), mode = "random" } = req.body;
    const store = getStore();
    const simulation = evaluateDraw(store, month, mode === "algorithm" ? "algorithm" : "random");
    simulation.status = "simulation";
    return res.json(simulation);
  });

  app.post("/api/admin/draws/publish", auth, adminOnly, async (req, res) => {
    const { month = monthKey(), mode = "random" } = req.body;

    const store = getStore();
    const draw = evaluateDraw(store, month, mode === "algorithm" ? "algorithm" : "random");
    store.rollover5 = draw.payoutSummary.nextRollover;
    store.draws.push(draw);
    await saveStore(store);

    const winnerIds = draw.payouts.map((payout) => payout.userId);
    const uniqueWinners = [...new Set(winnerIds)]
      .map((id) => store.users.find((row) => row.id === id))
      .filter(Boolean);

    await Promise.all(
      uniqueWinners.map((winner) =>
        sendEmail({
          to: winner.email,
          subject: `You won in draw ${draw.month}`,
          text: "You have a winning tier in this month draw. Please upload proof from your dashboard."
        })
      )
    );

    return res.status(201).json(draw);
  });

  app.get("/api/admin/draws", auth, adminOnly, (_req, res) => {
    const store = getStore();
    const draws = [...store.draws].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return res.json(draws);
  });

  app.get("/api/admin/payouts", auth, adminOnly, (_req, res) => {
    const store = getStore();
    const payouts = store.draws.flatMap((draw) => {
      return draw.payouts.map((payout) => ({ ...payout, drawId: draw.id, drawMonth: draw.month }));
    });
    return res.json(payouts);
  });

  app.get("/api/admin/reports", auth, adminOnly, (_req, res) => {
    const store = getStore();
    const totalPrizePool = store.contributions.reduce((acc, row) => acc + row.prizePoolAmount, 0);
    const totalIndependentDonations = (store.donations || []).reduce((acc, row) => acc + row.amount, 0);
    const charityTotals = {};
    store.contributions.forEach((row) => {
      charityTotals[row.charityId] = (charityTotals[row.charityId] || 0) + row.charityAmount;
    });
    (store.donations || []).forEach((row) => {
      charityTotals[row.charityId] = (charityTotals[row.charityId] || 0) + row.amount;
    });

    return res.json({
      totalUsers: store.users.length,
      activeSubscribers: store.users.filter((user) => user.subscription?.status === "active").length,
      totalDraws: store.draws.length,
      totalPrizePool: Number(totalPrizePool.toFixed(2)),
      totalIndependentDonations: Number(totalIndependentDonations.toFixed(2)),
      charityTotals,
      currentJackpotRollover: store.rollover5
    });
  });

  app.get("/api/admin/proofs", auth, adminOnly, (_req, res) => {
    const store = getStore();
    return res.json(store.proofs);
  });

  app.patch("/api/admin/proofs/:proofId", auth, adminOnly, async (req, res) => {
    const { status, notes = "" } = req.body;
    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({ error: "status must be approved or rejected" });
    }

    const store = getStore();
    const proof = store.proofs.find((entry) => entry.id === req.params.proofId);
    if (!proof) {
      return res.status(404).json({ error: "Proof not found" });
    }

    proof.status = status;
    proof.notes = notes;
    proof.reviewedAt = new Date().toISOString();

    const user = store.users.find((entry) => entry.id === proof.userId);
    if (user) {
      await sendEmail({
        to: user.email,
        subject: `Winner proof ${status}`,
        text: `Your proof for draw ${proof.drawId} has been ${status}.`
      });
    }

    await saveStore(store);
    return res.json(proof);
  });

  app.patch("/api/admin/payouts/:drawId/:payoutId", auth, adminOnly, async (req, res) => {
    const store = getStore();
    const draw = store.draws.find((entry) => entry.id === req.params.drawId);
    if (!draw) {
      return res.status(404).json({ error: "Draw not found" });
    }

    const payout = draw.payouts.find((entry) => entry.id === req.params.payoutId);
    if (!payout) {
      return res.status(404).json({ error: "Payout not found" });
    }

    payout.status = "paid";
    payout.paidAt = new Date().toISOString();
    await saveStore(store);

    const user = store.users.find((entry) => entry.id === payout.userId);
    if (user) {
      await sendEmail({
        to: user.email,
        subject: "Payout completed",
        text: `Your payout of ${payout.amount} for draw ${draw.month} is now marked as paid.`
      });
    }

    return res.json(payout);
  });

  app.get("/api/admin/users", auth, adminOnly, (_req, res) => {
    const store = getStore();
    res.json(store.users.map(publicUser));
  });

  app.patch("/api/admin/users/:userId/subscription", auth, adminOnly, async (req, res) => {
    const { status } = req.body;
    if (!["active", "inactive", "lapsed", "cancelled"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const store = getStore();
    const user = store.users.find((row) => row.id === req.params.userId);
    if (!user || !user.subscription) {
      return res.status(404).json({ error: "Subscriber not found" });
    }

    user.subscription.status = status;
    await saveStore(store);
    res.json(publicUser(user));
  });

  app.patch("/api/admin/users/:userId", auth, adminOnly, async (req, res) => {
    const store = getStore();
    const user = store.users.find((row) => row.id === req.params.userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const { name, email } = req.body;
    if (name) {
      user.name = name;
    }
    if (email) {
      const alreadyUsed = store.users.find(
        (entry) => entry.id !== user.id && entry.email.toLowerCase() === String(email).toLowerCase()
      );
      if (alreadyUsed) {
        return res.status(409).json({ error: "Email already in use" });
      }
      user.email = email;
    }

    await saveStore(store);
    return res.json(publicUser(user));
  });

  app.get("/api/admin/users/:userId/scores", auth, adminOnly, (req, res) => {
    const store = getStore();
    const scores = store.scores
      .filter((row) => row.userId === req.params.userId)
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    return res.json(scores);
  });

  app.put("/api/admin/users/:userId/scores/:scoreId", auth, adminOnly, async (req, res) => {
    const numeric = Number(req.body.score);
    const date = req.body.date;
    if (Number.isNaN(numeric) || numeric < 1 || numeric > 45 || !date) {
      return res.status(400).json({ error: "Valid score (1-45) and date are required" });
    }

    const store = getStore();
    const score = store.scores.find(
      (row) => row.id === req.params.scoreId && row.userId === req.params.userId
    );
    if (!score) {
      return res.status(404).json({ error: "Score not found" });
    }

    score.score = numeric;
    score.date = date;
    await saveStore(store);
    return res.json(score);
  });

  app.get("/api/admin/charities", auth, adminOnly, (_req, res) => {
    const store = getStore();
    res.json(store.charities);
  });

  app.post("/api/admin/charities", auth, adminOnly, async (req, res) => {
    const { name, description, location, imageUrl = "", featured = false, upcomingEvents = [] } = req.body;
    if (!name || !description) {
      return res.status(400).json({ error: "name and description are required" });
    }

    const store = getStore();
    const charity = {
      id: nanoid(),
      name,
      description,
      location: location || "",
      imageUrl,
      featured,
      upcomingEvents: Array.isArray(upcomingEvents) ? upcomingEvents : []
    };
    store.charities.push(charity);
    await saveStore(store);

    res.status(201).json(charity);
  });

  app.put("/api/admin/charities/:charityId", auth, adminOnly, async (req, res) => {
    const store = getStore();
    const charity = store.charities.find((row) => row.id === req.params.charityId);
    if (!charity) {
      return res.status(404).json({ error: "Charity not found" });
    }

    const { name, description, location, imageUrl, featured, upcomingEvents } = req.body;
    charity.name = name ?? charity.name;
    charity.description = description ?? charity.description;
    charity.location = location ?? charity.location;
    charity.imageUrl = imageUrl ?? charity.imageUrl;
    charity.featured = featured ?? charity.featured;
    if (Array.isArray(upcomingEvents)) {
      charity.upcomingEvents = upcomingEvents;
    }

    await saveStore(store);
    res.json(charity);
  });

  app.delete("/api/admin/charities/:charityId", auth, adminOnly, async (req, res) => {
    const store = getStore();
    store.charities = store.charities.filter((row) => row.id !== req.params.charityId);
    await saveStore(store);
    res.status(204).send();
  });
}

module.exports = {
  registerAdminRoutes
};

function registerPublicRoutes(app, ctx) {
  const { getStore, saveStore, collectIndependentDonation } = ctx;

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "golf-charity-platform" });
  });

  app.get("/api/public/charities", (req, res) => {
    const store = getStore();
    const q = (req.query.q || "").toString().trim().toLowerCase();
    const location = (req.query.location || "").toString().trim().toLowerCase();
    const featuredOnly = req.query.featured === "true";

    const filtered = store.charities.filter((charity) => {
      const textMatch =
        !q ||
        charity.name.toLowerCase().includes(q) ||
        charity.description.toLowerCase().includes(q);
      const locationMatch = !location || (charity.location || "").toLowerCase().includes(location);
      const featuredMatch = !featuredOnly || charity.featured;
      return textMatch && locationMatch && featuredMatch;
    });

    res.json(filtered);
  });

  app.get("/api/public/charities/:charityId", (req, res) => {
    const store = getStore();
    const charity = store.charities.find((entry) => entry.id === req.params.charityId);
    if (!charity) {
      return res.status(404).json({ error: "Charity not found" });
    }

    return res.json({
      ...charity,
      upcomingEvents: charity.upcomingEvents || []
    });
  });

  app.get("/api/public/impact-summary", (_req, res) => {
    const store = getStore();
    const subscriptionCharityTotal = store.contributions.reduce((acc, row) => acc + row.charityAmount, 0);
    const independentDonationTotal = (store.donations || []).reduce((acc, row) => acc + row.amount, 0);

    return res.json({
      subscribers: store.users.filter((user) => user.role === "subscriber").length,
      activeSubscribers: store.users.filter((user) => user.subscription?.status === "active").length,
      totalCharityRaised: Number((subscriptionCharityTotal + independentDonationTotal).toFixed(2)),
      totalIndependentDonations: Number(independentDonationTotal.toFixed(2)),
      featuredCharities: store.charities.filter((charity) => charity.featured)
    });
  });

  app.post("/api/public/donations", async (req, res) => {
    const { charityId, amount, email = "" } = req.body;
    const store = getStore();
    const charity = store.charities.find((entry) => entry.id === charityId);
    if (!charity) {
      return res.status(400).json({ error: "Invalid charity" });
    }

    try {
      collectIndependentDonation(store, {
        charityId,
        amount,
        email: String(email || "")
      });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }

    await saveStore(store);
    return res.status(201).json({ message: "Donation recorded" });
  });
}

module.exports = {
  registerPublicRoutes
};

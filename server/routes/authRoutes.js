const bcrypt = require("bcryptjs");
const { nanoid } = require("nanoid");

function registerAuthRoutes(app, ctx) {
  const {
    auth,
    jwt,
    JWT_SECRET,
    MIN_CHARITY_PERCENT,
    stripe,
    getStore,
    saveStore,
    nextRenewalDate,
    collectContribution,
    publicUser,
    sendEmail
  } = ctx;

  app.post("/api/auth/signup", async (req, res) => {
    const { name, email, password, plan = "monthly", charityId, charityPercent = 10 } = req.body;

    if (!name || !email || !password || !charityId) {
      return res.status(400).json({ error: "name, email, password, and charityId are required" });
    }

    const store = getStore();
    const existing = store.users.find((user) => user.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const charity = store.charities.find((row) => row.id === charityId);
    if (!charity) {
      return res.status(400).json({ error: "Invalid charity selection" });
    }

    const pct = Number(charityPercent);
    if (Number.isNaN(pct) || pct < MIN_CHARITY_PERCENT) {
      return res.status(400).json({ error: `Charity percent must be at least ${MIN_CHARITY_PERCENT}` });
    }

    const user = {
      id: nanoid(),
      name,
      email,
      passwordHash: bcrypt.hashSync(password, 10),
      role: "subscriber",
      subscription: {
        plan: plan === "yearly" ? "yearly" : "monthly",
        status: stripe ? "inactive" : "active",
        charityId,
        charityPercent: pct,
        renewalDate: nextRenewalDate(plan)
      },
      createdAt: new Date().toISOString()
    };

    store.users.push(user);

    if (!stripe) {
      collectContribution(store, user);
    }

    await saveStore(store);

    await sendEmail({
      to: user.email,
      subject: stripe ? "Complete your subscription payment" : "Welcome to Golf Charity",
      text: stripe
        ? "Your account is created. Complete checkout to activate subscription access."
        : "Your subscription is active. You can now enter your scores and join draws."
    });

    const token = jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
    return res.status(201).json({ token, user: publicUser(user) });
  });

  app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }

    const store = getStore();
    const user = store.users.find((row) => row.email.toLowerCase() === email.toLowerCase());
    if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
    return res.json({ token, user: publicUser(user) });
  });

  app.get("/api/me", auth, (req, res) => {
    const store = getStore();
    const user = store.users.find((row) => row.id === req.auth.userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    return res.json(publicUser(user));
  });
}

module.exports = {
  registerAuthRoutes
};

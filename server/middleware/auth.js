const jwt = require("jsonwebtoken");

function createAuthMiddleware(jwtSecret, options = {}) {
  const { getStore, saveStore, syncSubscriptionState } = options;

  async function auth(req, res, next) {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    if (!token) {
      return res.status(401).json({ error: "Missing auth token" });
    }

    try {
      const payload = jwt.verify(token, jwtSecret);
      req.auth = payload;

      if (payload.role === "subscriber" && getStore && saveStore && syncSubscriptionState) {
        const store = getStore();
        const user = store.users.find((row) => row.id === payload.userId);
        if (!user) {
          return res.status(401).json({ error: "User not found" });
        }

        req.currentUser = user;
        const changed = syncSubscriptionState(user);
        if (changed) {
          await saveStore(store);
        }
      }

      return next();
    } catch {
      return res.status(401).json({ error: "Invalid auth token" });
    }
  }

  function adminOnly(req, res, next) {
    if (req.auth.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }
    return next();
  }

  return { auth, adminOnly };
}

module.exports = {
  createAuthMiddleware
};

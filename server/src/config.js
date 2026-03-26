const Stripe = require("stripe");

function createConfig() {
  const PORT = process.env.PORT || 3000;
  const JWT_SECRET = process.env.JWT_SECRET || "replace-me-in-production";
  const MIN_CHARITY_PERCENT = 10;
  const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "";
  const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
  const APP_BASE_URL = process.env.APP_BASE_URL || `http://localhost:${PORT}`;
  const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY) : null;

  return {
    PORT,
    JWT_SECRET,
    MIN_CHARITY_PERCENT,
    STRIPE_WEBHOOK_SECRET,
    APP_BASE_URL,
    stripe
  };
}

module.exports = {
  createConfig
};

const express = require("express");
const cors = require("cors");
const path = require("path");
const jwt = require("jsonwebtoken");

const { createAuthMiddleware } = require("../middleware/auth");
const { registerWebhookRoutes } = require("../routes/webhookRoutes");
const { registerPublicRoutes } = require("../routes/publicRoutes");
const { registerAuthRoutes } = require("../routes/authRoutes");
const { registerSubscriberRoutes } = require("../routes/subscriberRoutes");
const { registerAdminRoutes } = require("../routes/adminRoutes");

function createServerApp({ config, domain, integrations, seedStoreIfNeeded }) {
  const app = express();
  let store;

  function getStore() {
    return store;
  }

  async function persistStore() {
    await integrations.saveStore(store);
  }

  const { auth, adminOnly } = createAuthMiddleware(config.JWT_SECRET, {
    getStore,
    saveStore: integrations.saveStore,
    syncSubscriptionState: domain.syncSubscriptionState
  });

  const routeContext = {
    jwt,
    JWT_SECRET: config.JWT_SECRET,
    MIN_CHARITY_PERCENT: config.MIN_CHARITY_PERCENT,
    stripe: config.stripe,
    STRIPE_WEBHOOK_SECRET: config.STRIPE_WEBHOOK_SECRET,
    APP_BASE_URL: config.APP_BASE_URL,
    auth,
    adminOnly,
    getStore,
    saveStore: integrations.saveStore,
    sendEmail: integrations.sendEmail,
    monthKey: domain.monthKey,
    planPrice: domain.planPrice,
    nextRenewalDate: domain.nextRenewalDate,
    publicUser: domain.publicUser,
    getUserLatestScores: domain.getUserLatestScores,
    collectIndependentDonation: domain.collectIndependentDonation,
    collectContribution: domain.collectContribution,
    enforceLatestFiveScores: domain.enforceLatestFiveScores,
    evaluateDraw: domain.evaluateDraw
  };

  app.use(cors());
  registerWebhookRoutes(app, express, routeContext);
  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "..", "client")));

  registerPublicRoutes(app, routeContext);
  registerAuthRoutes(app, routeContext);
  registerSubscriberRoutes(app, routeContext);
  registerAdminRoutes(app, routeContext);

  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(__dirname, "..", "..", "client", "index.html"));
  });

  async function bootstrap() {
    store = await integrations.loadStore();
    await seedStoreIfNeeded(store, persistStore);
  }

  return {
    app,
    bootstrap
  };
}

module.exports = {
  createServerApp
};

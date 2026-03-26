function registerWebhookRoutes(app, express, ctx) {
  const { stripe, STRIPE_WEBHOOK_SECRET, getStore, saveStore, collectContribution, sendEmail } = ctx;

  app.post("/api/webhooks/stripe", express.raw({ type: "application/json" }), async (req, res) => {
    if (!stripe || !STRIPE_WEBHOOK_SECRET) {
      return res.status(400).send("Stripe webhook not configured");
    }

    const signature = req.headers["stripe-signature"];
    let event;

    try {
      event = stripe.webhooks.constructEvent(req.body, signature, STRIPE_WEBHOOK_SECRET);
    } catch (error) {
      return res.status(400).send(`Webhook Error: ${error.message}`);
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const userId = session.metadata?.userId;
      const plan = session.metadata?.plan;

      const store = getStore();
      const user = store.users.find((entry) => entry.id === userId);
      if (user && user.subscription) {
        user.subscription.plan = plan === "yearly" ? "yearly" : "monthly";
        collectContribution(store, user);
        await saveStore(store);

        await sendEmail({
          to: user.email,
          subject: "Subscription Activated",
          text: `Your ${user.subscription.plan} subscription is active. Renewal date: ${user.subscription.renewalDate}`
        });
      }
    }

    return res.json({ received: true });
  });
}

module.exports = {
  registerWebhookRoutes
};

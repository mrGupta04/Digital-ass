const { nanoid } = require("nanoid");

const MONTHLY_PRICE = 49;
const YEARLY_PRICE = 499;
const PRIZE_POOL_PERCENT = 30;

function roundCurrency(value) {
  return Number(value.toFixed(2));
}

function monthKey(date = new Date()) {
  return new Date(date).toISOString().slice(0, 7);
}

function planPrice(plan) {
  return plan === "yearly" ? YEARLY_PRICE : MONTHLY_PRICE;
}

function nextRenewalDate(plan) {
  const next = new Date();
  if (plan === "yearly") {
    next.setFullYear(next.getFullYear() + 1);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next.toISOString();
}

function publicUser(user) {
  const clone = { ...user };
  delete clone.passwordHash;
  return clone;
}

function getUserLatestScores(store, userId) {
  return store.scores
    .filter((entry) => entry.userId === userId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function collectContribution(store, user) {
  const amount = planPrice(user.subscription.plan);
  const charityPercent = user.subscription.charityPercent;
  const charityAmount = roundCurrency((amount * charityPercent) / 100);
  const prizePoolAmount = roundCurrency((amount * PRIZE_POOL_PERCENT) / 100);

  store.contributions.push({
    id: nanoid(),
    userId: user.id,
    amount,
    charityAmount,
    prizePoolAmount,
    charityId: user.subscription.charityId,
    month: monthKey(),
    createdAt: new Date().toISOString()
  });

  user.subscription.status = "active";
  user.subscription.renewalDate = nextRenewalDate(user.subscription.plan);
}

function collectIndependentDonation(store, { userId = null, charityId, amount, email = "" }) {
  const numericAmount = Number(amount);
  if (Number.isNaN(numericAmount) || numericAmount <= 0) {
    throw new Error("Donation amount must be greater than 0");
  }

  store.donations = store.donations || [];
  store.donations.push({
    id: nanoid(),
    userId,
    charityId,
    amount: roundCurrency(numericAmount),
    email,
    month: monthKey(),
    createdAt: new Date().toISOString()
  });
}

function syncSubscriptionState(user, now = new Date()) {
  if (!user?.subscription) {
    return false;
  }

  const allowed = new Set(["active", "inactive", "lapsed", "cancelled"]);
  if (!allowed.has(user.subscription.status)) {
    user.subscription.status = "inactive";
    return true;
  }

  if (user.subscription.status === "active" && user.subscription.renewalDate) {
    const renewal = new Date(user.subscription.renewalDate);
    if (!Number.isNaN(renewal.getTime()) && renewal < now) {
      user.subscription.status = "lapsed";
      return true;
    }
  }

  return false;
}

function enforceLatestFiveScores(store, userId) {
  const ranked = getUserLatestScores(store, userId);
  if (ranked.length <= 5) {
    return;
  }

  ranked.slice(5).forEach((entry) => {
    store.scores = store.scores.filter((row) => row.id !== entry.id);
  });
}

function createNumberPoolWeighted(store) {
  const freq = new Map();
  for (let i = 1; i <= 45; i += 1) {
    freq.set(i, 1);
  }

  store.scores.forEach((entry) => {
    const value = Number(entry.score);
    if (value >= 1 && value <= 45) {
      freq.set(value, (freq.get(value) || 1) + 1);
    }
  });

  return Array.from(freq.entries()).map(([value, weight]) => ({ value, weight }));
}

function pickFiveNumbers(mode, store) {
  const picked = [];

  if (mode === "algorithm") {
    let pool = createNumberPoolWeighted(store);

    while (picked.length < 5 && pool.length > 0) {
      const totalWeight = pool.reduce((acc, item) => acc + item.weight, 0);
      let threshold = Math.random() * totalWeight;
      let chosenIndex = 0;

      for (let i = 0; i < pool.length; i += 1) {
        threshold -= pool[i].weight;
        if (threshold <= 0) {
          chosenIndex = i;
          break;
        }
      }

      picked.push(pool[chosenIndex].value);
      pool = pool.filter((item) => item.value !== pool[chosenIndex].value);
    }
  } else {
    while (picked.length < 5) {
      const value = Math.floor(Math.random() * 45) + 1;
      if (!picked.includes(value)) {
        picked.push(value);
      }
    }
  }

  return picked.sort((a, b) => a - b);
}

function evaluateDraw(store, drawMonth, mode) {
  const drawNumbers = pickFiveNumbers(mode, store);
  const numbersSet = new Set(drawNumbers);

  const activeUsers = store.users.filter((user) => user.subscription?.status === "active");
  const entrants = activeUsers
    .map((user) => {
      const latest = getUserLatestScores(store, user.id).slice(0, 5);
      return {
        user,
        latest,
        scoreSet: new Set(latest.map((item) => Number(item.score)))
      };
    })
    .filter((entry) => entry.latest.length === 5);

  const winners = {
    "5": [],
    "4": [],
    "3": []
  };

  entrants.forEach((entry) => {
    const matches = [...entry.scoreSet].filter((value) => numbersSet.has(value)).length;
    if (matches >= 3 && matches <= 5) {
      winners[String(matches)].push(entry.user.id);
    }
  });

  const monthContributions = store.contributions
    .filter((row) => row.month === drawMonth)
    .reduce((acc, row) => acc + row.prizePoolAmount, 0);

  const totalPool = Number((monthContributions + store.rollover5).toFixed(2));
  const tier5Pool = Number((totalPool * 0.4).toFixed(2));
  const tier4Pool = Number((totalPool * 0.35).toFixed(2));
  const tier3Pool = Number((totalPool * 0.25).toFixed(2));

  const payoutForTier = (tierPool, list) => {
    if (!list.length) {
      return 0;
    }
    return Number((tierPool / list.length).toFixed(2));
  };

  const payouts = [];
  ["5", "4", "3"].forEach((tier) => {
    const pool = tier === "5" ? tier5Pool : tier === "4" ? tier4Pool : tier3Pool;
    const perWinner = payoutForTier(pool, winners[tier]);
    winners[tier].forEach((userId) => {
      payouts.push({
        id: nanoid(),
        userId,
        tier,
        amount: perWinner,
        status: "pending"
      });
    });
  });

  const nextRollover = winners["5"].length ? 0 : tier5Pool;

  return {
    id: nanoid(),
    month: drawMonth,
    mode,
    numbers: drawNumbers,
    participants: entrants.length,
    entrantUserIds: entrants.map((entry) => entry.user.id),
    winners,
    payoutSummary: {
      totalPool,
      tier5Pool,
      tier4Pool,
      tier3Pool,
      nextRollover
    },
    payouts,
    status: "published",
    createdAt: new Date().toISOString()
  };
}

module.exports = {
  MONTHLY_PRICE,
  YEARLY_PRICE,
  PRIZE_POOL_PERCENT,
  monthKey,
  planPrice,
  nextRenewalDate,
  syncSubscriptionState,
  publicUser,
  getUserLatestScores,
  collectContribution,
  collectIndependentDonation,
  enforceLatestFiveScores,
  pickFiveNumbers,
  evaluateDraw
};

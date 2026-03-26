export function createSubscriberFeature({ state, api, notify, renderImpactSummary }) {
  async function renderDashboard() {
    const data = await api("/api/dashboard");

    document.querySelector("#dashboard-cards").innerHTML = `
      <article class="card"><small>Status</small><strong>${data.profile.subscription?.status || "n/a"}</strong></article>
      <article class="card"><small>Plan</small><strong>${data.profile.subscription?.plan || "n/a"}</strong></article>
      <article class="card"><small>Renewal Date</small><strong>${data.profile.subscription?.renewalDate?.slice(0, 10) || "n/a"}</strong></article>
      <article class="card"><small>Charity Split</small><strong>${data.profile.subscription?.charityPercent || 0}%</strong></article>
      <article class="card"><small>Draws Entered</small><strong>${data.participation.drawsEntered}</strong></article>
      <article class="card"><small>Upcoming Draw</small><strong>${data.participation.upcomingDrawMonth}</strong></article>
      <article class="card"><small>Total Won</small><strong>$${data.winnings.totalWon.toFixed(2)}</strong></article>
      <article class="card"><small>Pending Payouts</small><strong>${data.winnings.pendingCount}</strong></article>
    `;

    document.querySelector("#score-list").innerHTML = data.scores.length
      ? data.scores
          .map(
            (score) => `
        <li>
          <div class="list-item-head">
            <strong>${score.score}</strong>
            <span>${score.date}</span>
          </div>
          <div class="inline-mini">
            <button type="button" class="btn-outline js-score-edit" data-score-id="${score.id}" data-score="${score.score}" data-date="${score.date}">Edit</button>
          </div>
        </li>`
          )
          .join("")
      : "<li>No scores yet. Add your first score.</li>";

    document.querySelector("#payout-list").innerHTML = data.winnings.payouts.length
      ? data.winnings.payouts
          .map(
            (row) =>
              `<li>Draw ${row.drawMonth} (${row.drawId}) | Tier ${row.tier} | $${row.amount.toFixed(2)} | ${row.status}</li>`
          )
          .join("")
      : "<li>No payouts yet.</li>";
  }

  function bindEvents() {
    document.querySelector("#checkout-btn").addEventListener("click", async () => {
      try {
        const result = await api("/api/subscription/checkout-session", {
          method: "POST",
          body: JSON.stringify({ plan: state.user?.subscription?.plan || "monthly" })
        });

        if (result.checkoutUrl) {
          window.location.href = result.checkoutUrl;
          return;
        }

        await renderDashboard();
        notify(result.message || "Subscription flow completed.");
      } catch (error) {
        notify(error.message, true);
      }
    });

    document.querySelector("#renew-btn").addEventListener("click", async () => {
      try {
        await api("/api/subscription/renew", { method: "POST" });
        await renderDashboard();
        notify("Subscription renewed.");
      } catch (error) {
        notify(error.message, true);
      }
    });

    document.querySelector("#cancel-btn").addEventListener("click", async () => {
      try {
        await api("/api/subscription/cancel", { method: "POST" });
        await renderDashboard();
        notify("Subscription cancelled.");
      } catch (error) {
        notify(error.message, true);
      }
    });

    document.querySelector("#score-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        await api("/api/scores", { method: "POST", body: JSON.stringify(payload) });
        event.currentTarget.reset();
        await renderDashboard();
        notify("Score saved.");
      } catch (error) {
        notify(error.message, true);
      }
    });

    document.querySelector("#score-list").addEventListener("click", async (event) => {
      const btn = event.target.closest(".js-score-edit");
      if (!btn) {
        return;
      }

      const nextScore = prompt("Enter updated score (1-45)", btn.dataset.score);
      if (!nextScore) {
        return;
      }
      const nextDate = prompt("Enter updated date (YYYY-MM-DD)", btn.dataset.date);
      if (!nextDate) {
        return;
      }

      try {
        await api(`/api/scores/${btn.dataset.scoreId}`, {
          method: "PUT",
          body: JSON.stringify({ score: nextScore, date: nextDate })
        });
        await renderDashboard();
        notify("Score updated.");
      } catch (error) {
        notify(error.message, true);
      }
    });

    document.querySelector("#charity-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        await api("/api/subscription/charity", { method: "POST", body: JSON.stringify(payload) });
        await renderDashboard();
        notify("Charity settings updated.");
      } catch (error) {
        notify(error.message, true);
      }
    });

    document.querySelector("#donation-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        await api("/api/donations", { method: "POST", body: JSON.stringify(payload) });
        event.currentTarget.reset();
        await renderImpactSummary();
        notify("Donation recorded.");
      } catch (error) {
        notify(error.message, true);
      }
    });

    document.querySelector("#proof-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
      try {
        await api(`/api/winners/${payload.drawId}/proof`, {
          method: "POST",
          body: JSON.stringify({ screenshotUrl: payload.screenshotUrl })
        });
        event.currentTarget.reset();
        notify("Winner proof submitted.");
      } catch (error) {
        notify(error.message, true);
      }
    });
  }

  return {
    bindEvents,
    renderDashboard
  };
}

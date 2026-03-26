const state = {
  token: localStorage.getItem("token") || "",
  user: null,
  charities: []
};

const authStatus = document.querySelector("#auth-status");
const dashboardPanel = document.querySelector("#dashboard-panel");
const adminPanel = document.querySelector("#admin-panel");
const authPanel = document.querySelector("#auth-panel");

const api = async (path, options = {}) => {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(err.error || "Request failed");
  }

  if (res.status === 204) {
    return null;
  }

  return res.json();
};

function notify(message, isError = false) {
  authStatus.textContent = message;
  authStatus.style.color = isError ? "#b42318" : "#4b5566";
}

function toOptions() {
  return state.charities.map((charity) => `<option value="${charity.id}">${charity.name}</option>`).join("");
}

function fillCharitySelects() {
  const options = toOptions();
  ["#signup-charity", "#charity-select", "#donation-charity", "#public-donation-charity"].forEach((selector) => {
    const el = document.querySelector(selector);
    if (el) {
      el.innerHTML = options;
    }
  });
}

async function loadCharities() {
  state.charities = await api("/api/public/charities");
  fillCharitySelects();
}

async function renderImpactSummary() {
  const summary = await api("/api/public/impact-summary");
  document.querySelector("#impact-pill").textContent = `${summary.activeSubscribers} active subscribers`;
  document.querySelector("#impact-cards").innerHTML = `
    <article class="card"><small>Total Raised</small><strong>$${summary.totalCharityRaised.toFixed(2)}</strong></article>
    <article class="card"><small>Independent Donations</small><strong>$${summary.totalIndependentDonations.toFixed(2)}</strong></article>
    <article class="card"><small>Subscribers</small><strong>${summary.subscribers}</strong></article>
    <article class="card"><small>Featured Charities</small><strong>${summary.featuredCharities.length}</strong></article>
  `;
}

async function renderPublicCharities(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      query.set(key, value);
    }
  });
  const suffix = query.toString() ? `?${query.toString()}` : "";
  const charities = await api(`/api/public/charities${suffix}`);

  document.querySelector("#charity-list").innerHTML = charities.length
    ? charities
        .map(
          (charity) => `
      <li>
        <div class="list-item-head">
          <strong>${charity.name}</strong>
          <span>${charity.location || "Global"}</span>
        </div>
        <div>${charity.description}</div>
        <div class="inline-mini">
          <button type="button" class="btn-outline js-charity-profile" data-charity="${charity.id}">View Profile</button>
        </div>
      </li>`
        )
        .join("")
    : "<li>No charities matched your filters.</li>";
}

async function hydrateUser() {
  if (!state.token) {
    return;
  }

  try {
    state.user = await api("/api/me");
    togglePanels();
    if (state.user.role === "subscriber") {
      await renderDashboard();
    }
    if (state.user.role === "admin") {
      await renderAdminAll();
    }
  } catch {
    state.token = "";
    state.user = null;
    localStorage.removeItem("token");
    togglePanels();
  }
}

function togglePanels() {
  const isLoggedIn = Boolean(state.token && state.user);
  const isAdmin = isLoggedIn && state.user.role === "admin";
  const isSubscriber = isLoggedIn && state.user.role === "subscriber";
  dashboardPanel.classList.toggle("hidden", !isSubscriber);
  authPanel.classList.toggle("hidden", isLoggedIn);
  adminPanel.classList.toggle("hidden", !isAdmin);
}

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

async function renderAdminReports() {
  const reports = await api("/api/admin/reports");
  document.querySelector("#report-box").textContent = JSON.stringify(reports, null, 2);
}

async function renderProofs() {
  const proofs = await api("/api/admin/proofs");
  document.querySelector("#proof-list").innerHTML = proofs.length
    ? proofs
        .map(
          (proof) => `
      <li>
        <div><strong>Draw:</strong> ${proof.drawId} | <strong>User:</strong> ${proof.userId} | <strong>Status:</strong> ${proof.status}</div>
        <a href="${proof.screenshotUrl}" target="_blank" rel="noreferrer">Open Screenshot</a>
        <div class="inline-actions">
          <button data-proof="${proof.id}" data-status="approved" class="btn-primary js-proof-action">Approve</button>
          <button data-proof="${proof.id}" data-status="rejected" class="btn-outline js-proof-action">Reject</button>
        </div>
      </li>`
        )
        .join("")
    : "<li>No proof submissions yet.</li>";
}

async function renderAdminPayouts() {
  const payouts = await api("/api/admin/payouts");
  document.querySelector("#payout-admin-list").innerHTML = payouts.length
    ? payouts
        .map((payout) => {
          const markPaid =
            payout.status === "pending"
              ? `<button type="button" class="btn-primary js-payout-paid" data-draw-id="${payout.drawId}" data-payout-id="${payout.id}">Mark Paid</button>`
              : "";
          return `
            <li>
              <div>Draw ${payout.drawMonth} | User ${payout.userId} | Tier ${payout.tier} | $${payout.amount.toFixed(2)} | ${payout.status}</div>
              <div class="inline-mini">${markPaid}</div>
            </li>`;
        })
        .join("")
    : "<li>No payouts generated yet.</li>";
}

async function renderAdminUsers() {
  const users = await api("/api/admin/users");
  document.querySelector("#admin-user-list").innerHTML = users.length
    ? users
        .map((user) => {
          const subscriptionTools =
            user.subscription
              ? `
            <div class="inline-mini">
              <select class="js-subscription-status" data-user-id="${user.id}">
                ${["active", "inactive", "lapsed", "cancelled"]
                  .map((status) => `<option value="${status}" ${user.subscription.status === status ? "selected" : ""}>${status}</option>`)
                  .join("")}
              </select>
              <button type="button" class="btn-outline js-subscription-save" data-user-id="${user.id}">Save Subscription</button>
              <button type="button" class="btn-outline js-load-user-scores" data-user-id="${user.id}">Manage Scores</button>
            </div>
            <div id="admin-scores-${user.id}"></div>`
              : "";

          return `
            <li>
              <div><strong>${user.name}</strong> (${user.role})</div>
              <div class="inline-mini">
                <input class="js-user-name" data-user-id="${user.id}" value="${user.name}" />
                <input class="js-user-email" data-user-id="${user.id}" value="${user.email}" />
                <button type="button" class="btn-outline js-user-save" data-user-id="${user.id}">Save Profile</button>
              </div>
              ${subscriptionTools}
            </li>`;
        })
        .join("")
    : "<li>No users found.</li>";
}

async function renderAdminCharities() {
  const charities = await api("/api/admin/charities");
  document.querySelector("#admin-charity-list").innerHTML = charities.length
    ? charities
        .map(
          (charity) => `
      <li>
        <div class="inline-mini">
          <input class="js-admin-charity-name" data-charity-id="${charity.id}" value="${charity.name}" />
          <input class="js-admin-charity-location" data-charity-id="${charity.id}" value="${charity.location || ""}" />
          <input class="js-admin-charity-image" data-charity-id="${charity.id}" value="${charity.imageUrl || ""}" />
          <button type="button" class="btn-outline js-admin-charity-save" data-charity-id="${charity.id}">Save</button>
          <button type="button" class="btn-outline js-admin-charity-delete" data-charity-id="${charity.id}">Delete</button>
        </div>
        <textarea class="js-admin-charity-description" data-charity-id="${charity.id}" rows="2">${charity.description}</textarea>
        <label class="check-row">
          <input type="checkbox" class="js-admin-charity-featured" data-charity-id="${charity.id}" ${charity.featured ? "checked" : ""} />
          <span>Featured</span>
        </label>
      </li>`
        )
        .join("")
    : "<li>No charities found.</li>";
}

async function renderAdminAll() {
  await renderAdminReports();
  await renderProofs();
  await renderAdminPayouts();
  await renderAdminUsers();
  await renderAdminCharities();
}

document.querySelector("#signup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    const data = await api("/api/auth/signup", { method: "POST", body: JSON.stringify(payload) });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem("token", state.token);
    togglePanels();
    if (state.user.role === "subscriber") {
      await renderDashboard();
    }
    notify("Signup successful.");
  } catch (error) {
    notify(error.message, true);
  }
});

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    const data = await api("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem("token", state.token);
    togglePanels();
    if (state.user.role === "subscriber") {
      await renderDashboard();
    }
    if (state.user.role === "admin") {
      await renderAdminAll();
    }
    notify("Login successful.");
  } catch (error) {
    notify(error.message, true);
  }
});

document.querySelector("#logout-btn").addEventListener("click", () => {
  state.token = "";
  state.user = null;
  localStorage.removeItem("token");
  togglePanels();
  notify("Logged out.");
});

document.querySelector("#charity-search-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const query = {
    q: form.get("q")?.toString().trim(),
    location: form.get("location")?.toString().trim(),
    featured: form.get("featured") ? "true" : ""
  };

  try {
    await renderPublicCharities(query);
  } catch (error) {
    notify(error.message, true);
  }
});

document.querySelector("#public-donation-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.currentTarget).entries());

  try {
    await api("/api/public/donations", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    await renderImpactSummary();
    notify("Thank you for your contribution.");
  } catch (error) {
    notify(error.message, true);
  }
});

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

document.querySelector("#draw-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
  const action = event.submitter?.value || "simulate";
  const route = action === "publish" ? "/api/admin/draws/publish" : "/api/admin/draws/simulate";

  try {
    const result = await api(route, { method: "POST", body: JSON.stringify(payload) });
    document.querySelector("#draw-box").textContent = JSON.stringify(result, null, 2);
    await renderAdminAll();
    notify(`${action} completed.`);
  } catch (error) {
    notify(error.message, true);
  }
});

document.querySelector("#proof-list").addEventListener("click", async (event) => {
  const btn = event.target.closest(".js-proof-action");
  if (!btn) {
    return;
  }

  try {
    await api(`/api/admin/proofs/${btn.dataset.proof}`, {
      method: "PATCH",
      body: JSON.stringify({ status: btn.dataset.status })
    });
    await renderProofs();
    notify(`Proof ${btn.dataset.status}.`);
  } catch (error) {
    notify(error.message, true);
  }
});

document.querySelector("#payout-admin-list").addEventListener("click", async (event) => {
  const btn = event.target.closest(".js-payout-paid");
  if (!btn) {
    return;
  }

  try {
    await api(`/api/admin/payouts/${btn.dataset.drawId}/${btn.dataset.payoutId}`, { method: "PATCH" });
    await renderAdminPayouts();
    notify("Payout marked as paid.");
  } catch (error) {
    notify(error.message, true);
  }
});

document.querySelector("#admin-user-list").addEventListener("click", async (event) => {
  const userSave = event.target.closest(".js-user-save");
  if (userSave) {
    const userId = userSave.dataset.userId;
    const name = document.querySelector(`.js-user-name[data-user-id="${userId}"]`)?.value;
    const email = document.querySelector(`.js-user-email[data-user-id="${userId}"]`)?.value;
    try {
      await api(`/api/admin/users/${userId}`, { method: "PATCH", body: JSON.stringify({ name, email }) });
      notify("User profile updated.");
      await renderAdminUsers();
    } catch (error) {
      notify(error.message, true);
    }
    return;
  }

  const subSave = event.target.closest(".js-subscription-save");
  if (subSave) {
    const userId = subSave.dataset.userId;
    const status = document.querySelector(`.js-subscription-status[data-user-id="${userId}"]`)?.value;
    try {
      await api(`/api/admin/users/${userId}/subscription`, { method: "PATCH", body: JSON.stringify({ status }) });
      notify("Subscription status updated.");
      await renderAdminUsers();
    } catch (error) {
      notify(error.message, true);
    }
    return;
  }

  const scoreLoad = event.target.closest(".js-load-user-scores");
  if (scoreLoad) {
    const userId = scoreLoad.dataset.userId;
    try {
      const scores = await api(`/api/admin/users/${userId}/scores`);
      const box = document.querySelector(`#admin-scores-${userId}`);
      box.innerHTML = scores.length
        ? scores
            .map(
              (score) => `
          <div class="inline-mini">
            <input class="js-admin-score-value" data-user-id="${userId}" data-score-id="${score.id}" type="number" min="1" max="45" value="${score.score}" />
            <input class="js-admin-score-date" data-user-id="${userId}" data-score-id="${score.id}" type="date" value="${score.date}" />
            <button type="button" class="btn-outline js-admin-score-save" data-user-id="${userId}" data-score-id="${score.id}">Save Score</button>
          </div>`
            )
            .join("")
        : "<div>No scores for this user.</div>";
    } catch (error) {
      notify(error.message, true);
    }
    return;
  }

  const scoreSave = event.target.closest(".js-admin-score-save");
  if (scoreSave) {
    const userId = scoreSave.dataset.userId;
    const scoreId = scoreSave.dataset.scoreId;
    const score = document.querySelector(`.js-admin-score-value[data-user-id="${userId}"][data-score-id="${scoreId}"]`)?.value;
    const date = document.querySelector(`.js-admin-score-date[data-user-id="${userId}"][data-score-id="${scoreId}"]`)?.value;
    try {
      await api(`/api/admin/users/${userId}/scores/${scoreId}`, {
        method: "PUT",
        body: JSON.stringify({ score, date })
      });
      notify("User score updated.");
    } catch (error) {
      notify(error.message, true);
    }
  }
});

document.querySelector("#admin-charity-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const payload = {
    name: form.get("name"),
    description: form.get("description"),
    location: form.get("location"),
    imageUrl: form.get("imageUrl"),
    featured: Boolean(form.get("featured"))
  };

  try {
    await api("/api/admin/charities", { method: "POST", body: JSON.stringify(payload) });
    event.currentTarget.reset();
    await loadCharities();
    await renderAdminCharities();
    notify("Charity created.");
  } catch (error) {
    notify(error.message, true);
  }
});

document.querySelector("#admin-charity-list").addEventListener("click", async (event) => {
  const save = event.target.closest(".js-admin-charity-save");
  if (save) {
    const charityId = save.dataset.charityId;
    const payload = {
      name: document.querySelector(`.js-admin-charity-name[data-charity-id="${charityId}"]`)?.value,
      description: document.querySelector(`.js-admin-charity-description[data-charity-id="${charityId}"]`)?.value,
      location: document.querySelector(`.js-admin-charity-location[data-charity-id="${charityId}"]`)?.value,
      imageUrl: document.querySelector(`.js-admin-charity-image[data-charity-id="${charityId}"]`)?.value,
      featured: document.querySelector(`.js-admin-charity-featured[data-charity-id="${charityId}"]`)?.checked
    };

    try {
      await api(`/api/admin/charities/${charityId}`, { method: "PUT", body: JSON.stringify(payload) });
      await loadCharities();
      await renderAdminCharities();
      notify("Charity updated.");
    } catch (error) {
      notify(error.message, true);
    }
    return;
  }

  const remove = event.target.closest(".js-admin-charity-delete");
  if (remove) {
    try {
      await api(`/api/admin/charities/${remove.dataset.charityId}`, { method: "DELETE" });
      await loadCharities();
      await renderAdminCharities();
      notify("Charity removed.");
    } catch (error) {
      notify(error.message, true);
    }
  }
});

document.querySelector("#charity-list").addEventListener("click", async (event) => {
  const btn = event.target.closest(".js-charity-profile");
  if (!btn) {
    return;
  }

  try {
    const detail = await api(`/api/public/charities/${btn.dataset.charity}`);
    document.querySelector("#charity-profile-box").textContent = JSON.stringify(detail, null, 2);
  } catch (error) {
    notify(error.message, true);
  }
});

document.querySelector("#cta-scroll").addEventListener("click", () => {
  document.querySelector("#auth-panel").scrollIntoView({ behavior: "smooth" });
});

(async () => {
  await loadCharities();
  await renderImpactSummary();
  await renderPublicCharities();
  await hydrateUser();
})();

export function createPublicFeature({ state, api, notify, fillCharitySelects }) {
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

  function bindEvents() {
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
  }

  return {
    bindEvents,
    loadCharities,
    renderImpactSummary,
    renderPublicCharities
  };
}

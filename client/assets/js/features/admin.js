export function createAdminFeature({ api, notify, loadCharities, renderPublicCharities }) {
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

  function bindEvents() {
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
        await renderPublicCharities();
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
          await renderPublicCharities();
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
          await renderPublicCharities();
          await renderAdminCharities();
          notify("Charity removed.");
        } catch (error) {
          notify(error.message, true);
        }
      }
    });
  }

  return {
    bindEvents,
    renderAdminAll
  };
}

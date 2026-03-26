import { state } from "./core/state.js";
import { createApi } from "./core/api.js";
import { createUi } from "./core/ui.js";
import { createPublicFeature } from "./features/public.js";
import { createSubscriberFeature } from "./features/subscriber.js";
import { createAdminFeature } from "./features/admin.js";

const api = createApi(state);
const { notify, fillCharitySelects, togglePanels } = createUi(state);

const publicFeature = createPublicFeature({
  state,
  api,
  notify,
  fillCharitySelects
});

const subscriberFeature = createSubscriberFeature({
  state,
  api,
  notify,
  renderImpactSummary: publicFeature.renderImpactSummary
});

const adminFeature = createAdminFeature({
  api,
  notify,
  loadCharities: publicFeature.loadCharities,
  renderPublicCharities: publicFeature.renderPublicCharities
});

async function hydrateUser() {
  if (!state.token) {
    return;
  }

  try {
    state.user = await api("/api/me");
    togglePanels();

    if (state.user.role === "subscriber") {
      await subscriberFeature.renderDashboard();
    }

    if (state.user.role === "admin") {
      await adminFeature.renderAdminAll();
    }
  } catch {
    state.token = "";
    state.user = null;
    localStorage.removeItem("token");
    togglePanels();
  }
}

function bindAuthEvents() {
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
        await subscriberFeature.renderDashboard();
      }

      if (state.user.role === "admin") {
        await adminFeature.renderAdminAll();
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
        await subscriberFeature.renderDashboard();
      }

      if (state.user.role === "admin") {
        await adminFeature.renderAdminAll();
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

  document.querySelector("#cta-scroll").addEventListener("click", () => {
    document.querySelector("#auth-panel").scrollIntoView({ behavior: "smooth" });
  });
}

async function bootstrapClient() {
  bindAuthEvents();
  publicFeature.bindEvents();
  subscriberFeature.bindEvents();
  adminFeature.bindEvents();

  await publicFeature.loadCharities();
  await publicFeature.renderImpactSummary();
  await publicFeature.renderPublicCharities();
  await hydrateUser();
}

bootstrapClient();

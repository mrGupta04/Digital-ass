export function createUi(state) {
  const authStatus = document.querySelector("#auth-status");
  const dashboardPanel = document.querySelector("#dashboard-panel");
  const adminPanel = document.querySelector("#admin-panel");
  const authPanel = document.querySelector("#auth-panel");

  function notify(message, isError = false) {
    authStatus.textContent = message;
    authStatus.style.color = isError ? "#b42318" : "#4b5566";
  }

  function fillCharitySelects() {
    const options = state.charities
      .map((charity) => `<option value="${charity.id}">${charity.name}</option>`)
      .join("");

    ["#signup-charity", "#charity-select", "#donation-charity", "#public-donation-charity"].forEach((selector) => {
      const el = document.querySelector(selector);
      if (el) {
        el.innerHTML = options;
      }
    });
  }

  function togglePanels() {
    const isLoggedIn = Boolean(state.token && state.user);
    const isAdmin = isLoggedIn && state.user.role === "admin";
    const isSubscriber = isLoggedIn && state.user.role === "subscriber";

    dashboardPanel.classList.toggle("hidden", !isSubscriber);
    authPanel.classList.toggle("hidden", isLoggedIn);
    adminPanel.classList.toggle("hidden", !isAdmin);
  }

  return {
    notify,
    fillCharitySelects,
    togglePanels
  };
}

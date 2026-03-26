export const state = {
  token: localStorage.getItem("token") || "",
  user: null,
  charities: []
};

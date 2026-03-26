require("dotenv").config();

const domain = require("./lib/domain");
const integrations = require("./lib/integrations");
const { createConfig } = require("./src/config");
const { createServerApp } = require("./src/app");
const { seedStoreIfNeeded } = require("./src/seed");

const config = createConfig();
const { app, bootstrap } = createServerApp({
  config,
  domain,
  integrations,
  seedStoreIfNeeded
});

if (require.main === module) {
  bootstrap().then(() => {
    app.listen(config.PORT, () => {
      console.log(`Golf Charity platform running on http://localhost:${config.PORT}`);
    });
  });
}

module.exports = {
  app,
  bootstrap
};

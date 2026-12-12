import { loadConfig } from "./config.js";
import { createDataverseTokenProvider } from "./auth/dataverseToken.js";
import { createApp } from "./app.js";

const config = loadConfig();
const app = createApp(config, createDataverseTokenProvider(config));
app.listen(config.PORT, () => {
  console.log(`VertigoPark Maintenance MCP sur :${config.PORT}/mcp (auth ${config.AUTH_MODE}, ${config.DATAVERSE_URL})`);
});

# First deploy

1. Clone and verify locally:
   ```sh
   git clone https://github.com/acoyfellow/coi
   cd coi
   bash proof/gate.sh
   ```
2. Edit `wrangler.jsonc` with your Cloudflare `account_id` and custom domain route (e.g. `coi.customer0.dev`).
3. Deploy:
   ```sh
   npx wrangler deploy
   ```
4. Connect any MCP-capable agent to `https://<your-domain>/mcp`.

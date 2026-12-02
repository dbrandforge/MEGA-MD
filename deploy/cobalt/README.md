# Forge Guard Cobalt worker

This is a separate media-processing service. It must not run inside the Forge Guard WhatsApp bot container.

## Prerequisites

- A provisioned Linux VM with Docker Engine and Docker Compose.
- A Cloudflare Tunnel and a hostname routed to `http://cobalt:9000`.
- A public HTTPS URL for that hostname.
- A generated UUIDv4 API key.

## Configure

1. Copy `.env.example` to `.env` and set `COBALT_PUBLIC_URL` and `CF_TUNNEL_TOKEN`.
2. Generate a UUIDv4 key on the VM:

   ```sh
   node -e "console.log(crypto.randomUUID())"
   ```

3. Copy `keys.example.json` to `keys.json` and replace `REPLACE_WITH_RANDOM_UUID_V4` with the generated UUID.
4. Configure the Cloudflare Tunnel public hostname to forward to `http://cobalt:9000`.
5. Start the stack:

   ```sh
   docker compose up -d
   ```

6. Test the service through its HTTPS hostname with the generated API key before configuring Forge Guard.

## Forge Guard configuration

Set these environment variables on the bot only after the worker passes its health and media tests:

- `COBALT_API_URL=https://media.example.com/`
- `COBALT_API_KEY=<the generated UUIDv4>`

Use the exact same UUID in `keys.json` and `COBALT_API_KEY`.

## Security and operations

- Cobalt is pinned to major version 11. Update deliberately after reviewing upstream release notes.
- The API requires a key; the Cobalt port is not published to the host.
- Cloudflare Tunnel is the only ingress path.
- YouTube is disabled at the Cobalt service level as defense in depth.
- Request rate, tunnel rate, duration, CPU, RAM and temporary storage are bounded.
- Keep `.env` and `keys.json` private. Never commit either file.
- Do not enable cookies or authenticated private-content extraction.
- Do not expose this worker as a public anonymous downloader.
- Cobalt is AGPL-3.0; preserve its license and source notices.

This stack is a deployment template only. It has not been deployed because the OCI A1 provisioning workflow most recently reported out-of-host-capacity for all image candidates.

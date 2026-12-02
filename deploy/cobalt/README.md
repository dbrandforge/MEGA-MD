# Forge Guard Cobalt worker

This is a separate media-processing service. It must not run inside the Forge Guard WhatsApp bot container.

## Deployment shape

- Cobalt runs privately inside Docker and is not published directly on the VM.
- Caddy is the only public ingress and provides HTTPS with automatically renewed certificates.
- The public hostname uses nip.io DNS, so a separately purchased domain or Cloudflare DNS zone is not required.
- The bot connects to the Caddy hostname over HTTPS; Cobalt's API key protects both processing and tunnel retrieval.

## Prerequisites

- A provisioned OCI Linux VM with a stable public IPv4 address.
- Docker Engine and Docker Compose.
- OCI ingress rules allowing TCP 80 and 443 for Caddy. Do not open TCP 9000 publicly. Keep SSH access restricted.
- The VM must retain its public IP for the lifetime of the service.

## Configure

1. Convert the VM's public IPv4 address to a hostname. For example, `203.0.113.10` becomes `media-203-0-113-10.nip.io`. Replace the example address with the VM's real public IP.
2. Copy `.env.example` to `.env` and set `COBALT_HOSTNAME` to that hostname.
3. Generate a UUIDv4 API key on the VM:

   ```sh
   node -e "console.log(crypto.randomUUID())"
   ```

4. Copy `keys.example.json` to `keys.json` and replace `REPLACE_WITH_RANDOM_UUID_V4` with the generated UUID.
5. Start the stack:

   ```sh
   docker compose up -d
   ```

6. Allow Caddy time to obtain its first public TLS certificate. Check its logs:

   ```sh
   docker compose logs -f caddy
   ```

7. Test the public health endpoint:

   ```sh
   . ./.env
   curl -fsS "https://$COBALT_HOSTNAME/"
   ```

8. Test an authorized Cobalt POST before configuring Forge Guard. Do not use private, login-gated or DRM-protected media.

## Forge Guard configuration

Set these environment variables on the bot only after the worker passes its health and media tests:

- `COBALT_API_URL=https://media-<public-ip-with-hyphens>.nip.io/`
- `COBALT_API_KEY=<the generated UUIDv4>`

Use the exact same hostname in `COBALT_HOSTNAME` and `COBALT_API_URL`, and the exact same UUID in `keys.json` and `COBALT_API_KEY`.

## Security and operations

- Cobalt is pinned to major version 11. Update deliberately after reviewing upstream release notes.
- Cobalt requires an API key. Its port 9000 is Docker-internal only; Caddy owns public ports 80 and 443.
- YouTube is disabled at the Cobalt service level as defense in depth.
- Request rate, tunnel rate, duration, CPU, RAM and temporary storage are bounded.
- Caddy's `/data` volume persists certificates and renewal state across container restarts.
- Keep `.env` and `keys.json` private. Never commit either file.
- Do not enable cookies or authenticated private-content extraction.
- Do not expose this worker as a public anonymous downloader.
- Cobalt is AGPL-3.0; preserve its license and source notices.

The nip.io hostname is a bootstrap option, not a preferred permanent brand domain. It depends on a third-party dynamic-DNS service and its shared certificate issuance capacity. If a domain controlled by BrandForge becomes available later, move the service to that domain and update `COBALT_HOSTNAME` and the bot URL together.

This stack is a deployment template only. It has not been deployed because the OCI A1 provisioning workflow most recently reported out-of-host-capacity for all image candidates.

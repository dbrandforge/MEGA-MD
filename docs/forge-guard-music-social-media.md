# Forge Guard Music and Social Media Engine

## Scope

This feature is split into two independent providers so media work does not run inside the WhatsApp bot process.

### Music discovery: Audius

- `.play <song or artist>` and `.song <song or artist>` search Audius.
- The bot only lists tracks whose uploader marks them downloadable (`is_downloadable === true`).
- Search returns up to five choices. Reply with `.play 1` (or `.song 1`) to retrieve the selected track.
- Selection expires after five minutes.
- Tracks longer than 12 minutes and files larger than 18 MB are rejected.
- Audius read-only API calls do not require a paid plan or API key for basic use. The API supports track search and download/stream endpoints.
- No YouTube-to-MP3 endpoint or third-party fallback is used.

Official documentation: https://docs.audius.co/api/

### YouTube search and links

- `.video <search terms>` searches YouTube using the official YouTube Data API when `YOUTUBE_API_KEY` is configured.
- Without a key, the bot returns an ordinary YouTube search URL; it does not scrape YouTube.
- `.video <youtube URL>` shares the link.
- YouTube audio/video extraction is deliberately disabled. YouTube's Terms restrict downloading content except where expressly authorized, and its developer policies prohibit API clients from enabling offline downloads or extracting audio tracks without prior approval.
- For content the channel owner controls, use YouTube Studio's authorized download workflow.

Official policy: https://www.youtube.com/t/terms
YouTube API policy: https://developers.google.com/youtube/terms/developer-policies-guide

### Social media downloads: self-hosted Cobalt

- `.media <public URL> --rights` downloads supported media.
- `.media audio <public URL> --rights` requests audio-only output where the source supports it.
- X/Twitter (`x.com`, `twitter.com`, and `t.co`) uses the verified QasimDev downloader first for public video and image posts. Returned URLs are still passed through Forge Guard's existing public-host DNS checks, pinned HTTPS fetch, redirect validation, supported-MIME detection, and 18 MB byte cap. If QasimDev fails, the handler falls back to the configured self-hosted Cobalt worker.
- The QasimDev X path can operate without a Cobalt worker when its public endpoint is available. Other social platforms continue to require the separate Cobalt worker.
- Platform aliases `.fb`, `.ig`, `.tiktok`, `.twitter`, and `.snapchat` use the same provider.
- The user must explicitly confirm they own the media or have permission to save and share it by supplying `--rights`.
- Private, login-gated, DRM-protected, or otherwise restricted media is not supported.
- YouTube is explicitly blocked in this downloader.
- Current provider support includes Instagram, Facebook, TikTok, X/Twitter, Snapchat, Reddit, Pinterest, SoundCloud, Vimeo, Twitch clips, Streamable, Dailymotion, Tumblr, Bluesky, and Bilibili. Actual availability depends on the source's public accessibility and the current Cobalt release.
- One media file is processed per request to cap peak memory. Each file is limited to 18 MB.
- Ordinary WhatsApp users are limited to 2 downloads per West Africa calendar day and 5 per West Africa calendar week. Both limits apply simultaneously.
- The daily allowance resets at midnight Africa/Lagos time. The weekly allowance resets Monday at midnight Africa/Lagos time.
- A two-minute cooldown applies between ordinary-user download requests. Failed provider or WhatsApp delivery attempts release their reserved quota slot but retain the cooldown. The two protected root creator JIDs bypass the daily, weekly and cooldown limits.
- Counters are stored in MongoDB in the `forge_media_download_quotas` collection and are incremented atomically by WhatsApp JID. If MongoDB cannot verify a reservation, the download fails closed.
- One active request per user and one global transfer across Audius and Cobalt are enforced by a shared media-job gate. This gate is process-local and assumes the existing single active Forge Guard production instance.
- The WhatsApp bot only orchestrates requests; Cobalt must run as a separate service.

Cobalt is open source under AGPL-3.0. There is no generally available pre-hosted public API intended for third-party bot use; the Cobalt maintainers recommend self-hosting or obtaining explicit permission from an instance owner.

Project: https://github.com/imputnet/cobalt
API documentation: https://github.com/imputnet/cobalt/blob/main/docs/api.md
License: https://github.com/imputnet/cobalt/blob/main/LICENSE

## Required environment

Set only after the separate Cobalt worker has been deployed and tested for the non-X platforms:

```env
COBALT_API_URL=https://your-private-media-worker.example
COBALT_API_KEY=your-worker-api-key
```

Optional QasimDev API key override for X/Twitter (the public `qasim-dev` key is used when this variable is absent):

```env
QASIMDEV_API_KEY=your-qasimdev-api-key
```

`COBALT_API_KEY` is optional only if the private worker is configured to allow requests without API-key authentication. Prefer enabling API-key authentication and never commit the key.

Optional official YouTube search:

```env
YOUTUBE_API_KEY=your-youtube-data-api-key
```

Audius search does not require an API key for basic read-only requests.

Do not put any of these values in source code, GitHub commits, or WhatsApp messages.

## Deployment boundary

1. Deploy Cobalt as a separate Docker service on a dedicated free-tier host if capacity is available.
2. Put it behind HTTPS and enable API-key authentication.
3. Do not deploy Cobalt on the Forge Guard Render service. Media conversion can consume significant RAM, CPU, and outbound bandwidth.
4. Configure the two environment variables on Forge Guard only after a health check and a manual provider test pass.
5. Keep media request concurrency, file size, duration, and per-chat usage limits conservative.
6. Do not restart, relink, or change the WhatsApp authentication/session to install this feature.

No Cobalt host or API key is assumed to exist. The bot returns a clear configuration error for platforms that require Cobalt until the worker is provisioned. X/Twitter can use QasimDev first and falls back to Cobalt only if configured.

## Current limitations

- SnackVideo is not currently supported by the verified Cobalt service list and its previous unverified downloader endpoint is disabled.
- YouTube downloads are not implemented. YouTube search and link sharing remain available.
- Audius availability, uploader download settings, API limits, and platform extractor support can change. Failures are reported without falling back to random public downloader endpoints.

# Media downloader provider research — isolated validation

## Scope and safety
This branch is a research/test harness only. It does not change production plugins, Render configuration, MongoDB, WhatsApp sessions, or the live deployment. Hangman and Scrabble are out of scope.

## Current repository findings (main)
- `plugins/video.js`: YouTube MP4 tries SiputZX then LoL Human. It does not currently call QasimDev.
- `plugins/play.js`: YouTube MP3 tries SiputZX, LoL Human, Akuari, then QasimDev Loaderto. QasimDev expects `data.data.downloadUrl`.
- `plugins/song.js`: QasimDev Loaderto is primary, but uses a different hard-coded API key (`xbps-install-Syu`) from `play.js` (`qasim-dev`); it retries three times and falls back to local `ytdl-core`, which adds local resource usage.
- `plugins/instagram.js`, `tiktok.js`, and `facebook.js`: SiputZX first, followed by LoL Human and Akuari. These are separate endpoint contracts and should not be assumed to share a response schema.
- `plugins/twitter.js` and `snapchat.js`: use Discard API, not the same provider chain.
- `plugins/spotify.js`: QasimDev Spotify endpoint; expects `success` and `data.download`.
- `plugins/mediafire.js`: direct MediaFire page extraction and a 50 MB local buffer path; this is not a hosted downloader API.
- The current locked `api-qasim` SDK is 3.2.10. Do not upgrade it as part of provider validation without a separate compatibility review.

## Provider assessment
### QasimDev
Best first candidate for an API-first, low-local-resource route. Existing code already uses its Loaderto endpoint and Spotify endpoint. The public dashboard currently reports its Loaderto endpoint as fixed/working; this is provider-published status, not an independent successful download test. The free key appears in the existing public integration, but the actual rate limits and fair-use terms must be measured before rollout.

### SiputZX
Best candidate for a secondary provider for YouTube and selected social platforms. Its status page has reported mixed service health, so each endpoint needs an independent test. The current code's response parsing is inconsistent and should be normalized only after observing real responses.

### Not selected as primary
- Cobalt: prior audit indicates a separate service footprint too large for the Render Free target.
- LoL Human: published free tier is too restrictive for a high-volume group bot.
- Local yt-dlp/ytdl: useful specialist fallback only; it shifts CPU, memory, disk and network work onto Forge Guard and may be unsuitable for the live Free instance.

## Validation matrix
The accompanying workflow runs live API requests only on GitHub-hosted runners, never on Render. YouTube MP3 and MP4 are mandatory baseline probes. Optional test URLs enable per-platform probes for TikTok, Instagram Reel, Facebook, X/Twitter, Snapchat and Spotify. MediaFire remains a direct-page extraction test and must be evaluated separately.

For every successful provider response, the harness checks:
1. HTTP success and a parseable response.
2. Expected response field and HTTPS download URL.
3. Download URL reachability with a bounded HEAD request (some CDNs reject HEAD; that is recorded distinctly from a failed extraction).
4. Provider latency and response status.

A URL being returned is not proof of a valid media file or successful WhatsApp delivery. Final release validation must also check content type, actual byte size, supported media format, 18 MB bot delivery ceiling, and a real WhatsApp send in a controlled test chat.

## Current independent-test limitation
The assistant's container currently cannot resolve external DNS, so it cannot truthfully report successful live endpoint requests from this session. The workflow is intended to perform those checks from GitHub Actions. Until its run completes, QasimDev and SiputZX remain candidates, not verified production dependencies.

## Release gates
- No provider is promoted based only on a status page or a returned URL.
- No API key is committed to source; use repository Actions secrets/variables for non-public credentials.
- Normalize provider adapters and response validation before wiring into production commands.
- Preserve quotas, reservations, cooldowns, SSRF/DNS-rebinding protections, concurrency limits, and delivery-size checks from the existing media PR.
- No merge or Render deployment without explicit approval after test results are reviewed.

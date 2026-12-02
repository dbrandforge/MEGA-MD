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
The accompanying workflow runs live API requests only on GitHub-hosted runners, never on Render. The current probes include QasimDev Loaderto YouTube MP3/MP4 and SDK-documented social routes; SiputZX documented and legacy routes; and the existing repository fallbacks from LoL Human, Akuari and Discard. LoL Human and Discard credentials are read only from optional GitHub Actions secrets, never embedded in the harness. The expanded matrix also checks SiputZX's documented Instagram alternatives (`igram`, `fastdl`, `sssinstagram`) and the GET/POST contracts for supported routes. It now tests QasimDev's SDK-documented Instagram and Twitter/X routes using public fixture URLs taken from the SDK's own test suite. Optional fixture overrides are supported through Actions secrets. Facebook is not reported as a successful media test when the API only returns a thumbnail image. MediaFire remains a direct-page extraction test and must be evaluated separately.

For every provider response, the harness checks HTTP success and JSON parsing, extracts a candidate HTTPS media URL, then verifies the returned URL with a bounded HEAD request or a bounded ranged GET. The GET fallback is required because some CDNs reject HEAD. A response that resolves to HTML is rejected. Provider latency and the exact failure are recorded.

A URL being returned is not proof of a valid media file or successful WhatsApp delivery. Final release validation must also check actual byte size, supported media format, 18 MB bot delivery ceiling, and a real WhatsApp send in a controlled test chat.

## Live test results — 2 December 2026
Initial expanded provider smoke run: [GitHub Actions run #46835988638](https://github.com/dbrandforge/MEGA-MD/actions/runs/46835988638). The additional Instagram/Facebook route batch is recorded in the latest Actions run linked from PR #312.

- QasimDev Loaderto YouTube MP3 and MP4: both returned HTTP 500, `Failed to download`.
- QasimDev SDK-documented TikTok route: HTTP 500, `Failed to download TikTok video`.
- QasimDev Spotify route: HTTP 503; provider's error payload reported an upstream HTTP 400.
- SiputZX TikTok route: API returned a candidate URL, but the URL served `text/html` rather than media; rejected.
- SiputZX Spotify route: HTTP 503, `All nodes failed`.
- SiputZX SaveFrom YouTube: media retrieval failed after approximately 31.6 seconds.

The first pass of the expanded matrix verified that QasimDev's SDK Twitter/X endpoint returned a 3.63 MB MP4 on HEAD, but the harness was then tightened to require an actual ranged GET after HEAD. That result is now confirmed by the stricter check: QasimDev Twitter/X passed a ranged GET as `video/mp4` (HTTP 206; one byte intentionally requested) and its preceding HEAD reported a 3,625,230-byte file, about 3.46 MiB. This is a verified provider candidate for the tested X post, but it still needs repeatability, alternate-post, and WhatsApp-delivery checks before release qualification. QasimDev Instagram returned HTTP 500 (`Invalid response from server`); its YouTube and TikTok routes continued to fail. SiputZX Instagram routes returned HTTP 429/503 or HTML; its X route resolved to a JPEG image rather than video; its legacy Instagram `igdl` route returned 404; Facebook's test response resolved to a JPEG image rather than video. Akuari endpoints returned HTTP 200 with non-JSON responses. The existing LoL Human key embedded in the production plugins was rejected as not found on TikTok and YouTube probes; the harness now requires optional Actions secrets for that provider and will not embed the key. The current Discard X endpoint was not tested because no Actions secret was configured. The earlier Spotify and YouTube failures persist. These results apply to the tested public fixtures and time window; they do not prove every endpoint or every platform URL is permanently unavailable.

## Release gates
- No provider is promoted based only on a status page or a returned URL.
- No API key is committed to source; use repository Actions secrets/variables for non-public credentials.
- Normalize provider adapters and response validation before wiring into production commands.
- Preserve quotas, reservations, cooldowns, SSRF/DNS-rebinding protections, concurrency limits, and delivery-size checks from the existing media PR.
- No merge or Render deployment without explicit approval after test results are reviewed.

# Forge Guard Music and Social Media

## Music: Audius
- `.play <song or artist>` and `.song <song or artist>` search Audius.
- Only tracks explicitly marked downloadable by their uploader are offered.
- Search returns up to five choices; reply with `.play 1` or `.song 1` to retrieve a selection.
- Selections expire after five minutes. Tracks over 12 minutes or files over 18 MiB are rejected.
- Audius read-only search/download endpoints require no paid plan for basic use.
- No YouTube-to-MP3 extraction or random downloader fallback is used.

Official API documentation: https://docs.audius.co/api/

## YouTube: official links only
- `.video <search terms>` returns a YouTube search link, or official Data API results when `YOUTUBE_API_KEY` is configured.
- `.video <YouTube URL>` shares the link.
- YouTube audio/video extraction is disabled. Use YouTube Studio's authorized download workflow for content you control.

Official policies: https://www.youtube.com/t/terms and https://developers.google.com/youtube/terms/developer-policies-guide

## Social downloads: QasimDev X/Twitter
- The unified `.media <public X/Twitter URL> --rights` and `.twitter <public X/Twitter URL> --rights` routes use QasimDev for public X/Twitter images and videos.
- QasimDev is the only social provider enabled in this release because it passed full MP4 and JPEG retrieval tests. No Cobalt worker, Caddy ingress, OCI VM, or separate media-processing service is required.
- Existing platform-specific commands for Instagram, TikTok, Facebook and Snapchat are restored unchanged from `main`; this PR does not claim those providers are newly verified.
- Private, login-gated, DRM-protected or otherwise restricted media is not supported. The user must confirm ownership or permission with `--rights`.
- Every returned media URL passes public-host DNS validation, pinned HTTPS retrieval, redirect validation, media-type checks and an 18 MiB transfer ceiling.
- One file is delivered per request.

## Quotas and resource controls
- Ordinary users: 2 downloads per Africa/Lagos calendar day and 5 per Africa/Lagos calendar week.
- Two-minute cooldown between ordinary-user requests. Failed delivery releases the quota reservation; cooldown remains.
- The two protected root creator JIDs are exempt.
- MongoDB stores counters in `forge_media_download_quotas`; reservations are atomic and fail closed when MongoDB cannot verify them.
- One active request per user and one global media transfer across Audius and X/Twitter are enforced by the shared process-local media-job gate. This assumes one active Forge Guard production instance.
- No separate media worker or Caddy service is used.

## Environment
Optional QasimDev key override:

```env
QASIMDEV_API_KEY=your-qasimdev-api-key
```

The public `qasim-dev` key is the default when this variable is absent. Never commit provider keys.

Optional official YouTube Data API search:

```env
YOUTUBE_API_KEY=your-youtube-data-api-key
```

Audius basic read-only endpoints do not require an API key.

## Deployment boundary
- No separate media worker or paid host is needed.
- No Render environment variables, WhatsApp session, MongoDB production records or live service should be changed during PR validation.
- Before release, run the QasimDev protected-resolver smoke test and a controlled WhatsApp delivery test in a separate test chat.

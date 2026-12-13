import express from 'express';
import { createServer } from 'http';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import config from '../config.js';
import { textToAnonImage, getAnonymousImageFingerprint } from './anonImage.js';
import { isFeatureGroup } from './featureGroups.js';
import store from './lightweight_store.js';
import { isGameAllowed } from '../plugins/daylock.js';
import { createAnonymousSubmissionRecord, updateAnonymousSubmissionRecord, startAnonymousAuditBackupScheduler } from './anonymousAudit.js';

const packageInfo = {
    name: config.botName || 'Forge Bot',
    version: config.version || '6.1.0',
    description: config.description || 'WhatsApp Bot',
    author: config.author || 'Forge'
};

const app = express();
// Render terminates the public connection at one trusted proxy hop.
// Trusting only that hop avoids accepting arbitrary client-supplied X-Forwarded-For values.
app.set('trust proxy', 1);
const server = createServer(app);
const PORT = config.port || 5000;
startAnonymousAuditBackupScheduler();

// Low-overhead event-loop telemetry helps distinguish CPU/event-loop stalls
// from WhatsApp transport failures without adding another monitoring service.
const eventLoopDelay = monitorEventLoopDelay({ resolution: 20 });
eventLoopDelay.enable();

// Public anonymous submissions are rate-limited per group before image rendering.
const anonymousSubmissionWindows = new Map();
const ANON_RATE_LIMIT = 5;
const ANON_RATE_WINDOW_MS = 60_000;

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));


app.get('/', (req, res) => {
    const uptimeSeconds = Math.floor(process.uptime());
    const hours = Math.floor(uptimeSeconds / 3600);
    const minutes = Math.floor((uptimeSeconds % 3600) / 60);
    const seconds = uptimeSeconds % 60;
    res.send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${packageInfo.name}</title>
    <style>body{font-family:system-ui;background:#0f172a;color:#fff;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0}
    .c{background:#1e293b;padding:28px;border-radius:16px;text-align:center;max-width:360px}
    .ok{color:#25d366;font-weight:700}</style></head>
    <body><div class="c"><div class="ok">ONLINE</div><h1>${packageInfo.name}</h1>
    <p>Uptime ${hours}h ${minutes}m ${seconds}s</p></div></body></html>`);
});

app.get('/health', (req, res) => {
    const mem = process.memoryUsage();
    res.json({
        status: 'ok',
        uptime: Math.floor(process.uptime()),
        whatsappConnected: global.__forgeWhatsAppConnected === true,
        memory: {
            rssMb: Math.round(mem.rss / 1024 / 1024),
            heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
            heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
            externalMb: Math.round(mem.external / 1024 / 1024),
            arrayBuffersMb: Math.round(mem.arrayBuffers / 1024 / 1024)
        },
        eventLoopDelayMs: {
            p95: Number((eventLoopDelay.percentile(95) / 1e6).toFixed(1)),
            max: Number((eventLoopDelay.max / 1e6).toFixed(1))
        },
        version: packageInfo.version
    });
});

// Readiness is intentionally separate from /health: Render should restart a
// dead process, not repeatedly restart a live process during a WhatsApp reconnect.
app.get('/ready', (req, res) => {
    const connected = global.__forgeWhatsAppConnected === true;
    const memory = process.memoryUsage();
    const rssMb = Math.round(memory.rss / 1024 / 1024);
    const ready = connected && rssMb < 480;
    res.status(ready ? 200 : 503).json({
        status: ready ? 'ready' : 'not_ready',
        whatsappConnected: connected,
        memoryRssMb: rssMb,
        memoryLimitMb: 512
    });
});

async function getAnonymousAccess(chatId) {
    const state = await store.getSetting(chatId, 'anonymousState');
    if (state?.enabled !== true) return { ok: false, message: 'Anonymous Night is closed.' };
    const allowed = await isGameAllowed(chatId, 'anonymous');
    if (!allowed.ok) return { ok: false, message: allowed.msg || 'Anonymous Night is outside its scheduled window.' };
    return { ok: true };
}

/** Anonymous form — TEXT ONLY */
app.get('/anon/:groupId', async (req, res) => {
    const groupId = req.params.groupId;
    const chatId = groupId.includes('@') ? groupId : `${groupId}@g.us`;
    if (!isFeatureGroup(chatId)) return res.status(403).send('Anonymous Night is not available for this group.');
    try {
        const access = await getAnonymousAccess(chatId);
        if (!access.ok) return res.status(403).send('Anonymous Night is closed or outside its scheduled window. Please return when an admin opens it.');
    } catch {
        return res.status(503).send('Could not verify Anonymous Night status. Please try again later.');
    }
    res.set('Accept-CH', 'Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Mobile');
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Anonymous Night</title>
<style>
  body{margin:0;font-family:system-ui;background:#0f0f12;color:#f5f5f5;display:flex;justify-content:center;padding:24px}
  .box{width:100%;max-width:420px;background:#1a1a22;border-radius:16px;padding:20px;border:1px solid #2a2a35}
  h1{font-size:1.25rem;margin:0 0 8px}
  p{color:#aaa;font-size:0.9rem}
  textarea{width:100%;box-sizing:border-box;background:#111;border:1px solid #333;color:#fff;border-radius:10px;padding:12px;margin:8px 0;min-height:120px}
  button{width:100%;padding:14px;border:0;border-radius:10px;background:#e11d48;color:#fff;font-weight:700;font-size:1rem}
  .ok{color:#4ade80;display:none;margin-top:12px;text-align:center}
  .hint{font-size:0.8rem;color:#888}
</style>
</head>
<body>
<div class="box">
  <h1>🕵️ Anonymous Night</h1>
  <p>Type your confession / fantasy / secret. <b>No name</b> is shown. Text only — converted to image in the group.</p>
  <p class="hint">For security and serious abuse investigations, this service stores limited technical details such as IP address, browser and device information in a protected database for up to 365 days. These details are not posted to the group.</p>
  <form id="f">
    <textarea name="text" rows="6" maxlength="300" placeholder="Type your anonymous message..." required></textarea>
    <p class="hint"><span id="count">0</span>/300 characters. No photo upload.</p>
    <button type="submit">Send anonymously</button>
  </form>
  <div class="ok" id="ok">✅ Sent. Check the group.</div>
</div>
<script>
const gid = ${JSON.stringify(groupId)};
const textarea = document.querySelector('textarea[name="text"]');
const count = document.getElementById('count');
textarea.addEventListener('input', () => { count.textContent = textarea.value.length; });
document.getElementById('f').onsubmit = async (e) => {
  e.preventDefault();
  const text = String(new FormData(e.target).get('text') || '').trim();
  if (!text) return alert('Type a message');
  if (text.length > 300) return alert('Maximum 300 characters');
  const res = await fetch('/anon/' + gid + '/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text })
  });
  if (res.ok) {
    document.getElementById('ok').style.display = 'block';
    e.target.reset();
    count.textContent = '0';
  } else {
    const j = await res.json().catch(() => ({}));
    alert(j.error || 'Failed. Anonymous may be closed.');
  }
};
</script>
</body></html>`);
});

app.post('/anon/:groupId/submit', async (req, res) => {
    let submissionId = null;
    try {
        const groupId = req.params.groupId;
        const chatId = groupId.includes('@') ? groupId : `${groupId}@g.us`;
        if (!isFeatureGroup(chatId)) {
            return res.status(403).json({ error: 'Invalid group' });
        }

        const sock = global.__forgeSock;
        if (!sock) return res.status(503).json({ error: 'Bot offline' });

        // Fail closed: submissions require both an enabled state and a valid
        // scheduled-day/manual-lock/bypass decision.
        try {
            const access = await getAnonymousAccess(chatId);
            if (!access.ok) return res.status(403).json({ error: access.message });
        } catch {
            return res.status(503).json({ error: 'Could not verify Anonymous Night status' });
        }

        // Limit public submissions to protect the group and avoid repeated image work.
        const now = Date.now();
        const window = anonymousSubmissionWindows.get(chatId) || { startedAt: now, count: 0 };
        if (now - window.startedAt >= ANON_RATE_WINDOW_MS) {
            window.startedAt = now;
            window.count = 0;
        }
        if (window.count >= ANON_RATE_LIMIT) {
            return res.status(429).json({ error: 'Too many submissions. Please wait a minute and try again.' });
        }
        window.count += 1;
        anonymousSubmissionWindows.set(chatId, window);

        const rawText = String(req.body?.text || '').trim();
        if (!rawText) return res.status(400).json({ error: 'Empty message' });
        if (rawText.length > 300) {
            return res.status(413).json({ error: 'Maximum 300 characters' });
        }

        // Persist the forensic record before rendering or sending anything.
        // If MongoDB/encryption is unavailable, fail closed rather than post an untracked message.
        const auditRecord = await createAnonymousSubmissionRecord({ req, groupId: chatId, text: rawText });
        submissionId = auditRecord.submissionId;

        const imageBuffer = await textToAnonImage(rawText);
        try {
            const imageFingerprint = await getAnonymousImageFingerprint(imageBuffer);
            await updateAnonymousSubmissionRecord(submissionId, { imageFingerprint });
        } catch (fingerprintError) {
            console.error('Anon image fingerprint failed:', String(fingerprintError?.message || 'unknown').slice(0, 180));
        }

        // Tag everyone
        let mentions = [];
        try {
            const meta = await sock.groupMetadata(chatId);
            mentions = (meta.participants || []).map(p => p.id);
        } catch {}

        const sentMessage = await sock.sendMessage(chatId, {
            image: imageBuffer,
            caption: '🕵️ *Anonymous Night*\n@all',
            mentions
        });

        try {
            await updateAnonymousSubmissionRecord(submissionId, {
                status: 'sent',
                whatsappMessageId: sentMessage?.key?.id || ''
            });
        } catch (auditError) {
            // WhatsApp send already succeeded; leave the initial record intact.
            console.error('Anon audit finalization failed:', String(auditError?.message || 'unknown').slice(0, 180));
        }
        res.json({ ok: true });
    } catch (e) {
        if (submissionId) {
            try { await updateAnonymousSubmissionRecord(submissionId, { status: 'failed' }); } catch {}
        }
        console.error('Anon submit error:', String(e?.message || 'unknown').slice(0, 180));
        res.status(500).json({ error: 'Server error' });
    }
});

export { app, server, PORT, getAnonymousAccess };

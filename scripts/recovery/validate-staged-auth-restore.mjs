import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import mongoose from 'mongoose';

const uri = process.env.MONGO_URL;
if (!uri) throw new Error('Missing required GitHub Actions secret: MONGO_URL');

const collectionName = 'baileys_session_files_staging_20261202_original';
const manifestFilename = '__snapshot_manifest__.json';
const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');
const safeFilename = name =>
  typeof name === 'string' &&
  name.length > 0 &&
  name === path.basename(name) &&
  name.endsWith('.json') &&
  name !== manifestFilename;

function validAuthJson(content, filename) {
  if (typeof content !== 'string' || !content.trim()) return false;
  try {
    const value = JSON.parse(content);
    if (value && typeof value === 'object') return true;
    return typeof value === 'string' && filename.startsWith('lid-mapping-');
  } catch {
    return false;
  }
}

function validCredentials(content) {
  try {
    const creds = JSON.parse(content);
    return creds?.registered === true &&
      Boolean(creds.noiseKey) &&
      Boolean(creds.signedIdentityKey) &&
      Boolean(creds.signedPreKey);
  } catch {
    return false;
  }
}

let tempDir;
try {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000,
    readPreference: 'secondaryPreferred'
  });

  const collection = mongoose.connection.db.collection(collectionName);
  const cursor = collection.find(
    {},
    { projection: { _id: 0, filename: 1, content: 1 } }
  ).batchSize(200);

  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forgeguard-auth-restore-'));
  const seen = new Set();
  const manifestHashes = new Map();
  let manifestCount = 0;
  let manifestContent = null;
  let total = 0;
  let sessions = 0;
  let senderKeys = 0;
  let preKeys = 0;
  let credentials = null;

  for await (const doc of cursor) {
    if (doc.filename === manifestFilename) {
      manifestCount++;
      if (manifestCount !== 1 || typeof doc.content !== 'string') {
        throw new Error('Snapshot manifest is missing, duplicated, or malformed');
      }
      manifestContent = doc.content;
      let manifest;
      try {
        manifest = JSON.parse(doc.content);
      } catch {
        throw new Error('Snapshot manifest is not valid JSON');
      }
      if (manifest?.version !== 1 || !Array.isArray(manifest.files)) {
        throw new Error('Snapshot manifest has an unsupported structure');
      }
      for (const entry of manifest.files) {
        if (!safeFilename(entry?.filename) ||
            typeof entry.hash !== 'string' ||
            !/^[a-f0-9]{64}$/.test(entry.hash) ||
            manifestHashes.has(entry.filename)) {
          throw new Error('Snapshot manifest contains an invalid or duplicate file entry');
        }
        manifestHashes.set(entry.filename, entry.hash);
      }
      continue;
    }

    if (!safeFilename(doc.filename) || typeof doc.content !== 'string') {
      throw new Error('Snapshot contains an unsafe filename or non-string content');
    }
    if (seen.has(doc.filename)) throw new Error('Snapshot contains duplicate filenames');

    const expectedHash = manifestHashes.get(doc.filename);
    if (!expectedHash) throw new Error('Snapshot file is missing from the manifest');
    if (sha256(doc.content) !== expectedHash) {
      throw new Error('Source file SHA-256 does not match the snapshot manifest');
    }
    if (!validAuthJson(doc.content, doc.filename)) {
      throw new Error('Snapshot contains malformed auth JSON');
    }

    if (doc.filename === 'creds.json') {
      if (!validCredentials(doc.content)) {
        throw new Error('Credentials are not registered/valid');
      }
      credentials = true;
    }
    if (doc.filename.startsWith('session-')) sessions++;
    if (doc.filename.startsWith('sender-key-')) senderKeys++;
    if (doc.filename.startsWith('pre-key-')) preKeys++;

    await fs.writeFile(path.join(tempDir, doc.filename), doc.content, {
      mode: 0o600,
      flag: 'wx'
    });
    seen.add(doc.filename);
    total++;
  }

  if (manifestCount !== 1) throw new Error('Snapshot manifest was not found');
  if (!credentials) throw new Error('Snapshot has no valid registered creds.json');
  if (sessions < 1 || senderKeys < 1) {
    throw new Error(`Signal inventory incomplete: sessions=${sessions}, senderKeys=${senderKeys}`);
  }
  if (seen.size !== manifestHashes.size) {
    throw new Error(`Manifest/file inventory mismatch: manifest=${manifestHashes.size}, reconstructed=${seen.size}`);
  }
  for (const filename of manifestHashes.keys()) {
    if (!seen.has(filename)) throw new Error('Manifest references a file absent from the snapshot');
  }

  let diskHashChecks = 0;
  for (const [filename, expectedHash] of manifestHashes) {
    const disk = await fs.readFile(path.join(tempDir, filename), 'utf8');
    if (!validAuthJson(disk, filename)) {
      throw new Error('Reconstructed file failed JSON validation');
    }
    if (sha256(disk) !== expectedHash) {
      throw new Error('Reconstructed file SHA-256 does not match the snapshot manifest');
    }
    diskHashChecks++;
  }

  // The production default namespace is the un-suffixed collection. Verify it
  // against the same immutable staging manifest before any controlled cutover.
  const productionCollection = mongoose.connection.db.collection('baileys_session_files');
  const productionCursor = productionCollection.find(
    {},
    { projection: { _id: 0, filename: 1, content: 1 } }
  ).batchSize(200);
  const productionSeen = new Set();
  let productionManifestCount = 0;
  let productionSourceSha256Checks = 0;
  let productionSessions = 0;
  let productionSenderKeys = 0;
  let productionCredentials = false;

  for await (const doc of productionCursor) {
    if (doc.filename === manifestFilename) {
      productionManifestCount++;
      if (productionManifestCount !== 1 || doc.content !== manifestContent) {
        throw new Error('Production source manifest differs from the validated staging manifest');
      }
      continue;
    }
    if (!safeFilename(doc.filename) || typeof doc.content !== 'string' ||
        productionSeen.has(doc.filename)) {
      throw new Error('Production source contains an unsafe, duplicated, or invalid file');
    }
    const expectedHash = manifestHashes.get(doc.filename);
    if (!expectedHash || sha256(doc.content) !== expectedHash) {
      throw new Error('Production source file SHA-256 does not match the staging manifest');
    }
    if (!validAuthJson(doc.content, doc.filename)) {
      throw new Error('Production source contains malformed auth JSON');
    }
    if (doc.filename === 'creds.json') {
      if (!validCredentials(doc.content)) {
        throw new Error('Production source credentials are not registered/valid');
      }
      productionCredentials = true;
    }
    if (doc.filename.startsWith('session-')) productionSessions++;
    if (doc.filename.startsWith('sender-key-')) productionSenderKeys++;
    productionSeen.add(doc.filename);
    productionSourceSha256Checks++;
  }

  if (productionManifestCount !== 1 || !productionCredentials ||
      productionSeen.size !== manifestHashes.size ||
      productionSourceSha256Checks !== manifestHashes.size ||
      productionSessions < 1 || productionSenderKeys < 1) {
    throw new Error('Production source inventory does not exactly match the validated staging snapshot');
  }
  for (const filename of manifestHashes.keys()) {
    if (!productionSeen.has(filename)) {
      throw new Error('Production source is missing a file listed in the staging manifest');
    }
  }

  console.log(JSON.stringify({
    result: 'PASS',
    mode: 'read-only Mongo source; disposable local filesystem reconstruction',
    collection: collectionName,
    filesReconstructed: total,
    manifestEntries: manifestHashes.size,
    sourceSha256Checks: total,
    diskSha256Checks: diskHashChecks,
    productionSourceCollection: 'baileys_session_files',
    productionSourceSha256Checks,
    productionSourceManifestMatch: true,
    productionSourceInventory: { sessions: productionSessions, senderKeys: productionSenderKeys },
    credentialsRegistered: true,
    sessions,
    senderKeys,
    preKeys,
    diskJsonValidation: 'PASS',
    mongoMutations: 0,
    authContentsLogged: false
  }, null, 2));
} finally {
  if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
  await mongoose.disconnect().catch(() => {});
}

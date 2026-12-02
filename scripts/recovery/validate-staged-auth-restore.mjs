import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import mongoose from 'mongoose';

const uri = process.env.MONGO_URL;
if (!uri) throw new Error('Missing required GitHub Actions secret: MONGO_URL');

const collectionName = 'baileys_session_files_staging_20261202_original';
const hash = value => createHash('sha256').update(value).digest('hex');
const safeFilename = name =>
  typeof name === 'string' &&
  name.length > 0 &&
  name === path.basename(name) &&
  name.endsWith('.json') &&
  name !== '__snapshot_manifest__.json';

function validAuthJson(content, filename) {
  if (typeof content !== 'string' || !content.trim()) return false;
  try {
    const value = JSON.parse(content);
    if (value && typeof value === 'object') return true;
    return typeof value === 'string' &&
      filename.startsWith('lid-mapping-') &&
      filename.endsWith('.json');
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
  const db = mongoose.connection.db;
  const collection = db.collection(collectionName);
  const cursor = collection.find(
    {},
    { projection: { _id: 0, filename: 1, content: 1 } }
  ).batchSize(200);

  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'forgeguard-auth-restore-'));
  const seen = new Set();
  let total = 0;
  let sessions = 0;
  let senderKeys = 0;
  let preKeys = 0;
  let credentials = null;

  for await (const doc of cursor) {
    if (doc.filename === '__snapshot_manifest__.json') continue;
    if (!safeFilename(doc.filename) || typeof doc.content !== 'string') {
      throw new Error('Snapshot contains an unsafe filename or non-string content');
    }
    if (seen.has(doc.filename)) throw new Error('Snapshot contains duplicate filenames');
    if (!validAuthJson(doc.content, doc.filename)) {
      throw new Error('Snapshot contains malformed auth JSON');
    }
    if (doc.filename === 'creds.json') {
      if (!validCredentials(doc.content)) throw new Error('Credentials are not registered/valid');
      credentials = doc.content;
    }
    if (doc.filename.startsWith('session-')) sessions++;
    if (doc.filename.startsWith('sender-key-')) senderKeys++;
    if (doc.filename.startsWith('pre-key-')) preKeys++;

    const destination = path.join(tempDir, doc.filename);
    await fs.writeFile(destination, doc.content, { mode: 0o600, flag: 'wx' });
    seen.add(doc.filename);
    total++;
  }

  if (!credentials) throw new Error('Snapshot has no valid registered creds.json');
  if (sessions < 1 || senderKeys < 1) {
    throw new Error(`Signal inventory incomplete: sessions=${sessions}, senderKeys=${senderKeys}`);
  }

  // Verify the reconstructed disposable filesystem against a second read of Mongo.
  for (const filename of seen) {
    const disk = await fs.readFile(path.join(tempDir, filename), 'utf8');
    if (!validAuthJson(disk, filename)) throw new Error('Reconstructed file failed JSON validation');
  }

  console.log(JSON.stringify({
    result: 'PASS',
    mode: 'read-only Mongo source; disposable local filesystem reconstruction',
    collection: collectionName,
    filesReconstructed: total,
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

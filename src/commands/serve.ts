import fs from 'node:fs';
import path from 'node:path';
import { NcryptSigner } from '../nip46/index.js';
import { getBundleDir, readMeta, readNip44 } from '../bundle/index.js';
import { npubToHex, findRecipientLabel } from '../utils.js';

const TMPFS_BASE = '/dev/shm/ncrypt';

export interface ServeOptions {
  name: string;
  ttl?: number;   // seconds, default 60
  signer: NcryptSigner;
  cwd?: string;
}

/** Decrypt and serve plaintext on tmpfs with auto-delete */
export async function serveCommand(opts: ServeOptions): Promise<string> {
  const cwd = opts.cwd ?? process.cwd();
  const ttl = opts.ttl ?? 60;
  const bundleDir = getBundleDir(opts.name, cwd);
  const meta = readMeta(bundleDir);
  const myPubkey = await opts.signer.getPublicKey();

  // Verify I'm a recipient
  const myLabel = findRecipientLabel(meta.recipients, myPubkey);
  if (!myLabel) {
    throw new Error('You are not a recipient of this document.');
  }

  const recipientInfo = meta.recipients[myLabel];
  const addedByHex = npubToHex(recipientInfo.added_by);

  console.log(`Decrypting ${meta.filename} for serving...`);

  // Decrypt
  const ciphertext = readNip44(bundleDir, myPubkey);
  const plaintext = await opts.signer.nip44Decrypt(addedByHex, ciphertext);
  const fileContent = Buffer.from(plaintext, 'base64');

  // Write to tmpfs
  const serveDir = path.join(TMPFS_BASE, opts.name);
  fs.mkdirSync(serveDir, { recursive: true });
  const servePath = path.join(serveDir, meta.filename);
  fs.writeFileSync(servePath, fileContent);

  console.log(`Serving at: ${servePath}`);
  console.log(`Auto-delete in ${ttl} seconds.`);

  // Schedule cleanup
  const cleanup = () => {
    try {
      if (fs.existsSync(servePath)) fs.unlinkSync(servePath);
      if (fs.existsSync(serveDir)) fs.rmSync(serveDir, { recursive: true });
      console.log(`Cleaned up ${servePath}`);
    } catch {
      // Ignore cleanup errors
    }
  };

  const timer = setTimeout(cleanup, ttl * 1000);

  // Also cleanup on process exit
  const exitHandler = () => {
    cleanup();
    process.exit();
  };
  process.on('SIGINT', exitHandler);
  process.on('SIGTERM', exitHandler);

  // Keep process alive until TTL expires
  await new Promise<void>(resolve => {
    setTimeout(() => {
      cleanup();
      process.removeListener('SIGINT', exitHandler);
      process.removeListener('SIGTERM', exitHandler);
      resolve();
    }, ttl * 1000);
    // Clear the first timer since this one handles cleanup
    clearTimeout(timer);
  });

  return servePath;
}

/** Serve to tmpfs without blocking — for programmatic use */
export function serveToTmpfs(
  name: string,
  filename: string,
  content: Buffer,
  ttl: number = 60,
): string {
  const serveDir = path.join(TMPFS_BASE, name);
  fs.mkdirSync(serveDir, { recursive: true });
  const servePath = path.join(serveDir, filename);
  fs.writeFileSync(servePath, content);

  setTimeout(() => {
    try {
      if (fs.existsSync(servePath)) fs.unlinkSync(servePath);
      if (fs.existsSync(serveDir)) fs.rmSync(serveDir, { recursive: true });
    } catch {
      // Ignore
    }
  }, ttl * 1000);

  return servePath;
}

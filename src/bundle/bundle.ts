import fs from 'node:fs';
import path from 'node:path';
import { MetaYaml, RecipientInfo, readMeta, writeMeta, createMeta } from './meta.js';
import { pubkeyLabel, hexToNpub } from '../utils.js';

const NCRYPT_DIR = '.ncrypt';

/** Get the .ncrypt directory path for the current working directory */
export function getNcryptDir(cwd: string = process.cwd()): string {
  return path.join(cwd, NCRYPT_DIR);
}

/** Get the bundle directory for a named document */
export function getBundleDir(name: string, cwd: string = process.cwd()): string {
  return path.join(getNcryptDir(cwd), name);
}

/** Check if .ncrypt/ directory exists */
export function ncryptDirExists(cwd: string = process.cwd()): boolean {
  return fs.existsSync(getNcryptDir(cwd));
}

/** Create the .ncrypt/ directory */
export function ensureNcryptDir(cwd: string = process.cwd()): string {
  const dir = getNcryptDir(cwd);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Create a new bundle for an encrypted document */
export function createBundle(opts: {
  name: string;
  filename: string;
  createdBy: string;
  description?: string;
  cwd?: string;
}): string {
  const bundleDir = getBundleDir(opts.name, opts.cwd);
  fs.mkdirSync(bundleDir, { recursive: true });

  const meta = createMeta({
    createdBy: hexToNpub(opts.createdBy),
    filename: opts.filename,
    description: opts.description,
    recipients: {},
  });
  writeMeta(bundleDir, meta);
  return bundleDir;
}

/** Write an encrypted .nip44 file for a recipient */
export function writeNip44(bundleDir: string, recipientHex: string, ciphertext: string): void {
  const label = pubkeyLabel(recipientHex);
  const filePath = path.join(bundleDir, `${label}.nip44`);
  fs.writeFileSync(filePath, ciphertext, 'utf-8');
}

/** Read an encrypted .nip44 file for a recipient */
export function readNip44(bundleDir: string, recipientHex: string): string {
  const label = pubkeyLabel(recipientHex);
  const filePath = path.join(bundleDir, `${label}.nip44`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`No encrypted copy found for ${label} in ${bundleDir}`);
  }
  return fs.readFileSync(filePath, 'utf-8');
}

/** Remove a recipient's .nip44 file */
export function removeNip44(bundleDir: string, recipientHex: string): void {
  const label = pubkeyLabel(recipientHex);
  const filePath = path.join(bundleDir, `${label}.nip44`);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

/** Add a recipient to the bundle's meta.yaml */
export function addRecipientToMeta(
  bundleDir: string,
  recipientHex: string,
  addedByHex: string,
): void {
  const meta = readMeta(bundleDir);
  const label = pubkeyLabel(recipientHex);
  meta.recipients[label] = {
    pubkey: hexToNpub(recipientHex),
    added_by: hexToNpub(addedByHex),
    added_at: new Date().toISOString(),
  };
  writeMeta(bundleDir, meta);
}

/** Remove a recipient from the bundle's meta.yaml */
export function removeRecipientFromMeta(bundleDir: string, recipientHex: string): void {
  const meta = readMeta(bundleDir);
  const label = pubkeyLabel(recipientHex);
  delete meta.recipients[label];
  writeMeta(bundleDir, meta);
}

/** List all bundles in the .ncrypt/ directory */
export function listBundles(cwd: string = process.cwd()): string[] {
  const ncryptDir = getNcryptDir(cwd);
  if (!fs.existsSync(ncryptDir)) return [];
  return fs.readdirSync(ncryptDir).filter(name => {
    const bundleDir = path.join(ncryptDir, name);
    return fs.statSync(bundleDir).isDirectory() &&
      fs.existsSync(path.join(bundleDir, 'meta.yaml'));
  });
}

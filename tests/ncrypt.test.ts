import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { createMockSigner } from '../src/nip46/signer.js';
import { NcryptConfig } from '../src/config.js';
import { npubToHex, hexToNpub, pubkeyLabel, findRecipientLabel } from '../src/utils.js';
import {
  createMeta,
  readMeta,
  writeMeta,
  MetaYaml,
} from '../src/bundle/meta.js';
import {
  ensureNcryptDir,
  getBundleDir,
  createBundle,
  writeNip44,
  readNip44,
  removeNip44,
  addRecipientToMeta,
  removeRecipientFromMeta,
  listBundles,
  ncryptDirExists,
} from '../src/bundle/bundle.js';
import { initCommand } from '../src/commands/init.js';
import { encryptCommand } from '../src/commands/encrypt.js';
import { decryptCommand } from '../src/commands/decrypt.js';
import { addCommand } from '../src/commands/add.js';
import { removeCommand } from '../src/commands/remove.js';
import { listCommand } from '../src/commands/list.js';

// --- Test helpers ---

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ncrypt-test-'));
}

function makeConfig(overrides?: Partial<NcryptConfig>): NcryptConfig {
  return {
    signer: { relay: 'wss://test', pubkey: 'npub1test', ...overrides?.signer },
    auto_commit: false,
    auto_push: false,
    ...overrides,
  };
}

// --- Utils tests ---

describe('utils', () => {
  it('converts npub to hex and back', () => {
    const sk = generateSecretKey();
    const hexPk = getPublicKey(sk);
    const npub = hexToNpub(hexPk);

    expect(npub).toMatch(/^npub1/);
    expect(npubToHex(npub)).toBe(hexPk);
  });

  it('passes through hex pubkeys', () => {
    const sk = generateSecretKey();
    const hexPk = getPublicKey(sk);
    expect(npubToHex(hexPk)).toBe(hexPk);
  });

  it('pubkeyLabel returns first 8 chars', () => {
    expect(pubkeyLabel('abcdef1234567890')).toBe('abcdef12');
  });

  it('findRecipientLabel finds by hex pubkey', () => {
    const sk = generateSecretKey();
    const hexPk = getPublicKey(sk);
    const npub = hexToNpub(hexPk);
    const label = pubkeyLabel(hexPk);
    const recipients = {
      [label]: { pubkey: npub, added_by: npub, added_at: '' },
    };
    expect(findRecipientLabel(recipients, hexPk)).toBe(label);
  });

  it('findRecipientLabel returns undefined when not found', () => {
    const sk = generateSecretKey();
    const otherHex = getPublicKey(sk);
    const otherNpub = hexToNpub(otherHex);
    const recipients = {
      [pubkeyLabel(otherHex)]: { pubkey: otherNpub, added_by: otherNpub, added_at: '' },
    };
    expect(findRecipientLabel(recipients, 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef')).toBeUndefined();
  });
});

// --- Mock signer tests ---

describe('mock signer', () => {
  it('returns correct public key', async () => {
    const sk = generateSecretKey();
    const expectedPk = getPublicKey(sk);
    const signer = createMockSigner(sk);
    expect(await signer.getPublicKey()).toBe(expectedPk);
  });

  it('encrypts and decrypts with same signer (self-encryption)', async () => {
    const signer = createMockSigner();
    const myPk = await signer.getPublicKey();

    const plaintext = 'Hello, world!';
    const ciphertext = await signer.nip44Encrypt(myPk, plaintext);
    expect(ciphertext).not.toBe(plaintext);

    const decrypted = await signer.nip44Decrypt(myPk, ciphertext);
    expect(decrypted).toBe(plaintext);
  });

  it('encrypts for another and they can decrypt', async () => {
    const skA = generateSecretKey();
    const skB = generateSecretKey();
    const signerA = createMockSigner(skA);
    const signerB = createMockSigner(skB);
    const pkA = await signerA.getPublicKey();
    const pkB = await signerB.getPublicKey();

    const plaintext = 'Secret message';
    // A encrypts for B
    const ciphertext = await signerA.nip44Encrypt(pkB, plaintext);
    // B decrypts, using A's pubkey as peer
    const decrypted = await signerB.nip44Decrypt(pkA, ciphertext);
    expect(decrypted).toBe(plaintext);
  });
});

// --- Bundle format tests ---

describe('bundle', () => {
  let cwd: string;

  beforeEach(() => {
    cwd = tmpDir();
  });

  afterEach(() => {
    fs.rmSync(cwd, { recursive: true, force: true });
  });

  it('creates .ncrypt directory', () => {
    expect(ncryptDirExists(cwd)).toBe(false);
    ensureNcryptDir(cwd);
    expect(ncryptDirExists(cwd)).toBe(true);
  });

  it('creates a bundle with meta.yaml', () => {
    const bundleDir = createBundle({
      name: 'test-doc',
      filename: 'test.pdf',
      createdBy: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
      description: 'Test document',
      cwd,
    });

    expect(fs.existsSync(bundleDir)).toBe(true);
    const meta = readMeta(bundleDir);
    expect(meta.version).toBe(1);
    expect(meta.filename).toBe('test.pdf');
    expect(meta.description).toBe('Test document');
  });

  it('writes and reads .nip44 files', () => {
    const bundleDir = createBundle({ name: 'doc', filename: 'x.txt', createdBy: 'aa'.repeat(32), cwd });
    const recipHex = 'bb'.repeat(32);

    writeNip44(bundleDir, recipHex, 'encrypted-data');
    const data = readNip44(bundleDir, recipHex);
    expect(data).toBe('encrypted-data');
  });

  it('adds and removes recipients from meta.yaml', () => {
    const creatorHex = 'aa'.repeat(32);
    const recipHex = 'bb'.repeat(32);
    const bundleDir = createBundle({ name: 'doc', filename: 'x.txt', createdBy: creatorHex, cwd });

    addRecipientToMeta(bundleDir, recipHex, creatorHex);
    let meta = readMeta(bundleDir);
    const label = pubkeyLabel(recipHex);
    expect(meta.recipients[label]).toBeDefined();
    expect(meta.recipients[label].pubkey).toBe(hexToNpub(recipHex));

    removeRecipientFromMeta(bundleDir, recipHex);
    meta = readMeta(bundleDir);
    expect(meta.recipients[label]).toBeUndefined();
  });

  it('removes .nip44 files', () => {
    const bundleDir = createBundle({ name: 'doc', filename: 'x.txt', createdBy: 'aa'.repeat(32), cwd });
    const recipHex = 'cc'.repeat(32);
    writeNip44(bundleDir, recipHex, 'data');

    expect(fs.existsSync(path.join(bundleDir, `${pubkeyLabel(recipHex)}.nip44`))).toBe(true);
    removeNip44(bundleDir, recipHex);
    expect(fs.existsSync(path.join(bundleDir, `${pubkeyLabel(recipHex)}.nip44`))).toBe(false);
  });

  it('lists bundles', () => {
    createBundle({ name: 'doc1', filename: 'a.txt', createdBy: 'aa'.repeat(32), cwd });
    createBundle({ name: 'doc2', filename: 'b.txt', createdBy: 'aa'.repeat(32), cwd });
    const bundles = listBundles(cwd);
    expect(bundles).toContain('doc1');
    expect(bundles).toContain('doc2');
  });
});

// --- Command tests ---

describe('init command', () => {
  let cwd: string;
  const origCwd = process.cwd;

  beforeEach(() => {
    cwd = tmpDir();
    process.cwd = () => cwd;
  });

  afterEach(() => {
    process.cwd = origCwd;
    fs.rmSync(cwd, { recursive: true, force: true });
  });

  it('creates .ncrypt directory and updates .gitignore', async () => {
    await initCommand(cwd);
    expect(fs.existsSync(path.join(cwd, '.ncrypt'))).toBe(true);
    const gitignore = fs.readFileSync(path.join(cwd, '.gitignore'), 'utf-8');
    expect(gitignore).toContain('ncrypt');
  });

  it('is idempotent', async () => {
    await initCommand(cwd);
    await initCommand(cwd);  // should not throw
    expect(fs.existsSync(path.join(cwd, '.ncrypt'))).toBe(true);
  });
});

describe('encrypt + decrypt commands', () => {
  let cwd: string;

  beforeEach(() => {
    cwd = tmpDir();
    // Initialize git repo for the commands
    fs.mkdirSync(path.join(cwd, '.git'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(cwd, { recursive: true, force: true });
  });

  it('encrypts a file and decrypts it back', async () => {
    const sk = generateSecretKey();
    const signer = createMockSigner(sk);
    const myPk = await signer.getPublicKey();
    const config = makeConfig();

    // Create a test file
    const testContent = 'Hello, encrypted world!';
    fs.writeFileSync(path.join(cwd, 'secret.txt'), testContent);

    // Encrypt
    await encryptCommand({
      file: 'secret.txt',
      recipients: [hexToNpub(myPk)],
      description: 'Test encryption',
      signer,
      config,
      cwd,
    });

    // Verify bundle was created
    expect(fs.existsSync(path.join(cwd, '.ncrypt', 'secret', 'meta.yaml'))).toBe(true);
    const label = pubkeyLabel(myPk);
    expect(fs.existsSync(path.join(cwd, '.ncrypt', 'secret', `${label}.nip44`))).toBe(true);

    // Verify .gitignore was updated
    const gitignore = fs.readFileSync(path.join(cwd, '.gitignore'), 'utf-8');
    expect(gitignore).toContain('secret.txt');

    // Decrypt
    const outputPath = await decryptCommand({
      name: 'secret',
      signer,
      cwd,
      output: path.join(cwd, 'decrypted.txt'),
    });

    const decrypted = fs.readFileSync(outputPath, 'utf-8');
    expect(decrypted).toBe(testContent);
  });

  it('encrypts for multiple recipients', async () => {
    const skA = generateSecretKey();
    const skB = generateSecretKey();
    const signerA = createMockSigner(skA);
    const signerB = createMockSigner(skB);
    const pkA = await signerA.getPublicKey();
    const pkB = await signerB.getPublicKey();
    const config = makeConfig();

    const testContent = 'Multi-recipient secret';
    fs.writeFileSync(path.join(cwd, 'multi.txt'), testContent);

    // A encrypts for both A and B
    await encryptCommand({
      file: 'multi.txt',
      recipients: [hexToNpub(pkA), hexToNpub(pkB)],
      signer: signerA,
      config,
      cwd,
    });

    // A can decrypt
    const outA = await decryptCommand({
      name: 'multi',
      signer: signerA,
      cwd,
      output: path.join(cwd, 'decrypted-a.txt'),
    });
    expect(fs.readFileSync(outA, 'utf-8')).toBe(testContent);

    // B can decrypt (peer is A who encrypted)
    const outB = await decryptCommand({
      name: 'multi',
      signer: signerB,
      cwd,
      output: path.join(cwd, 'decrypted-b.txt'),
    });
    expect(fs.readFileSync(outB, 'utf-8')).toBe(testContent);
  });

  it('handles binary files', async () => {
    const signer = createMockSigner();
    const myPk = await signer.getPublicKey();
    const config = makeConfig();

    // Create a binary file
    const binaryContent = Buffer.from([0x00, 0x01, 0xFF, 0xFE, 0x89, 0x50, 0x4E, 0x47]);
    fs.writeFileSync(path.join(cwd, 'binary.bin'), binaryContent);

    await encryptCommand({
      file: 'binary.bin',
      recipients: [hexToNpub(myPk)],
      signer,
      config,
      cwd,
    });

    const outputPath = await decryptCommand({
      name: 'binary',
      signer,
      cwd,
      output: path.join(cwd, 'decrypted.bin'),
    });

    const decrypted = fs.readFileSync(outputPath);
    expect(Buffer.compare(decrypted, binaryContent)).toBe(0);
  });
});

describe('add command', () => {
  let cwd: string;

  beforeEach(() => {
    cwd = tmpDir();
    fs.mkdirSync(path.join(cwd, '.git'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(cwd, { recursive: true, force: true });
  });

  it('adds a new recipient who can then decrypt', async () => {
    const skA = generateSecretKey();
    const skB = generateSecretKey();
    const signerA = createMockSigner(skA);
    const signerB = createMockSigner(skB);
    const pkA = await signerA.getPublicKey();
    const pkB = await signerB.getPublicKey();
    const config = makeConfig();

    const testContent = 'Secret to share';
    fs.writeFileSync(path.join(cwd, 'share.txt'), testContent);

    // A encrypts for self only
    await encryptCommand({
      file: 'share.txt',
      recipients: [hexToNpub(pkA)],
      signer: signerA,
      config,
      cwd,
    });

    // A adds B
    await addCommand({
      name: 'share',
      recipient: hexToNpub(pkB),
      signer: signerA,
      config,
      cwd,
    });

    // Verify B is in meta.yaml
    const meta = readMeta(getBundleDir('share', cwd));
    expect(Object.keys(meta.recipients)).toHaveLength(2);

    // B can decrypt
    const outB = await decryptCommand({
      name: 'share',
      signer: signerB,
      cwd,
      output: path.join(cwd, 'decrypted-b.txt'),
    });
    expect(fs.readFileSync(outB, 'utf-8')).toBe(testContent);
  });
});

describe('remove command', () => {
  let cwd: string;

  beforeEach(() => {
    cwd = tmpDir();
    fs.mkdirSync(path.join(cwd, '.git'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(cwd, { recursive: true, force: true });
  });

  it('removes a recipient', async () => {
    const skA = generateSecretKey();
    const skB = generateSecretKey();
    const signerA = createMockSigner(skA);
    const pkA = await signerA.getPublicKey();
    const pkB = getPublicKey(skB);
    const config = makeConfig();

    fs.writeFileSync(path.join(cwd, 'doc.txt'), 'data');

    await encryptCommand({
      file: 'doc.txt',
      recipients: [hexToNpub(pkA), hexToNpub(pkB)],
      signer: signerA,
      config,
      cwd,
    });

    // Remove B
    await removeCommand({
      name: 'doc',
      recipient: hexToNpub(pkB),
      config,
      cwd,
    });

    const meta = readMeta(getBundleDir('doc', cwd));
    expect(Object.keys(meta.recipients)).toHaveLength(1);

    // B's .nip44 file should be gone
    const label = pubkeyLabel(pkB);
    expect(fs.existsSync(path.join(cwd, '.ncrypt', 'doc', `${label}.nip44`))).toBe(false);
  });
});

describe('list command', () => {
  let cwd: string;
  const origCwd = process.cwd;

  beforeEach(() => {
    cwd = tmpDir();
    process.cwd = () => cwd;
    fs.mkdirSync(path.join(cwd, '.git'), { recursive: true });
  });

  afterEach(() => {
    process.cwd = origCwd;
    fs.rmSync(cwd, { recursive: true, force: true });
  });

  it('lists all documents', async () => {
    const signer = createMockSigner();
    const pk = await signer.getPublicKey();
    const config = makeConfig();

    fs.writeFileSync(path.join(cwd, 'a.txt'), 'aaa');
    fs.writeFileSync(path.join(cwd, 'b.txt'), 'bbb');

    await encryptCommand({ file: 'a.txt', recipients: [hexToNpub(pk)], signer, config, cwd });
    await encryptCommand({ file: 'b.txt', recipients: [hexToNpub(pk)], signer, config, cwd });

    // Should not throw
    await listCommand({ cwd });
    await listCommand({ name: 'a', cwd });
  });
});

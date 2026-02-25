import fs from 'node:fs';
import path from 'node:path';
import { NcryptSigner } from '../nip46/index.js';
import {
  ensureNcryptDir,
  getBundleDir,
  createBundle,
  writeNip44,
  addRecipientToMeta,
} from '../bundle/index.js';
import { GitManager } from '../git/index.js';
import { NcryptConfig } from '../config.js';
import { npubToHex, hexToNpub } from '../utils.js';

export interface EncryptOptions {
  file: string;
  recipients: string[];  // npub or hex pubkeys
  description?: string;
  signer: NcryptSigner;
  config: NcryptConfig;
  cwd?: string;
}

/** Encrypt a file for one or more recipients via NIP-46 */
export async function encryptCommand(opts: EncryptOptions): Promise<void> {
  const cwd = opts.cwd ?? process.cwd();
  const filePath = path.resolve(cwd, opts.file);

  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }

  // Read file and base64-encode for encryption
  const fileContent = fs.readFileSync(filePath);
  const plaintext = fileContent.toString('base64');

  const filename = path.basename(opts.file);
  const name = filename.replace(/\.[^.]+$/, '');  // strip extension for bundle name
  const myPubkey = await opts.signer.getPublicKey();

  ensureNcryptDir(cwd);
  const bundleDir = createBundle({
    name,
    filename,
    createdBy: myPubkey,
    description: opts.description,
    cwd,
  });

  console.log(`Encrypting ${filename}...`);

  // Convert all recipient npubs to hex
  const recipientHexKeys = opts.recipients.map(r => npubToHex(r));

  // Encrypt for each recipient
  for (const recipientHex of recipientHexKeys) {
    const label = recipientHex.slice(0, 8);
    console.log(`  Encrypting for ${hexToNpub(recipientHex).slice(0, 20)}... (${label})`);

    const ciphertext = await opts.signer.nip44Encrypt(recipientHex, plaintext);
    writeNip44(bundleDir, recipientHex, ciphertext);
    addRecipientToMeta(bundleDir, recipientHex, myPubkey);
  }

  // Add plaintext file to .gitignore
  addToGitignore(cwd, filename);

  // Git commit + push
  const git = new GitManager(cwd, opts.config);
  if (await git.isRepo()) {
    const ncryptRelative = path.relative(cwd, bundleDir);
    const gitignorePath = path.join(cwd, '.gitignore');
    const paths = [ncryptRelative, gitignorePath];
    await git.commitAndPush(
      `ncrypt: encrypt ${filename} for ${recipientHexKeys.length} recipient(s)`,
      paths,
    );
    console.log('Changes committed and pushed.');
  }

  console.log(`Done. Bundle created at .ncrypt/${name}/`);
}

function addToGitignore(cwd: string, filename: string): void {
  const gitignorePath = path.join(cwd, '.gitignore');
  let content = '';
  if (fs.existsSync(gitignorePath)) {
    content = fs.readFileSync(gitignorePath, 'utf-8');
  }
  if (!content.includes(filename)) {
    const suffix = content.endsWith('\n') || content === '' ? '' : '\n';
    fs.writeFileSync(gitignorePath, content + suffix + filename + '\n', 'utf-8');
  }
}

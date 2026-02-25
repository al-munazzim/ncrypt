import path from 'node:path';
import { NcryptSigner } from '../nip46/index.js';
import {
  getBundleDir,
  readMeta,
  readNip44,
  writeNip44,
  addRecipientToMeta,
} from '../bundle/index.js';
import { GitManager } from '../git/index.js';
import { NcryptConfig } from '../config.js';
import { npubToHex, hexToNpub, findRecipientLabel } from '../utils.js';

export interface AddOptions {
  name: string;
  recipient: string;  // npub or hex
  signer: NcryptSigner;
  config: NcryptConfig;
  cwd?: string;
}

/** Add a new recipient to an existing bundle */
export async function addCommand(opts: AddOptions): Promise<void> {
  const cwd = opts.cwd ?? process.cwd();
  const bundleDir = getBundleDir(opts.name, cwd);
  const meta = readMeta(bundleDir);
  const myPubkey = await opts.signer.getPublicKey();
  const newRecipientHex = npubToHex(opts.recipient);

  // Verify I'm a recipient
  const myLabel = findRecipientLabel(meta.recipients, myPubkey);
  if (!myLabel) {
    throw new Error('You are not a recipient of this document. Cannot add others.');
  }

  const recipientInfo = meta.recipients[myLabel];
  const addedByHex = npubToHex(recipientInfo.added_by);

  console.log(`Decrypting your copy of ${opts.name}...`);

  // Step 1: Decrypt my copy
  const ciphertext = readNip44(bundleDir, myPubkey);
  const plaintext = await opts.signer.nip44Decrypt(addedByHex, ciphertext);

  // Step 2: Re-encrypt for new recipient
  console.log(`Re-encrypting for ${hexToNpub(newRecipientHex).slice(0, 20)}...`);
  const newCiphertext = await opts.signer.nip44Encrypt(newRecipientHex, plaintext);

  // Step 3: Write new .nip44 file and update meta
  writeNip44(bundleDir, newRecipientHex, newCiphertext);
  addRecipientToMeta(bundleDir, newRecipientHex, myPubkey);

  // Step 4: Git commit + push
  const git = new GitManager(cwd, opts.config);
  if (await git.isRepo()) {
    const ncryptRelative = path.relative(cwd, bundleDir);
    await git.commitAndPush(
      `ncrypt: add recipient ${newRecipientHex.slice(0, 8)} to ${opts.name}`,
      [ncryptRelative],
    );
    console.log('Changes committed and pushed.');
  }

  console.log(`Added ${hexToNpub(newRecipientHex).slice(0, 20)}... to ${opts.name}.`);
}

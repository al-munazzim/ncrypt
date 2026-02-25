import fs from 'node:fs';
import path from 'node:path';
import { NcryptSigner } from '../nip46/index.js';
import { getBundleDir, readMeta, readNip44 } from '../bundle/index.js';
import { npubToHex, findRecipientLabel } from '../utils.js';

export interface DecryptOptions {
  name: string;
  signer: NcryptSigner;
  cwd?: string;
  output?: string;  // optional output path
}

/** Decrypt a document bundle via NIP-46 */
export async function decryptCommand(opts: DecryptOptions): Promise<string> {
  const cwd = opts.cwd ?? process.cwd();
  const bundleDir = getBundleDir(opts.name, cwd);
  const meta = readMeta(bundleDir);
  const myPubkey = await opts.signer.getPublicKey();

  // Find my entry in recipients
  const myLabel = findRecipientLabel(meta.recipients, myPubkey);
  if (!myLabel) {
    throw new Error('You are not a recipient of this document.');
  }

  const recipientInfo = meta.recipients[myLabel];
  const addedByHex = npubToHex(recipientInfo.added_by);

  console.log(`Decrypting ${meta.filename}...`);

  // Read my encrypted copy
  const ciphertext = readNip44(bundleDir, myPubkey);

  // Decrypt via NIP-46 — peer is whoever encrypted this copy for us
  const plaintext = await opts.signer.nip44Decrypt(addedByHex, ciphertext);

  // Decode from base64 back to binary
  const fileContent = Buffer.from(plaintext, 'base64');

  // Write to output path
  const outputPath = opts.output ?? path.join(cwd, meta.filename);
  fs.writeFileSync(outputPath, fileContent);

  console.log(`Decrypted to ${outputPath}`);
  return outputPath;
}

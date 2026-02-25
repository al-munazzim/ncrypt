import path from 'node:path';
import {
  getBundleDir,
  removeNip44,
  removeRecipientFromMeta,
} from '../bundle/index.js';
import { GitManager } from '../git/index.js';
import { NcryptConfig } from '../config.js';
import { npubToHex, hexToNpub } from '../utils.js';

export interface RemoveOptions {
  name: string;
  recipient: string;  // npub or hex
  config: NcryptConfig;
  cwd?: string;
}

/** Remove a recipient from a bundle */
export async function removeCommand(opts: RemoveOptions): Promise<void> {
  const cwd = opts.cwd ?? process.cwd();
  const bundleDir = getBundleDir(opts.name, cwd);
  const recipientHex = npubToHex(opts.recipient);

  console.log(`Removing ${hexToNpub(recipientHex).slice(0, 20)}... from ${opts.name}...`);

  // Remove .nip44 file and meta entry
  removeNip44(bundleDir, recipientHex);
  removeRecipientFromMeta(bundleDir, recipientHex);

  // Git commit + push
  const git = new GitManager(cwd, opts.config);
  if (await git.isRepo()) {
    const ncryptRelative = path.relative(cwd, bundleDir);
    await git.commitAndPush(
      `ncrypt: remove recipient ${recipientHex.slice(0, 8)} from ${opts.name}`,
      [ncryptRelative],
    );
    console.log('Changes committed and pushed.');
  }

  console.log(`Removed recipient from ${opts.name}.`);
}

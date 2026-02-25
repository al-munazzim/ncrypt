import { getBundleDir, readMeta, listBundles } from '../bundle/index.js';

export interface ListOptions {
  name?: string;
  cwd?: string;
}

/** List documents and their recipients */
export async function listCommand(opts: ListOptions): Promise<void> {
  const cwd = opts.cwd ?? process.cwd();

  if (opts.name) {
    // Show details for a specific document
    const bundleDir = getBundleDir(opts.name, cwd);
    const meta = readMeta(bundleDir);

    console.log(`Document: ${opts.name}`);
    console.log(`  Filename: ${meta.filename}`);
    console.log(`  Created by: ${meta.created_by}`);
    console.log(`  Created at: ${meta.created_at}`);
    if (meta.description) {
      console.log(`  Description: ${meta.description}`);
    }
    console.log(`  Recipients:`);

    for (const [label, info] of Object.entries(meta.recipients)) {
      console.log(`    ${label}: ${info.pubkey}`);
      console.log(`      Added by: ${info.added_by}`);
      console.log(`      Added at: ${info.added_at}`);
    }
  } else {
    // List all documents
    const names = listBundles(cwd);
    if (names.length === 0) {
      console.log('No encrypted documents found. Use `ncrypt encrypt` to encrypt a file.');
      return;
    }

    for (const name of names) {
      const bundleDir = getBundleDir(name, cwd);
      const meta = readMeta(bundleDir);
      const recipientCount = Object.keys(meta.recipients).length;
      console.log(`${name} — ${meta.filename} (${recipientCount} recipient(s))`);
    }
  }
}

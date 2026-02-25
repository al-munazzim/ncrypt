#!/usr/bin/env node

import { Command } from 'commander';
import { loadConfig } from './config.js';
import { createBunkerSigner, NcryptSigner } from './nip46/index.js';
import {
  initCommand,
  encryptCommand,
  decryptCommand,
  addCommand,
  removeCommand,
  listCommand,
  serveCommand,
  contactsCommand,
} from './commands/index.js';

const program = new Command();

program
  .name('ncrypt')
  .description('Cryptographic access control for documents using Nostr identity')
  .version('1.0.0');

program
  .command('init')
  .description('Create .ncrypt/ directory and update .gitignore')
  .action(async () => {
    await initCommand();
  });

program
  .command('encrypt <file>')
  .description('Encrypt a file for recipients via NIP-46')
  .requiredOption('--to <npubs...>', 'Recipient npub(s)')
  .option('--description <text>', 'Document description')
  .action(async (file: string, opts: { to: string[]; description?: string }) => {
    const config = loadConfig();
    const signer = await connectSigner(config);
    try {
      await encryptCommand({
        file,
        recipients: opts.to,
        description: opts.description,
        signer,
        config,
      });
    } finally {
      await signer.close();
    }
  });

program
  .command('decrypt <name>')
  .description('Decrypt a document bundle via NIP-46')
  .option('-o, --output <path>', 'Output file path')
  .action(async (name: string, opts: { output?: string }) => {
    const config = loadConfig();
    const signer = await connectSigner(config);
    try {
      await decryptCommand({ name, signer, output: opts.output });
    } finally {
      await signer.close();
    }
  });

program
  .command('add <name>')
  .description('Add a recipient to an existing encrypted bundle')
  .requiredOption('--to <npub>', 'New recipient npub')
  .action(async (name: string, opts: { to: string }) => {
    const config = loadConfig();
    const signer = await connectSigner(config);
    try {
      await addCommand({ name, recipient: opts.to, signer, config });
    } finally {
      await signer.close();
    }
  });

program
  .command('remove <name>')
  .description('Remove a recipient from a bundle')
  .requiredOption('--recipient <npub>', 'Recipient npub to remove')
  .action(async (name: string, opts: { recipient: string }) => {
    const config = loadConfig();
    await removeCommand({ name, recipient: opts.recipient, config });
  });

program
  .command('list [name]')
  .description('List encrypted documents and their recipients')
  .action(async (name?: string) => {
    await listCommand({ name });
  });

program
  .command('serve <name>')
  .description('Decrypt and serve plaintext on tmpfs with TTL auto-delete')
  .option('--ttl <seconds>', 'Time-to-live in seconds', '60')
  .action(async (name: string, opts: { ttl: string }) => {
    const config = loadConfig();
    const signer = await connectSigner(config);
    try {
      await serveCommand({ name, ttl: parseInt(opts.ttl, 10), signer });
    } finally {
      await signer.close();
    }
  });

program
  .command('contacts')
  .description('List known contacts')
  .action(async () => {
    await contactsCommand();
  });

async function connectSigner(config: ReturnType<typeof loadConfig>): Promise<NcryptSigner> {
  if (!config.signer.pubkey) {
    console.error('Error: No signer pubkey configured.');
    console.error('Set up ~/.ncrypt/config.yaml with your signer pubkey.');
    process.exit(1);
  }
  console.log('Connecting to signer...');
  const signer = await createBunkerSigner(config);
  console.log('Connected.');
  return signer;
}

program.parseAsync().catch((err: Error) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});

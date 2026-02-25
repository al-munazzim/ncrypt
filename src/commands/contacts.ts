import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parse as yamlParse } from 'yaml';

export interface Contact {
  name: string;
  pubkey: string;  // npub
}

function getContactsPath(): string {
  return path.join(os.homedir(), '.ncrypt', 'contacts.yaml');
}

/** List known contacts */
export async function contactsCommand(): Promise<void> {
  const contactsPath = getContactsPath();

  if (!fs.existsSync(contactsPath)) {
    console.log('No contacts file found.');
    console.log(`Create one at ${contactsPath} with format:`);
    console.log('');
    console.log('contacts:');
    console.log('  - name: Alice');
    console.log('    pubkey: npub1...');
    console.log('  - name: Bob');
    console.log('    pubkey: npub1...');
    return;
  }

  const raw = fs.readFileSync(contactsPath, 'utf-8');
  const data = yamlParse(raw) as { contacts?: Contact[] };

  if (!data.contacts || data.contacts.length === 0) {
    console.log('No contacts defined.');
    return;
  }

  console.log('Contacts:');
  for (const contact of data.contacts) {
    console.log(`  ${contact.name}: ${contact.pubkey}`);
  }
}

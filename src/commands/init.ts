import fs from 'node:fs';
import path from 'node:path';
import { ensureNcryptDir, getNcryptDir } from '../bundle/index.js';

/** Initialize .ncrypt/ directory and update .gitignore */
export async function initCommand(cwd: string = process.cwd()): Promise<void> {
  const ncryptDir = getNcryptDir(cwd);

  if (fs.existsSync(ncryptDir)) {
    console.log('.ncrypt/ directory already exists.');
    return;
  }

  ensureNcryptDir(cwd);
  console.log('Created .ncrypt/ directory.');

  // Ensure .gitignore has entries for plaintext files
  const gitignorePath = path.join(cwd, '.gitignore');
  const patterns = [
    '# ncrypt: plaintext files are never committed',
    '# Add your plaintext file patterns here after encrypting',
  ];

  let existing = '';
  if (fs.existsSync(gitignorePath)) {
    existing = fs.readFileSync(gitignorePath, 'utf-8');
  }

  const toAdd = patterns.filter(p => !existing.includes(p));
  if (toAdd.length > 0) {
    const content = existing.endsWith('\n') || existing === '' ? existing : existing + '\n';
    fs.writeFileSync(gitignorePath, content + '\n' + toAdd.join('\n') + '\n', 'utf-8');
    console.log('Updated .gitignore with ncrypt patterns.');
  }

  console.log('Initialized ncrypt. Use `ncrypt encrypt <file> --to <npub>` to encrypt files.');
}

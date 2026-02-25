import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parse as parseYaml } from 'yaml';

export interface NcryptConfig {
  signer: {
    relay: string;
    pubkey: string;   // npub or hex
    secret?: string;  // optional bunker secret
  };
  auto_commit: boolean;
  auto_push: boolean;
}

const DEFAULT_CONFIG: NcryptConfig = {
  signer: {
    relay: 'wss://relay.nsec.app',
    pubkey: '',
  },
  auto_commit: true,
  auto_push: true,
};

export function getConfigPath(): string {
  return path.join(os.homedir(), '.ncrypt', 'config.yaml');
}

export function loadConfig(): NcryptConfig {
  const configPath = getConfigPath();
  if (!fs.existsSync(configPath)) {
    return DEFAULT_CONFIG;
  }
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = parseYaml(raw) as Partial<NcryptConfig>;
  return {
    signer: {
      relay: parsed.signer?.relay ?? DEFAULT_CONFIG.signer.relay,
      pubkey: parsed.signer?.pubkey ?? DEFAULT_CONFIG.signer.pubkey,
      secret: parsed.signer?.secret,
    },
    auto_commit: parsed.auto_commit ?? DEFAULT_CONFIG.auto_commit,
    auto_push: parsed.auto_push ?? DEFAULT_CONFIG.auto_push,
  };
}

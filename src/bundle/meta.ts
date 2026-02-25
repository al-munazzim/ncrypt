import fs from 'node:fs';
import path from 'node:path';
import { stringify as yamlStringify, parse as yamlParse } from 'yaml';

export interface RecipientInfo {
  pubkey: string;     // npub or hex
  added_by: string;   // npub or hex
  added_at: string;   // ISO 8601
}

export interface MetaYaml {
  version: number;
  created_by: string;
  created_at: string;
  description: string;
  filename: string;
  recipients: Record<string, RecipientInfo>;
}

export function createMeta(opts: {
  createdBy: string;
  filename: string;
  description?: string;
  recipients: Record<string, RecipientInfo>;
}): MetaYaml {
  return {
    version: 1,
    created_by: opts.createdBy,
    created_at: new Date().toISOString(),
    description: opts.description ?? '',
    filename: opts.filename,
    recipients: opts.recipients,
  };
}

export function writeMeta(bundleDir: string, meta: MetaYaml): void {
  const metaPath = path.join(bundleDir, 'meta.yaml');
  fs.writeFileSync(metaPath, yamlStringify(meta), 'utf-8');
}

export function readMeta(bundleDir: string): MetaYaml {
  const metaPath = path.join(bundleDir, 'meta.yaml');
  if (!fs.existsSync(metaPath)) {
    throw new Error(`meta.yaml not found in ${bundleDir}`);
  }
  const raw = fs.readFileSync(metaPath, 'utf-8');
  return yamlParse(raw) as MetaYaml;
}

import { nip19 } from 'nostr-tools';

/** Convert an npub string to hex pubkey */
export function npubToHex(npub: string): string {
  if (!npub.startsWith('npub1')) {
    // Already hex
    if (/^[0-9a-f]{64}$/i.test(npub)) return npub.toLowerCase();
    throw new Error(`Invalid pubkey format: ${npub}`);
  }
  const decoded = nip19.decode(npub);
  if (decoded.type !== 'npub') throw new Error(`Expected npub, got ${decoded.type}`);
  return decoded.data;
}

/** Convert a hex pubkey to npub */
export function hexToNpub(hex: string): string {
  return nip19.npubEncode(hex);
}

/** Get a short label from a hex pubkey (first 8 chars) */
export function pubkeyLabel(hexPubkey: string): string {
  return hexPubkey.slice(0, 8);
}

/** Find a recipient label in meta.yaml by matching pubkey */
export function findRecipientLabel(
  recipients: Record<string, { pubkey: string }>,
  hexPubkey: string,
): string | undefined {
  for (const [label, info] of Object.entries(recipients)) {
    const recipHex = info.pubkey.startsWith('npub1') ? npubToHex(info.pubkey) : info.pubkey;
    if (recipHex === hexPubkey) return label;
  }
  return undefined;
}

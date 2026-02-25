import { generateSecretKey, getPublicKey, nip44 } from 'nostr-tools';
import { NcryptConfig } from '../config.js';
import { npubToHex } from '../utils.js';

/** Interface for NIP-44 encrypt/decrypt operations via NIP-46 */
export interface NcryptSigner {
  /** Get the signer's public key (hex) */
  getPublicKey(): Promise<string>;
  /** Encrypt plaintext for a peer via NIP-44 */
  nip44Encrypt(peerPubkey: string, plaintext: string): Promise<string>;
  /** Decrypt ciphertext from a peer via NIP-44 */
  nip44Decrypt(peerPubkey: string, ciphertext: string): Promise<string>;
  /** Close the connection */
  close(): Promise<void>;
}

/**
 * Create a real NIP-46 BunkerSigner connecting to Amber.
 * Requires WebSocket (Node 22+ or ws polyfill).
 */
export async function createBunkerSigner(config: NcryptConfig): Promise<NcryptSigner> {
  // Dynamic import to avoid issues when testing without WebSocket
  const { BunkerSigner } = await import('nostr-tools/nip46');

  const clientSecretKey = generateSecretKey();
  const signerPubkey = npubToHex(config.signer.pubkey);

  const bunkerPointer = {
    relays: [config.signer.relay],
    pubkey: signerPubkey,
    secret: config.signer.secret ?? null,
  };

  const signer = BunkerSigner.fromBunker(clientSecretKey, bunkerPointer);

  // Wait for connection with timeout
  const timeout = 15_000;
  await Promise.race([
    signer.connect(),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(
        `NIP-46 connection timed out after ${timeout / 1000}s. Is Amber running?`
      )), timeout)
    ),
  ]);

  return {
    async getPublicKey() {
      return signer.getPublicKey();
    },
    async nip44Encrypt(peerPubkey: string, plaintext: string) {
      return signer.nip44Encrypt(peerPubkey, plaintext);
    },
    async nip44Decrypt(peerPubkey: string, ciphertext: string) {
      return signer.nip44Decrypt(peerPubkey, ciphertext);
    },
    async close() {
      await signer.close();
    },
  };
}

/**
 * Create a local mock signer for testing.
 * Uses local keys — never use in production.
 */
export function createMockSigner(secretKey?: Uint8Array): NcryptSigner {
  const sk = secretKey ?? generateSecretKey();
  const pk = getPublicKey(sk);

  return {
    async getPublicKey() {
      return pk;
    },
    async nip44Encrypt(peerPubkey: string, plaintext: string) {
      const conversationKey = nip44.v2.utils.getConversationKey(sk, peerPubkey);
      return nip44.v2.encrypt(plaintext, conversationKey);
    },
    async nip44Decrypt(peerPubkey: string, ciphertext: string) {
      const conversationKey = nip44.v2.utils.getConversationKey(sk, peerPubkey);
      return nip44.v2.decrypt(ciphertext, conversationKey);
    },
    async close() {
      // no-op for mock
    },
  };
}

# Sensitive Data Handling

Cryptographic access control for documents in shared Git repositories, using Nostr identity (NIP-44 encryption, NIP-46 remote signing via Amber).

## The Idea

Sensitive documents live in shared repos as **ciphertext**. No server-side ACLs, no vault service, no permissions database. You either have the right Nostr key or you can't read the document. The repo is just dumb storage.

- **Humans** encrypt/decrypt via Amber (phone) — private keys never touch a laptop
- **Bots** never encrypt or decrypt — they read time-limited plaintext that a human makes available
- **`.ncrypt/`** directories sit alongside working copies, like `.git` but for encryption
- **`meta.yaml`** is cleartext — anyone can see who has access, audit trail via git history

## Roles

| Role | Keys | Tool | Can encrypt/decrypt | Can read plaintext |
|------|------|------|--------------------|--------------------|
| **Human** | Amber (phone) holds nsec | `ncrypt` CLI via Finder context menu | ✅ Yes — all crypto via NIP-46 to Amber | ✅ Yes — on their laptop |
| **Bot/Agent** | None | `ncrypt` CLI directly | ❌ No | ✅ Yes — from tmpfs after human decrypts |

## Nostr Primitives

| NIP | Role |
|-----|------|
| **NIP-44** | Encryption — XChaCha20-Poly1305, ECDH key derivation |
| **NIP-46** | Remote signing — Amber performs all crypto + secure transport for returning plaintext |

## Architecture

```
┌──────────────┐     NIP-46      ┌──────────────┐
│  Human's     │ ◄──────────────►│  Human's     │
│  Phone       │  encrypt/decrypt│  Laptop      │
│  (Amber)     │  returns plain  │  (ncrypt CLI)│
│  holds nsec  │                 │  no keys!    │
└──────────────┘                 └──────────────┘
                                        │
                                        │ writes plaintext to RAM
                                        ▼
                                 ┌──────────────┐
                                 │  tmpfs (RAM)  │
                                 │  TTL-limited  │
                                 └──────┬───────┘
                                        │ reads
                                        ▼
                                 ┌──────────────┐
                                 │     Bot      │
                                 │  (no keys)   │
                                 └──────────────┘
```

## Directory Structure

On a human's machine (only `.ncrypt/` gets committed):

```
contracts/
├── proposal-acme.pdf              ← plaintext (.gitignored)
└── .ncrypt/
    └── proposal-acme/
        ├── meta.yaml              ← cleartext: recipients, audit trail
        ├── ceo.nip44              ← encrypted copy for CEO
        └── lawyer.nip44           ← encrypted copy for lawyer
```

## Bundle Format

**meta.yaml:**

```yaml
version: 1
created_by: npub1ceo...
created_at: 2026-02-25T14:00:00Z
description: Acme Corp contract proposal
filename: proposal-acme.pdf

recipients:
  ceo:
    pubkey: npub1ceo...
    added_by: npub1ceo...
    added_at: 2026-02-25T14:00:00Z

  lawyer:
    pubkey: npub1law...
    added_by: npub1ceo...
    added_at: 2026-02-25T15:30:00Z
```

Each `*.nip44` file = NIP-44 encrypted document for that recipient (base64).

## Security Properties

| Property | How |
|----------|-----|
| **Confidentiality** | NIP-44 — only the right private key decrypts |
| **No keys on laptops/servers** | All crypto via NIP-46 to Amber |
| **Secure transport** | NIP-46 channel is NIP-44 encrypted |
| **Transparent access** | `meta.yaml` is cleartext, auditable |
| **Git audit trail** | Full history of access changes |
| **Bot isolation** | Bots never hold keys — only read tmpfs |

### ⚠️ Scaling Limitation

Each recipient = full encrypted copy. 10MB doc × 20 recipients = 200MB. Fine for business documents. Future upgrade: symmetric encryption + per-recipient key wraps (same directory structure, backward compatible).

## Flows

### Encrypt a Document
```
Human right-clicks file → ncrypt CLI → NIP-46 to Amber → ciphertext → .ncrypt/ → git push
```

### Grant Access to Another Human
```
Human "Add Recipient" → ncrypt decrypts via Amber → re-encrypts for new pubkey → new .nip44 → git push
```

### Make Available to Bot
```
Human runs "ncrypt serve" → decrypts via Amber → writes to tmpfs → bot reads → auto-expires
```

### Revoke Access
```
Remove .nip44 file + meta.yaml entry → git push
```

## Implementation Phases

1. **[`ncrypt` CLI](phase1-ncrypt-cli.md)** — TypeScript/Node, NIP-46 client, all commands, auto git commit+push
2. **[macOS Finder Integration](phase2-macos-finder.md)** — Quick Action + SwiftUI dialog calling ncrypt
3. **[Bot Integration](phase3-bot-integration.md)** — `ncrypt serve` for tmpfs, OpenClaw skill
4. **[Hardening](phase4-hardening.md)** — integrity hashes, audit command, rekey

> **Out of scope for v1:** Editing encrypted documents (modify → re-encrypt → commit). Read-only for bots.

## References

- [NIP-44: Versioned Encryption](https://nips.nostr.com/44)
- [NIP-46: Nostr Remote Signing](https://nips.nostr.com/46)
- [avault — Agent Vault](https://forgejo.tail593e12.ts.net/nazim/avault)
- [Multi-Bot Architecture Spec](../multi-bot-architecture-spec.md)

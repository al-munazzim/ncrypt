# Phase 1: `ncrypt` CLI

> **Prerequisites:** [README.md](README.md) for context, architecture, and bundle format.

## Goal

Working CLI that encrypts/decrypts files using NIP-44 via NIP-46 (Amber). Auto-commits and pushes to git.

## Tech

- TypeScript + Node.js
- `nostr-tools` — NIP-44 encryption, NIP-46 client
- `yaml` — meta.yaml parsing/writing
- `simple-git` — auto commit + push

## Commands

| Command | Description |
|---------|-------------|
| `ncrypt init` | Create `.ncrypt/` in current directory, add plaintext patterns to `.gitignore` |
| `ncrypt encrypt <file> --to <npub> [--to <npub>...]` | Encrypt file for recipients via NIP-46, create `.ncrypt/<name>/` bundle, auto-commit+push |
| `ncrypt decrypt <name>` | Decrypt your copy via NIP-46, write plaintext to working directory |
| `ncrypt add <name> --to <npub>` | Decrypt your copy, re-encrypt for new recipient via NIP-46, update bundle, auto-commit+push |
| `ncrypt remove <name> --recipient <npub>` | Remove recipient's `.nip44` file + `meta.yaml` entry, auto-commit+push |
| `ncrypt list [name]` | Show recipients from `meta.yaml` (all documents or specific one) |
| `ncrypt serve <name> [--ttl 60]` | Decrypt via NIP-46, write plaintext to tmpfs, auto-delete after TTL seconds |
| `ncrypt contacts` | List known contacts from `.keys/contacts.yaml` |

## Config

`~/.ncrypt/config.yaml`:

```yaml
signer:
  relay: wss://relay.nsec.app    # NIP-46 relay
  pubkey: npub1me...             # My pubkey (Amber holds the nsec)
auto_commit: true
auto_push: true
```

## NIP-46 Integration

The CLI is a NIP-46 **client**. Amber is the **signer**.

**Connection flow:**
1. CLI connects to the configured relay via WebSocket
2. CLI sends a NIP-46 request event (encrypted to signer's pubkey)
3. Amber shows approval prompt on the phone
4. On approval, Amber sends response event with the result
5. CLI reads the response

**Operations used:**
- `nip44_encrypt(plaintext, peer_pubkey)` → ciphertext
- `nip44_decrypt(ciphertext, peer_pubkey)` → plaintext

**Timeout:** If Amber doesn't respond within 60s, CLI aborts with a clear message ("Waiting for approval on your phone — timed out").

## Detailed Flows

### `ncrypt encrypt <file> --to npub1ceo --to npub1law`

```
1. Read plaintext from <file>
2. For each recipient:
   a. Send NIP-46 nip44_encrypt(plaintext, recipient_pubkey) to Amber
   b. Wait for approval + ciphertext
   c. Write ciphertext to .ncrypt/<name>/<recipient>.nip44
3. Generate meta.yaml with recipients, timestamps, filename
4. Add <file> pattern to .gitignore (if not already present)
5. git add .ncrypt/<name>/ && git commit && git push
```

### `ncrypt add <name> --to npub1bot`

```
1. Read meta.yaml, verify I'm a recipient
2. Send NIP-46 nip44_decrypt(my_ciphertext, my_pubkey) → plaintext
3. Send NIP-46 nip44_encrypt(plaintext, new_recipient_pubkey) → ciphertext
4. Write .ncrypt/<name>/<new_recipient>.nip44
5. Append to meta.yaml recipients
6. git add && git commit && git push
```

### `ncrypt serve <name> --ttl 60`

```
1. Read meta.yaml, verify I'm a recipient
2. Send NIP-46 nip44_decrypt → plaintext
3. Write plaintext to /dev/shm/ncrypt/<name>/<filename> (tmpfs)
4. Print path to stdout (bot reads this)
5. Schedule deletion after TTL seconds
6. On exit or TTL: rm plaintext, rm directory
```

## Deliverables

- [ ] Project scaffold: `package.json`, TypeScript config, `src/` layout
- [ ] NIP-46 client module: connect to relay, send requests, receive responses
- [ ] NIP-44 encrypt/decrypt via NIP-46 (no local keys)
- [ ] `.ncrypt/` directory + `meta.yaml` creation and parsing
- [ ] `encrypt` command
- [ ] `decrypt` command
- [ ] `add` command
- [ ] `remove` command
- [ ] `list` command
- [ ] `serve` command with tmpfs + TTL
- [ ] `init` command with `.gitignore` management
- [ ] Auto git commit + push
- [ ] Tests with mock NIP-46 signer
- [ ] README with install + usage instructions

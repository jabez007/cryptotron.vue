# 🔐 CryptoTron Vue

> **Decrypt the Past • Encrypt the Future**

CryptoTron is an interactive, cyberpunk-themed digital laboratory for exploring and visualizing classical cryptography. Built with Vue 3 and powered by the `@jabez007/cryptotron.js` library, it offers a hands-on experience with history's most famous codes and ciphers.

---

## ✨ Features

*   **Interactive Cipher Suite:** Explore detailed implementations of Caesar, Vigenère, Polybius, Rail-Fence, and more.
*   **Visual Cipher Chain Builder:** Design complex encryption pipelines visually using a node-based graph interface.
*   **Cryptanalysis Tools:** Integrated "Crack" functionality for most ciphers using frequency analysis and brute-force techniques.
*   **Cyber-Terminal Interface:** Immersive UI with CRT screen effects, scanlines, and a Vim-style modal navigation system.
*   **Educational Content:** Comprehensive "Theory & History" mini-lessons for every cryptographic method.

---

## Workstation controls

Edit any sample in the library to see its output. Bacon shows groups of five
bits, Acrostics spells your message down the first column, and Emoji Smuggling
shows the invisible Unicode selectors beside the carrier. **Intercepts**
offers three messages to solve with the cipher tools. Press **?** to see
shortcuts for the active tool and mode.

| Keys | Action |
| --- | --- |
| Arrow keys or `h j k l` | Move through the library, sidebar, or chain |
| `gg`, `G`, `Enter` | Jump to the first item, jump to the last item, or open the selection |
| `/` | Search the library or find another cipher |
| `Alt+h`, `Alt+b`, `Alt+m`, `Alt+t` | Go home, open the builder, toggle the sidebar, or toggle CRT effects |
| `Space` | Show the prefix menu. On a focused button or key summary, activate that control instead. On touchscreens, tap the mode in the footer |
| `Space h`, `Space l` | Focus the previous or next pane in the split |
| `Space p`, `Space n` | Switch to the previous or next session in the top bar |
| `Space 1` through `Space 9` | Jump to a session by its number |
| `Space s` | Open the session picker. Use `j` and `k` to move, Enter to switch, or `d` to close the highlighted session |
| `Space q`, `:q`, `:close` | Close the active session |
| `Space z` | Zoom or restore the current pane in a split |
| `Esc` | Leave a field, dismiss a dialog, undo zoom, exit a split, or return home |
| `:` | Open the command line. Use Tab to complete, ↑ to recall, and Enter to run |

Avoid `Ctrl+w`. It can close the browser tab.

### Cipher pages

Use `1`, `2`, or `3` for Theory, Encrypt, or Decrypt. Press `i` to enter a
message, `k` to edit a key, or `o` to focus the output. These keys work in the
active pane of a split, too. Press `Esc` to return to Normal mode.

| Keys | Action in Normal mode |
| --- | --- |
| `e`, `d`, `c` | Encrypt, decrypt, or try to recover a key when supported |
| `y`, `x` | Copy output or clear the current tab |
| `n`, `p` | Step forward or back in a transformation |
| `m` | Change the encoding or position mode on steganography pages |
| `g`, `r` | Generate cover text for Bacon or Acrostics, or reveal a hidden emoji message |

Type a message on Caesar’s Encrypt tab and drag the shift slider to preview
the alphabet. Press `Esc`, then `e` to produce a result. Changing the key clears
that result and updates the preview.

After a run, use `n`, `p`, or the step slider to trace an Affine mapping, a
Polybius coordinate, a Rail-Fence letter, or a Playfair pair. In Vigenère,
toggle **Full tableau** to see all 26 rows. The active key row and plaintext
column meet at the highlighted ciphertext letter.

### Chain Builder

Press `a` to add a node. Use `Enter` or double-click to edit its key.
Use `dd` to delete the selected node, `u` to undo, and `Ctrl+r` to redo.
The toolbar also offers Undo and Redo. Use **Graph** to toggle the canvas.
Double-click a connection to detach it. If a step is disconnected or a key
fails, look for a dashed outline and `!` in the list and graph. A conflicting
connection is marked with a dashed line.

Press `i` to enter a message and `Esc` to finish. Choose **Encrypt** or
**Decrypt**. The builder displays the final output first. Use `p` to inspect
the previous step and `n` to advance in execution order. Decryption runs
the chain in reverse. A chain can end with one steganography node.

### Commands and sessions

- `:open caesar` opens Caesar. `:set shift=3` changes its key.
- `:encrypt`, `:decrypt`, `:clear`, and `:yank` act on the active session.
- `:new` starts a fresh session for the current cipher. Use `:new caesar`
  to choose a cipher.
- `:rename Night shift` names the active session. Return with `:open Night shift`.
- `:split vigenere` adds Vigenère to the split. Run `:split caesar` while
  Caesar is active to compare two independent experiments.
- `:chain caesar | rail-fence` replaces the current graph. Undo restores it.
- `:theme amber` changes the palette. Other themes are `cyber`, `phosphor`, `ice`, and `ghost`.
- `:help` opens the shortcut guide.

### Sessions and panes

Each numbered session keeps its own work. A split shows several sessions
as panes. From Home, run `:split caesar`, `:split affine`, then
`:split vigenere`. Home stays out of the split, so you now have three panes.
Press Space, release it, then press `h` or `l` to move between them.

Use `Space p` and `Space n` to cycle through all sessions, including those
outside the split. Switching to an outside session shows it alone. Return
to any member to see the split again. Starting a new split outside the
group replaces the old layout. Press Esc in a split to leave the layout
and keep the sessions open.

Press `Space s` to switch, rename, or close sessions. **New** opens another
session for the active cipher. Closing a session renumbers the remaining
sessions. The top bar lists all open sessions, including when you're on Home.

Press `Space q` to close the active session. In a split, focus moves to
the next pane. Otherwise, it moves to the next numbered session. Closing
the last session returns you to Home.

If a session contains a message, a changed key, an edited chain, or an
Intercepts answer, CryptoTron asks before closing it. Press `y` to discard
your work, including any saved draft. Press `n` or `Esc` to cancel.
Use `:q!` to skip confirmation.

By default, reloading clears drafts. If you have unsaved work, CryptoTron asks
the browser to warn you before closing or reloading the tab. Your browser may
suppress the warning.

**Restore open sessions** in `:sessions` saves names, messages, keys, and
chains in plain text in browser storage. Intercepts guesses and answers stay
in memory only, so they still trigger the warning when restoration is on.
Use only practice data. Turn off restoration to remove the saved drafts.
Run the cipher again after reloading to regenerate the output.

---

## 🛠️ Supported Ciphers

| Category | Ciphers |
| :--- | :--- |
| **Substitution** | Caesar, Affine, Simple Substitution |
| **Polyalphabetic** | Vigenère, Autokey, Beaufort |
| **Grid & Fractionation** | Polybius Square, Playfair |
| **Transposition** | Rail-Fence, Columnar |
| **Steganography** | Bacon's Encoding, Emoji Smuggling, Acrostics |

---

## 🚀 Tech Stack

*   **Framework:** Vue 3 (Composition API) + TypeScript
*   **Build Tool:** Vite
*   **Graph Engine:** @vue-flow/core
*   **Logic Engine:** @jabez007/cryptotron.js
*   **Styling:** Modern Vanilla CSS (Cyberpunk Theme)

---

## 📦 Project Setup

### Installation
```sh
npm install
```

### Development (Hot-Reload)
```sh
npm run dev
```

### Build (Production)
```sh
npm run build
```

### Fonts in the app and Vue library

The standalone build serves Orbitron and Space Mono from its own assets.
The Vue library embeds both fonts in `@jabez007/cryptotron.vue/style.css`.
Import that stylesheet once in the host app. No separate font requests or
Google Fonts connection are needed.

The WOFF2 files in `src/assets/fonts` come from `@fontsource-variable/orbitron`
and `@fontsource/space-mono`, both at version 5.3.1. Vite copies the original
licenses from `public/licenses` to `dist/licenses` and `lib/licenses`.
Run `npm run check:package` to verify the embedded fonts and licenses in the
installed package.

### Linting
```sh
npm run lint
```

---

## ⚠️ Disclaimer

This application is for **educational and demonstration purposes only**. The ciphers implemented here are classical and insecure by modern standards. Do not use this software for protecting sensitive or private information.

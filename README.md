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

The library lists every technique. Edit the sample input on a classical cipher to
preview its output.

| Keys | Action |
| --- | --- |
| Arrow keys or `h j k l` | Move through the library or sidebar |
| `gg`, `G`, `Enter` | Jump to the first item, jump to the last item, or open the selection |
| `/` | Search the library |
| `Alt+h`, `Alt+b`, `Alt+m`, `Alt+t` | Go home, open the builder, toggle the sidebar, or toggle CRT effects |
| `Esc` | Leave a field, dismiss a dialog, or return home |

### Chain Builder

Double-click a node to edit its key. Press `Esc` to dismiss a dialog.

### Cipher pages

Use `1`, `2`, or `3` for Theory, Encrypt, or Decrypt. Press `i` to enter a
message or `k` to edit a key. Press `Esc` to return to Normal mode.

| Keys | Action in Normal mode |
| --- | --- |
| `e`, `d`, `c` | Encrypt, decrypt, or try to recover a key when supported |
| `y`, `x` | Copy output or clear the current tab |
| `m` | Change the encoding or position mode on steganography pages |
| `g`, `r` | Generate cover text for Bacon or Acrostics, or reveal a hidden emoji message |

Each technique has one session. Switching windows keeps your work in memory.
Reloading clears drafts.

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

### Linting
```sh
npm run lint
```

---

## ⚠️ Disclaimer

This application is for **educational and demonstration purposes only**. The ciphers implemented here are classical and insecure by modern standards. Do not use this software for protecting sensitive or private information.

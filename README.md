# CodeBridge

**A free, browser-based educational translator for simple Assembly, Python, C and Java patterns.**

CodeBridge uses deterministic translation rules. It does **not** use AI, an API key, a backend, analytics, or external runtime services. The code is processed locally in the browser.

## Run locally

Download or clone this repository, then open `index.html` in a modern browser. No package installation or build step is required.

## Deploy with GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment**, choose **GitHub Actions** as the source.
3. Push a commit to the `main` branch, or manually run the **Deploy CodeBridge to GitHub Pages** workflow from the Actions tab.
4. Open the Pages URL shown in the workflow deployment.

The workflow publishes the static site from the repository root.

## Supported translation subset

- Assembly to Python, C and Java: basic `MOV`, `ADD`, `SUB`, `INC`, `DEC` and selected arithmetic instructions.
- Python, C and Java to simplified 16-bit-style Assembly: simple variable declarations, assignments, basic arithmetic, compound assignments and increment/decrement.
- High-level to high-level conversions use the simplified Assembly representation as an intermediate.

## Limitations

This is an educational translator, not a complete compiler, assembler, disassembler or CPU emulator. Complex jumps and control flow, flags, I/O, interrupts, pointers, arrays, macros, functions and architecture-specific instructions may not be reconstructed. Division and some processor operations are simplified. Warnings are shown when patterns cannot be translated reliably. Always review generated code and test it in the appropriate toolchain before using it.

## Privacy and security

There are no API credentials or secrets in this project. Translation takes place in the browser. Never commit API keys, passwords, or `.env` files to GitHub.

## Project files

- `index.html` — application interface
- `styles.css` — responsive styling
- `translator.js` — rule-based translation engine
- `app.js` — browser interactions
- `.github/workflows/deploy.yml` — GitHub Pages deployment workflow

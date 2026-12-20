# CodeBridge

**A browser-based educational translator and local execution sandbox for beginner programming practice.**

CodeBridge has two separate features:

1. **Translate** — deterministic rule-based conversion for a limited set of code patterns between Assembly, Python, C and Java.
2. **Run** — a small local learning interpreter for common classroom examples. It runs in the browser and does not send source code to a server.

No AI model, API key, external compilation service, backend or account is required.

## Run locally

Download or clone the repository, then open `index.html` in a modern browser. No package installation or build step is required.

## Deploy with GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment**, choose **GitHub Actions** as the source.
3. Push a commit to `main`, or manually run the **Deploy CodeBridge to GitHub Pages** workflow.
4. Open the Pages URL shown by the completed deployment.

## Execution support (learning subset)

**Python:** variables, common expressions, print/input prompts, if/elif/else, for/while loops, range, functions, return values, lists, simple classes, objects, constructors, methods and basic inheritance patterns.

**Java:** simple classes and objects, fields, constructors, methods, a Main class, variables, arithmetic, conditionals, loops, arrays in common forms, `System.out.println`, and a basic Scanner input prompt.

**C:** simple `main` programs, variables, arithmetic, conditions, loops, `printf` / `puts`, and basic function definitions. basic interactive `scanf` patterns with `%d`, `%i`, `%f`, `%s` and `%c` are supported.

**Assembly:** an 8086 learning subset of MOV, arithmetic, CMP, basic jumps, LOOP, stack operations and selected DOS interrupts; plus a Linux x86-64 NASM subset for `db`, `equ $ - label`, `write` (syscall 1) and `exit` (syscall 60). The Linux syscall runner writes supported ASCII strings to stdout.

This is not a full Python/C/Java compiler or a cycle-accurate 8086 emulator. Advanced language syntax, third-party libraries, full Java APIs, pointers, complex memory access, file operations, graphics, threading, many C input patterns and many operating-system/BIOS Assembly services are not supported.

## Translation support

- Assembly → Python/C/Java: reconstructs supported program behaviour rather than copying registers as variables. Current output patterns include Linux x86-64 `write`/`exit` syscalls, Linux 32-bit `int 80h` stdout writes, and DOS `int 21h` AH=09h/AH=02h` output. For example, a multi-instruction Assembly string-print sequence becomes one high-level `print("RAMA")` statement in Python.
- Other supported Assembly data and arithmetic instructions are simplified where their meaning can be inferred. CPU registers, sections, and process-exit mechanics are not emitted as ordinary Python variables.
- Python/C/Java → simplified 16-bit-style Assembly: simple declarations, assignments, basic arithmetic and increment/decrement patterns.
- Assembly does not preserve all original high-level information (such as variable names, types, and intended structure). Complex or unrecognized instructions cannot always be uniquely converted back; CodeBridge flags unsupported patterns rather than pretending it can reconstruct them. OOP and complex control flow are not fully reconstructed by the translator. Use Run to practise supported Python/Java OOP examples, and review translation notes carefully.

## Safety and privacy

Code is interpreted locally in your browser. There are no API credentials, server-side execution services or analytics. Avoid pasting code you do not trust into any online editor. The local runner has an execution loop limit, but it is still an educational sandbox, not a security boundary.

## Tests

Run the checks with Node.js:

```bash
node --check translator.js
node --check runner.js
node --check app.js
node tests/test_translator.js
node tests/test_runner.js
```

## Project files

- `index.html` — application interface
- `styles.css` — responsive layout and styling
- `translator.js` — rule-based translator
- `runner.js` — local educational execution engine
- `app.js` — browser interactions and examples
- `tests/` — translator and runner smoke tests
- `.github/workflows/deploy.yml` — GitHub Pages deployment and checks

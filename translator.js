/* CodeBridge rule-based translator. Runs locally; no AI, network calls or API key. */
(function (root) {
  'use strict';
  const REG = new Set(['AX','BX','CX','DX','SI','DI','BP','SP','EAX','EBX','ECX','EDX','ESI','EDI','EBP','ESP','RAX','RBX','RCX','RDX','RSI','RDI','RBP','RSP','RIP','R8','R9','R10','R11','R12','R13','R14','R15','EIP','R8D','R9D','R10D','R11D','R12D','R13D','R14D','R15D','R8W','R9W','R10W','R11W','R12W','R13W','R14W','R15W','R8B','R9B','R10B','R11B','R12B','R13B','R14B','R15B','AL','AH','BL','BH','CL','CH','DL','DH','CS','DS','ES','SS','FS','GS','FLAGS','EFLAGS','RFLAGS','CR0','CR2','CR3','CR4','DR0','DR1','DR2','DR3','DR6','DR7']);
  const num = s => /^-?\d+(?:\.\d+)?$/.test(s);
  const clean = s => s.replace(/;.*$/, '').trim();
  const valid = s => /^[A-Za-z_]\w*$/.test(s);
  const safe = s => s.replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1');
  const argsOf = s => s.split(',').map(x => x.trim()).filter(Boolean);
  const memName = s => /^\[[A-Za-z_]\w*\]$/.test(s) ? s.slice(1, -1) : null;

  function parseAssemblyData(value) {
    const tokens = value.match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|-?\d+|[^,\s]+/g) || [];
    const parts = tokens.map(token => {
      if (/^-?\d+$/.test(token)) return Number(token);
      if (token.startsWith('"')) {
        try { return JSON.parse(token); } catch { return token.slice(1, -1); }
      }
      if (token.startsWith("'")) return token.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t');
      return token;
    });
    if (parts.length === 1) return parts[0];
    if (parts.every(part => typeof part === 'number')) return parts;
    return parts.map(part => typeof part === 'number' ? String.fromCharCode(part) : String(part)).join('');
  }

  function translateAssemblyOutput(code, language) {
    const hasOutputService = /\bsyscall\b/i.test(code) || /\bint\s+(?:0x80|80h|21h|0x21)\b/i.test(code);
    if (!hasOutputService) return null;

    const data = new Map(), constants = new Map(), regs = new Map();
    for (const raw of code.split(/\r?\n/)) {
      const line = clean(raw);
      if (!line) continue;
      let m = line.match(/^([A-Za-z_]\w*)\s+db\s+(.+)$/i);
      if (m) { data.set(m[1], parseAssemblyData(m[2])); continue; }
      m = line.match(/^([A-Za-z_]\w*)\s+equ\s+\$\s*-\s*([A-Za-z_]\w*)$/i);
      if (m) {
        const value = data.get(m[2]);
        constants.set(m[1], typeof value === 'string' ? value.length : 0);
      }
    }

    const immediate = value => {
      const v = value.trim().replace(/^(?:byte|word|dword|qword)\s+/i, '');
      if (/^-?\d+$/.test(v)) return Number(v);
      if (/^0x[0-9a-f]+$/i.test(v)) return parseInt(v, 16);
      if (/^[0-9a-f]+h$/i.test(v)) return parseInt(v.slice(0, -1), 16);
      if (constants.has(v)) return constants.get(v);
      const label = v.match(/^(?:\[?(?:rel\s+)?)?([A-Za-z_]\w*)\]?$/i);
      if (label && data.has(label[1])) return { address: label[1] };
      return null;
    };
    const getReg = name => {
      const key = name.toLowerCase();
      const alias = key.match(/^([abcd])([lh])$/);
      if (alias) {
        const full = regs.get(alias[1] + 'x');
        if (typeof full === 'number') return alias[2] === 'h' ? (full >> 8) & 255 : full & 255;
        return undefined;
      }
      return regs.get(key);
    };
    const setReg = (name, value) => {
      const key = name.toLowerCase();
      const alias = key.match(/^([abcd])([lh])$/);
      if (alias) {
        const base = alias[1] + 'x';
        const previous = regs.get(base);
        const full = typeof previous === 'number' ? previous : 0;
        const part = typeof value === 'number' ? value & 255 : 0;
        regs.set(base, alias[2] === 'h' ? ((full & 255) | (part << 8)) : ((full & 0xff00) | part));
        return;
      }
      regs.set(key, value);
    };
    const emitted = [];
    let recognized = false, failed = false;
    const unsupported = message => { failed = true; return message; };

    for (const raw of code.split(/\r?\n/)) {
      const line = clean(raw);
      if (!line || /^(section|global|extern|bits|default|org|segment|ends|\.model|\.stack)\b/i.test(line) ||
          /^\.?(data|text|code|bss)\b/i.test(line) || /^[A-Za-z_]\w*:$/.test(line) ||
          /^[A-Za-z_]\w*\s+(?:db|dw|dd|dq|equ)\b/i.test(line)) continue;

      let m = line.match(/^mov\s+([a-z][a-z0-9]*)\s*,\s*(.+)$/i);
      if (m) {
        const dest = m[1].toLowerCase(), value = immediate(m[2]);
        if (value !== null) { setReg(dest, value); continue; }
        // Segment setup in small DOS programs does not change the printed text.
        if (/^(?:ds|es|ss|fs|gs)$/.test(dest) || /^@[A-Za-z_]\w*$/.test(m[2].trim()) ||
            /^(?:ax|bx|cx|dx|si|di|bp|sp)$/.test(dest) && regs.has(m[2].trim().toLowerCase())) continue;
        return null;
      }

      m = line.match(/^lea\s+([a-z][a-z0-9]*)\s*,\s*(?:\[?(?:rel\s+)?)?([A-Za-z_]\w*)\]?$/i);
      if (m && data.has(m[2])) { setReg(m[1], { address: m[2] }); continue; }

      m = line.match(/^xor\s+([a-z][a-z0-9]*)\s*,\s*\1$/i);
      if (m) { setReg(m[1], 0); continue; }

      if (/^syscall$/i.test(line)) {
        const number = getReg('rax');
        if (number === 1 && getReg('rdi') === 1) {
          const ptr = getReg('rsi'), length = getReg('rdx');
          const value = ptr && ptr.address ? data.get(ptr.address) : null;
          if (typeof value !== 'string' || typeof length !== 'number') {
            return { code: language === 'Python' ? '# Linux x86-64 write syscall could not be reconstructed safely.' : '// Linux x86-64 write syscall could not be reconstructed safely.',
              warnings: ['The Linux write syscall was recognized, but its buffer or length is not a supported data label/equ constant. Register-by-register output was suppressed.'] };
          }
          emitted.push(value.slice(0, Math.max(0, length)));
          recognized = true;
        } else if (number === 60) {
          // Linux process exit: it has no equivalent source-level statement needed here.
        } else {
          return { code: language === 'Python' ? '# Unsupported Linux x86-64 syscall pattern.' : '// Unsupported Linux x86-64 syscall pattern.',
            warnings: ['This Linux syscall number is not mapped to a high-level statement. Register-by-register output was suppressed.'] };
        }
        continue;
      }

      m = line.match(/^int\s+(0x[0-9a-f]+|[0-9a-f]+h|\d+)$/i);
      if (m) {
        const vector = immediate(m[1]);
        if (vector === 0x80) {
          const number = getReg('eax');
          if (number === 4 && getReg('ebx') === 1) {
            const ptr = getReg('ecx'), length = getReg('edx');
            const value = ptr && ptr.address ? data.get(ptr.address) : null;
            if (typeof value !== 'string' || typeof length !== 'number') {
              return { code: language === 'Python' ? '# Linux write interrupt could not be reconstructed safely.' : '// Linux write interrupt could not be reconstructed safely.',
                warnings: ['The Linux int 80h write buffer or length is unsupported; register-by-register output was suppressed.'] };
            }
            emitted.push(value.slice(0, Math.max(0, length)));
            recognized = true;
          } else if (number === 1) {
            // Linux 32-bit process exit.
          } else {
            return { code: language === 'Python' ? '# Unsupported Linux int 80h service.' : '// Unsupported Linux int 80h service.',
              warnings: ['Only Linux int 80h write-to-stdout and process-exit patterns are reconstructed. Register-by-register output was suppressed.'] };
          }
          continue;
        }
        if (vector === 0x21) {
          const service = getReg('ah');
          if (service === 9) {
            const ptr = getReg('dx'), value = ptr && ptr.address ? data.get(ptr.address) : null;
            if (typeof value !== 'string' || !value.includes('$')) {
              return { code: language === 'Python' ? '# DOS print-string service could not be reconstructed safely.' : '// DOS print-string service could not be reconstructed safely.',
                warnings: ['DOS INT 21h/AH=09h requires a data string terminated by $. Register-by-register output was suppressed.'] };
            }
            emitted.push(value.slice(0, value.indexOf('$')));
            recognized = true;
          } else if (service === 2) {
            const ch = getReg('dl');
            if (typeof ch !== 'number') return null;
            emitted.push(String.fromCharCode(ch & 255));
            recognized = true;
          } else if (service === 0x4c) {
            // DOS process exit.
          } else {
            return { code: language === 'Python' ? '# Unsupported DOS INT 21h service.' : '// Unsupported DOS INT 21h service.',
              warnings: ['This DOS INT 21h service has no high-level output mapping; register-by-register output was suppressed.'] };
          }
          continue;
        }
        return null;
      }

      if (/^(ret|hlt|nop|cwd|cdq)$/i.test(line) || /^(push|pop|call|jmp)\b/i.test(line)) continue;
      // Do not guess how an unknown instruction affects the output.
      if (/^(?:add|sub|inc|dec|and|or|xor|cmp|test|j[a-z]+)\b/i.test(line)) return null;
      return null;
    }

    if (failed || !recognized) return null;
    const result = emitted.join('');
    const literal = JSON.stringify(result);
    if (language === 'Python') {
      return { code: result.endsWith('\n')
        ? 'print(' + JSON.stringify(result.slice(0, -1)) + ')'
        : 'print(' + literal + ', end="")', warnings: [] };
    }
    if (language === 'C') {
      return { code: '#include <stdio.h>\n\nint main(void) {\n    printf(' + literal + ');\n    return 0;\n}', warnings: [] };
    }
    if (language === 'Java') {
      return { code: 'public class Main {\n    public static void main(String[] args) {\n        System.out.print(' + literal + ');\n    }\n}', warnings: [] };
    }
    return { code: '// Reconstructed program output: ' + literal, warnings: [] };
  }

  function assemblyToHigh(code, language) {
    const reconstructed = translateAssemblyOutput(code, language);
    if (reconstructed) return reconstructed;
    const py = language === 'Python', java = language === 'Java', c = language === 'C';
    const indent = java ? '        ' : '    ';
    const variables = new Map(), regs = new Map(), warnings = [], body = [];
    const read = token => {
      const t = token.trim(), m = memName(t);
      if (m) return safe(m);
      if (num(t)) return t;
      if (REG.has(t.toUpperCase())) {
        if (!regs.has(t.toUpperCase())) { warnings.push('A register was read before it was initialized; its value is represented as 0.'); return '0'; }
        return regs.get(t.toUpperCase());
      }
      return valid(t) ? safe(t) : null;
    };
    const write = (dest, value, srcLine) => {
      if (value === null) { warnings.push('Could not translate: ' + srcLine); body.push(py ? '# Not translated: ' + srcLine : '// Not translated: ' + srcLine); return; }
      const r = dest.toUpperCase();
      if (REG.has(r)) { regs.set(r, value); return; }
      const m = memName(dest), name = m || (valid(dest) ? dest : null);
      if (!name) { warnings.push('Unsupported destination: ' + dest); return; }
      variables.set(safe(name), variables.get(safe(name)) ?? '0');
      body.push(py ? safe(name) + ' = ' + value : indent + safe(name) + ' = ' + value + ';');
    };
    const update = (dest, src, op, line) => {
      const left = read(dest), right = read(src);
      if (left === null || right === null) { warnings.push('Unsupported arithmetic instruction: ' + line); body.push(py ? '# Not translated: ' + line : '// Not translated: ' + line); return; }
      write(dest, '(' + left + ' ' + op + ' ' + right + ')', line);
    };
    const instructions = [];
    for (const raw of code.split(/\r?\n/)) {
      const line = clean(raw);
      if (!line) continue;
      const data = line.match(/^([A-Za-z_]\w*)\s+(?:db|dw|dd|dq)\s+(.+)$/i);
      if (data) { variables.set(safe(data[1]), data[2].split(',')[0].trim()); continue; }
      if (/^[A-Za-z_]\\w*\\s+equ\\b/i.test(line)) continue;
      if (/^(section|global|bits|default)\b/i.test(line) || /^\.?data\b/i.test(line) || /^\.?text\b/i.test(line)) continue;
      instructions.push(line);
    }
    if (c) body.push('#include <stdio.h>', '', 'int main(void) {');
    if (java) body.push('public class Main {', indent + 'public static void main(String[] args) {');
    for (const [name, value] of variables) body.push(py ? name + ' = ' + value : indent + 'int ' + name + ' = ' + (num(value) ? value : '0') + ';');
    if (variables.size) body.push('');
    for (const raw of instructions) {
      const line = raw.trim();
      if (/^[A-Za-z_]\w*:$/.test(line)) { if (!/^(_start|start|main)$/i.test(line.slice(0, -1))) warnings.push('Assembly label ' + line + ' was not reconstructed as a high-level function.'); continue; }
      const m = line.match(/^([A-Za-z]+)\s*(.*)$/);
      if (!m) { warnings.push('Unrecognized line: ' + line); continue; }
      const op = m[1].toUpperCase(), a = argsOf(m[2]);
      if (op === 'MOV' && a.length === 2) write(a[0], read(a[1]), line);
      else if (op === 'ADD' && a.length === 2) update(a[0], a[1], '+', line);
      else if (op === 'SUB' && a.length === 2) update(a[0], a[1], '-', line);
      else if (op === 'INC' && a.length === 1) update(a[0], '1', '+', line);
      else if (op === 'DEC' && a.length === 1) update(a[0], '1', '-', line);
      else if (['MUL','IMUL','DIV','IDIV'].includes(op) && a.length) {
        const dest = op === 'MUL' || op === 'IMUL' || op === 'DIV' || op === 'IDIV' ? 'AX' : a[0];
        const value = read(a[a.length - 1]), left = read(dest);
        if (left === null || value === null) warnings.push('Unsupported arithmetic instruction: ' + line);
        else { if (op === 'DIV' || op === 'IDIV') warnings.push('Division is simplified; real 8086 division uses DX:AX and stores a remainder in DX.'); write(dest, '(' + left + (py ? (op === 'MUL' || op === 'IMUL' ? ' * ' : ' // ') : (op === 'MUL' || op === 'IMUL' ? ' * ' : ' / ')) + value + ')', line); }
      } else if (op === 'CMP' && a.length === 2) warnings.push('CMP detected. Reconstruct the related conditional branch manually for correct control flow.');
      else if (['JE','JZ','JNE','JNZ','JG','JL','JGE','JLE','JA','JB','JAE','JBE','JMP'].includes(op)) warnings.push(op + ' is a jump instruction; control flow is not reconstructed.');
      else if (op === 'NOP') { /* no operation */ }
      else if (['INT','SYSCALL','SYSENTER','HLT','CALL','RET','PUSH','POP','LEA'].includes(op)) warnings.push(op + ' requires CPU, OS, stack, address or function semantics and is not fully translated.');
      else { warnings.push('Unsupported Assembly instruction: ' + op); body.push(py ? '# Unsupported: ' + line : '// Unsupported: ' + line); }
    }
    if (c) body.push(indent + 'return 0;', '}');
    if (java) body.push(indent + '}', '}');
    return {code: body.join('\n') || (py ? '# No translatable instructions found.' : '// No translatable instructions found.'), warnings};
  }

  function highToAssembly(code, language) {
    const warnings = [], variables = new Map(), statements = [];
    for (const raw of code.split(/\r?\n/)) {
      let s = raw.trim();
      if (!s) continue;
      s = s.replace(/\/\/.*$/, '').replace(/#.*$/, '').trim();
      s = s.replace(/^(?:(?:public|private|static|final)\s+)*(?:int|float|double|long|short|var|let|const|String|boolean)\s+/, '');
      if (!s || /^(?:public\s+class|class\s+|def\s+|if\b|else\b|for\b|while\b|try\b|catch\b|return\b)/.test(s) || /^[{}]+$/.test(s)) {
        if (s) warnings.push('Control structure or function context is not reconstructed: ' + s);
        continue;
      }
      s = s.replace(/;$/, '').trim();
      if (/^(?:print|printf|System\.out\.print(?:ln)?)\s*\(/.test(s)) { warnings.push('Output statement needs language-specific I/O handling: ' + s); statements.push('; Output statement not translated: ' + s); continue; }
      let m = s.match(/^([A-Za-z_]\w*)\s*(\+\+|--|\+=|-=|\*=|\/=)\s*(.*)$/);
      if (m) {
        const name = safe(m[1]), op = m[2], value = m[3].trim();
        variables.set(name, variables.get(name) ?? '0');
        if (op === '++' || op === '--') statements.push('    ' + (op === '++' ? 'inc' : 'dec') + ' word [' + name + ']');
        else {
          if (!/^(?:[A-Za-z_]\w*|-?\d+)$/.test(value)) { warnings.push('Complex expression requires manual Assembly: ' + s); statements.push('    ; Complex expression not translated: ' + s); continue; }
          statements.push('    mov ax, [' + name + ']');
          if (op === '/=') statements.push('    cwd', '    mov bx, ' + (num(value) ? value : '[' + safe(value) + ']'), '    idiv bx');
          else if (op === '*=') statements.push('    mov bx, ' + (num(value) ? value : '[' + safe(value) + ']'), '    imul bx');
          else statements.push('    ' + (op === '+=' ? 'add' : 'sub') + ' ax, ' + (num(value) ? value : '[' + safe(value) + ']'));
          statements.push('    mov [' + name + '], ax');
        }
        continue;
      }
      m = s.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
      if (m) {
        const name = safe(m[1]), expr = m[2].trim();
        variables.set(name, variables.get(name) ?? (num(expr) ? expr : '0'));
        const arithmetic = expr.match(/^([A-Za-z_]\w*|-?\d+)\s*([+\-*\/])\s*([A-Za-z_]\w*|-?\d+)$/);
        if (arithmetic) {
          const operand = v => num(v) ? v : '[' + safe(v) + ']';
          const [, left, symbol, right] = arithmetic;
          statements.push('    mov ax, ' + operand(left));
          if (symbol === '/') statements.push('    cwd', '    mov bx, ' + operand(right), '    idiv bx');
          else if (symbol === '*') statements.push('    mov bx, ' + operand(right), '    imul bx');
          else statements.push('    ' + (symbol === '+' ? 'add' : 'sub') + ' ax, ' + operand(right));
          statements.push('    mov [' + name + '], ax');
        } else if (num(expr)) statements.push('    mov ax, ' + expr, '    mov [' + name + '], ax');
        else if (/^[A-Za-z_]\w*$/.test(expr)) statements.push('    mov ax, [' + safe(expr) + ']', '    mov [' + name + '], ax');
        else { warnings.push('Complex expression requires manual Assembly: ' + s); statements.push('    ; Complex expression not translated: ' + s); }
        continue;
      }
      warnings.push('Unsupported high-level statement: ' + s);
      statements.push('    ; Not translated: ' + s);
    }
    const out = ['; CodeBridge educational Assembly output', '; Simplified 16-bit-style example; review before assembling.', 'section .data'];
    for (const [name, value] of variables) out.push('    ' + name + ' dw ' + (num(value) ? value : '0'));
    out.push('', 'section .text', 'global _start', '_start:');
    out.push(...statements, '', '    ; End of example');
    return {code: out.join('\n'), warnings};
  }

  function translate(code, source, target) {
    if (source === target) return {code, warnings: []};
    if (source === 'Assembly') return assemblyToHigh(code, target);
    if (target === 'Assembly') return highToAssembly(code, source);
    const a = highToAssembly(code, source), b = assemblyToHigh(a.code, target);
    return {code: b.code, warnings: [...new Set([...a.warnings, ...b.warnings, 'High-level to high-level conversion uses a simplified Assembly intermediate.'])]};
  }
  const api = {translate, assemblyToHigh, highToAssembly};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CodeBridgeTranslator = api;
})(typeof window !== 'undefined' ? window : globalThis);

const assert = require('node:assert/strict');
const {assemblyToHigh, highToAssembly} = require('../translator');

const assembly = `section .data
total dw 10
count dw 5
section .text
global _start
_start:
    mov ax, [total]
    add ax, [count]
    inc ax
    mov [total], ax
    mov ax, 1
    int 80h`;

const python = assemblyToHigh(assembly, 'Python');
assert.match(python.code, /^total = 10$/m);
assert.match(python.code, /^count = 5$/m);
assert.match(python.code, /total = \(\(total \+ count\) \+ 1\)/);
assert.doesNotMatch(python.code, /\b(?:AX|BX|CX|DX)\b/);
assert.ok(python.warnings.some(item => item.includes('INT')));

const source = `total = 10
count = 5
total = total + count
total += 1`;
const asm = highToAssembly(source, 'Python');
assert.match(asm.code, /mov ax, \[total\]/);
assert.match(asm.code, /add ax, \[count\]/);
assert.match(asm.code, /mov \[total\], ax/);

console.log('CodeBridge translator tests passed.');

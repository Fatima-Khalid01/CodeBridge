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


const linux64 = `section .data
msg db "RAMA", 10
len equ $ - msg
section .text
global _start
_start:
    mov rax, 1
    mov rdi, 1
    mov rsi, msg
    mov rdx, len
    syscall
    mov rax, 60
    xor rdi, rdi
    syscall`;
const linuxPython = assemblyToHigh(linux64, 'Python');
assert.equal(linuxPython.code, 'msg = "RAMA\\n"\nprint(msg, end="")');
assert.deepEqual(linuxPython.warnings, []);
assert.doesNotMatch(linuxPython.code, /\b(?:rax|rdi|rsi|rdx|len)\b/i);
const linuxC = assemblyToHigh(linux64, 'C');
assert.match(linuxC.code, /printf\("RAMA\\n"\);/);
const linuxJava = assemblyToHigh(linux64, 'Java');
assert.match(linuxJava.code, /System\.out\.print\("RAMA\\n"\);/);

console.log('CodeBridge translator tests passed.');

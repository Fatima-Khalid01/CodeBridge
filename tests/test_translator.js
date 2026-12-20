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
assert.equal(linuxPython.code, 'print("RAMA")');
assert.deepEqual(linuxPython.warnings, []);
assert.doesNotMatch(linuxPython.code, /\b(?:rax|rdi|rsi|rdx|len)\b/i);
const linuxC = assemblyToHigh(linux64, 'C');
assert.match(linuxC.code, /printf\("RAMA\\n"\);/);
const linuxJava = assemblyToHigh(linux64, 'Java');
assert.match(linuxJava.code, /System\.out\.print\("RAMA\\n"\);/);


const linux32 = `section .data
message db "HELLO", 10
message_len equ $ - message
section .text
global _start
_start:
    mov eax, 4
    mov ebx, 1
    mov ecx, message
    mov edx, message_len
    int 80h
    mov eax, 1
    xor ebx, ebx
    int 80h`;
const linux32Python = assemblyToHigh(linux32, 'Python');
assert.equal(linux32Python.code, 'print("HELLO")');
assert.deepEqual(linux32Python.warnings, []);

const dos = `.model small
.data
message db "HELLO$"
.code
main:
    mov ax, @data
    mov ds, ax
    mov dx, message
    mov ah, 09h
    int 21h
    mov ax, 4c00h
    int 21h`;
const dosPython = assemblyToHigh(dos, 'Python');
assert.equal(dosPython.code, 'print("HELLO", end="")');
assert.deepEqual(dosPython.warnings, []);

const dosChar = `mov ah, 02h
mov dl, 65
int 21h
mov ax, 4c00h
int 21h`;
assert.equal(assemblyToHigh(dosChar, 'Python').code, 'print("A", end="")');

const unsupportedSyscall = `mov rax, 39
syscall`;
const unsupportedPython = assemblyToHigh(unsupportedSyscall, 'Python');
assert.doesNotMatch(unsupportedPython.code, /\b(?:rax|rdi|rsi|rdx)\s*=/i);
assert.ok(unsupportedPython.warnings.length > 0);

console.log('CodeBridge translator tests passed.');

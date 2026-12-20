const assert = require('node:assert/strict');
const { run } = require('../runner');

function expect(language, code, expected) {
  const result = run(code, language);
  if (result.error) console.log('GENERATED ' + language + ':\n' + result.generated);
  assert.equal(result.error, undefined, language + ' runtime error: ' + (result.error || ''));
  assert.equal(result.output, expected, language + ' output mismatch');
}

expect('Python', 'name = "Fatima"\nprint("Hello", name)', 'Hello Fatima');
expect('Python', 'total = 0\nfor i in range(1, 4):\n    total += i\nprint(total)', '6');
expect('Python', 'def add(a, b):\n    return a + b\nprint(add(4, 5))', '9');
expect('Python', 'nums = [1, 2]\nnums.append(3)\nprint(nums)', '[1, 2, 3]');
expect('Python', 'class Student:\n    def __init__(self, name):\n        self.name = name\n    def greet(self):\n        print("Hi", self.name)\ns = Student("Ayesha")\ns.greet()', 'Hi Ayesha');
expect('C', '#include <stdio.h>\nint main(void) {\n int x = 5;\n x++;\n printf("%d", x);\n return 0;\n}', '6');

expect('C', '#include <stdio.h>\nint add(int a, int b) {\n return a + b;\n}\nint main(void) {\n printf("%d", add(3, 4));\n return 0;\n}', '7');
globalThis.prompt = () => '42';
expect('C', '#include <stdio.h>\nint main(void) {\n int age;\n scanf("%d", &age);\n printf("%d", age);\n return 0;\n}', '42');
delete globalThis.prompt;

expect('Java', 'public class Main {\n public static void main(String[] args) {\n  System.out.println("Java OK");\n }\n}', 'Java OK');
expect('Java', 'class Student {\n String name;\n Student(String name) {\n  this.name = name;\n }\n void greet() {\n  System.out.println("Hi " + name);\n }\n}\npublic class Main {\n public static void main(String[] args) {\n  Student s = new Student("Ayesha");\n  s.greet();\n }\n}', 'Hi Ayesha');
expect('Java', 'public class Main {\n public static void main(String[] args) {\n  int[] values = {2, 3, 4};\n  System.out.println(values[1]);\n }\n}', '3');
const assembly = run('mov ax, 5\nadd ax, 3\nmov ah, 02h\nmov dl, 65\nint 21h\nhlt', 'Assembly');
assert.equal(assembly.error, undefined);
assert.equal(assembly.output, 'A');
const assemblyText = run('message db "Hello", "$"\nmov dx, message\nmov ah, 09h\nint 21h\nhlt', 'Assembly');
assert.equal(assemblyText.error, undefined);
assert.equal(assemblyText.output, 'Hello');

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
const linuxResult = run(linux64, 'Assembly');
assert.equal(linuxResult.error, undefined);
assert.equal(linuxResult.output, 'RAMA\n');

console.log('CodeBridge runner tests passed.');

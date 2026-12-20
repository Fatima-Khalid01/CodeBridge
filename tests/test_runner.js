const assert = require('node:assert/strict');
const { run } = require('../runner');

function expect(language, code, expected) {
  const result = run(code, language);
  assert.equal(result.error, undefined, language + ' runtime error: ' + (result.error || ''));
  assert.equal(result.output, expected, language + ' output mismatch');
}

expect('Python', 'name = "Fatima"\nprint("Hello", name)', 'Hello Fatima');
expect('Python', 'total = 0\nfor i in range(1, 4):\n    total += i\nprint(total)', '6');
expect('Python', 'def add(a, b):\n    return a + b\nprint(add(4, 5))', '9');
expect('Python', 'class Student:\n    def __init__(self, name):\n        self.name = name\n    def greet(self):\n        print("Hi", self.name)\ns = Student("Ayesha")\ns.greet()', 'Hi Ayesha');
expect('C', '#include <stdio.h>\nint main(void) {\n int x = 5;\n x++;\n printf("%d", x);\n return 0;\n}', '6');
expect('Java', 'public class Main {\n public static void main(String[] args) {\n  System.out.println("Java OK");\n }\n}', 'Java OK');
expect('Java', 'class Student {\n String name;\n Student(String name) {\n  this.name = name;\n }\n void greet() {\n  System.out.println("Hi " + name);\n }\n}\npublic class Main {\n public static void main(String[] args) {\n  Student s = new Student("Ayesha");\n  s.greet();\n }\n}', 'Hi Ayesha');
const assembly = run('mov ax, 5\nadd ax, 3\nmov ah, 02h\nmov dl, 65\nint 21h\nhlt', 'Assembly');
assert.equal(assembly.error, undefined);
assert.equal(assembly.output, 'A');
console.log('CodeBridge runner tests passed.');

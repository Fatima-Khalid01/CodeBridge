(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const source = $('sourceLang'), target = $('targetLang');
  const input = $('sourceCode'), output = $('outputCode');
  const status = $('status'), warnings = $('warnings'), consoleOutput = $('consoleOutput');

  const examples = {
    Python: `marks = 78
if marks >= 50:
    print("Passed")
else:
    print("Try again")

for number in range(1, 4):
    print(number * 2)`,
    C: `#include <stdio.h>
int main(void) {
    int marks = 78;
    if (marks >= 50) {
        printf("Passed\\n");
    } else {
        printf("Try again\\n");
    }
    for (int i = 1; i <= 3; i++) {
        printf("%d\\n", i * 2);
    }
    return 0;
}`,
    Java: `public class Main {
    public static void main(String[] args) {
        int marks = 78;
        if (marks >= 50) {
            System.out.println("Passed");
        } else {
            System.out.println("Try again");
        }
        for (int i = 1; i <= 3; i++) {
            System.out.println(i * 2);
        }
    }
}`,
    Assembly: `section .data
message db "CodeBridge Assembly example", "$"
section .text
global _start
_start:
    mov dx, message
    mov ah, 09h
    int 21h
    mov ax, 4c00h
    int 21h`
  };

  const oopExamples = {
    Python: `class Student:
    def __init__(self, name, marks):
        self.name = name
        self.marks = marks

    def show_result(self):
        if self.marks >= 50:
            print(f"{self.name} passed")
        else:
            print(f"{self.name} needs practice")

student = Student("Ayesha", 82)
student.show_result()`,
    Java: `class Student {
    String name;
    int marks;

    Student(String name, int marks) {
        this.name = name;
        this.marks = marks;
    }

    void showResult() {
        if (marks >= 50) {
            System.out.println(name + " passed");
        } else {
            System.out.println(name + " needs practice");
        }
    }
}

public class Main {
    public static void main(String[] args) {
        Student student = new Student("Ayesha", 82);
        student.showResult();
    }
}`,
    C: `#include <stdio.h>
struct Student {
    char name[30];
    int marks;
};
int main(void) {
    struct Student student = {"Ayesha", 82};
    if (student.marks >= 50) {
        printf("%s passed\\n", student.name);
    }
    return 0;
}`,
    Assembly: `; 8086 subroutine example
section .text
global _start
_start:
    mov ax, 5
    call double_value
    hlt
double_value:
    add ax, ax
    ret`
  };

  const lines = value => value ? value.split(/\r?\n/).length : 0;
  function setStatus(message, kind = '') { status.textContent = message; status.className = 'status ' + kind; }
  function sync() {
    $('sourceTag').textContent = source.value.toUpperCase();
    $('targetTag').textContent = target.value.toUpperCase();
    $('sourceCount').textContent = lines(input.value) + ' lines';
  }
  function showWarnings(items) {
    warnings.replaceChildren();
    warnings.hidden = !items.length;
    if (!items.length) return;
    const title = document.createElement('strong');
    title.textContent = 'Notes — review these before relying on the result:';
    const list = document.createElement('ul');
    items.forEach(item => { const li = document.createElement('li'); li.textContent = item; list.appendChild(li); });
    warnings.append(title, list);
  }
  function translate() {
    sync();
    if (!input.value.trim()) {
      output.value = ''; $('outputCount').textContent = 'No output';
      showWarnings([]); setStatus('Enter source code first.', 'error'); return false;
    }
    try {
      const result = window.CodeBridgeTranslator.translate(input.value, source.value, target.value);
      output.value = result.code;
      showWarnings(result.warnings || []);
      $('outputCount').textContent = lines(output.value) + ' lines';
      setStatus(result.warnings && result.warnings.length
        ? 'Translation created with notes. Review every marked section.'
        : 'Translation created. Review the output before using it.', 'success');
      return true;
    } catch (error) {
      output.value = ''; $('outputCount').textContent = 'Translation failed';
      showWarnings([]); setStatus('Translation error: ' + error.message, 'error'); return false;
    }
  }
  function execute(code, language, label) {
    if (!code.trim()) {
      consoleOutput.textContent = 'There is no code to run. Enter code or translate it first.';
      $('consoleTag').textContent = 'NOTHING TO RUN'; setStatus('No code found to run.', 'error'); return;
    }
    if (!window.CodeBridgeRunner) {
      consoleOutput.textContent = 'Runner failed to load. Refresh the page and try again.';
      setStatus('Execution engine is unavailable.', 'error'); return;
    }
    consoleOutput.textContent = 'Running locally…';
    $('consoleTag').textContent = 'RUNNING ' + language.toUpperCase();
    try {
      const result = window.CodeBridgeRunner.run(code, language);
      consoleOutput.textContent = result.error
        ? (result.output ? result.output + '\n\n' : '') + 'Runtime error: ' + result.error
        : result.output;
      const notes = result.warnings || [];
      showWarnings(notes);
      $('consoleTag').textContent = result.error ? 'RUNTIME ERROR' : 'FINISHED · ' + language.toUpperCase();
      setStatus(result.error ? 'Program stopped with an error. Check the console and notes.' : label + ' finished in the browser.', result.error ? 'error' : 'success');
    } catch (error) {
      consoleOutput.textContent = 'Runtime error: ' + (error.message || String(error));
      $('consoleTag').textContent = 'RUNTIME ERROR';
      setStatus('Program could not finish. Check the error details.', 'error');
    }
  }

  $('translateBtn').addEventListener('click', translate);
  $('runSourceBtn').addEventListener('click', () => execute(input.value, source.value, 'Source program'));
  $('runOutputBtn').addEventListener('click', () => {
    if (!output.value.trim() && !translate()) return;
    execute(output.value, target.value, 'Translated program');
  });
  $('exampleBtn').addEventListener('click', () => {
    input.value = examples[source.value] || examples.Python;
    output.value = ''; $('outputCount').textContent = 'Waiting for translation';
    sync(); showWarnings([]); setStatus(source.value + ' classroom example loaded.', 'success');
  });
  $('oopBtn').addEventListener('click', () => {
    if (source.value !== 'Python' && source.value !== 'Java') source.value = 'Java';
    input.value = oopExamples[source.value] || oopExamples.Java;
    output.value = ''; $('outputCount').textContent = 'Waiting for translation';
    sync(); showWarnings([]); setStatus(source.value + ' OOP / structured-data example loaded.', 'success');
  });
  $('clearBtn').addEventListener('click', () => {
    input.value = ''; output.value = ''; $('outputCount').textContent = 'Waiting for translation';
    sync(); showWarnings([]); setStatus('Workspace cleared.'); input.focus();
  });
  $('clearConsoleBtn').addEventListener('click', () => {
    consoleOutput.textContent = 'Console cleared. Run a program to see output.';
    $('consoleTag').textContent = 'OUTPUT WILL APPEAR HERE';
  });
  $('swapBtn').addEventListener('click', () => {
    const old = source.value; source.value = target.value; target.value = old;
    const code = input.value; input.value = output.value; output.value = code;
    sync(); $('outputCount').textContent = lines(output.value) + ' lines';
    showWarnings([]); setStatus('Languages and code panes swapped.');
  });
  $('copyBtn').addEventListener('click', async () => {
    if (!output.value) { setStatus('There is no translated output to copy.', 'error'); return; }
    try { await navigator.clipboard.writeText(output.value); setStatus('Translated code copied.', 'success'); }
    catch { output.focus(); output.select(); setStatus('Clipboard permission blocked. Press Ctrl+C to copy.'); }
  });
  $('pasteBtn').addEventListener('click', async () => {
    try { input.value = await navigator.clipboard.readText(); sync(); setStatus('Code pasted from clipboard.', 'success'); }
    catch { input.focus(); setStatus('Clipboard access blocked. Press Ctrl+V to paste.'); }
  });
  $('downloadBtn').addEventListener('click', () => {
    if (!output.value) { setStatus('Translate some code before downloading.', 'error'); return; }
    const ext = {Assembly:'asm',Python:'py',C:'c',Java:'java'}[target.value];
    const blob = new Blob([output.value], {type:'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = 'codebridge-output.' + ext; link.click(); URL.revokeObjectURL(url);
    setStatus('Translated code downloaded.', 'success');
  });
  [source, target].forEach(el => el.addEventListener('change', sync));
  input.addEventListener('input', () => { sync(); setStatus('Code changed. Translate or Run when ready.'); });
  sync();
})();
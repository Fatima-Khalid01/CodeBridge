(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const source = $('sourceLang'), target = $('targetLang');
  const input = $('sourceCode'), output = $('outputCode');
  const status = $('status'), warnings = $('warnings');
  const examples = {
    Assembly: `section .data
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
    int 80h`,
    Python: `total = 10
count = 5
total = total + count
total += 1`,
    C: `int main(void) {
    int total = 10;
    int count = 5;
    total = total + count;
    total++;
    return 0;
}`,
    Java: `public class Main {
    public static void main(String[] args) {
        int total = 10;
        int count = 5;
        total = total + count;
        total++;
    }
}`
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
    title.textContent = 'Translation notes — review before relying on the output:';
    const list = document.createElement('ul');
    items.forEach(item => { const li = document.createElement('li'); li.textContent = item; list.appendChild(li); });
    warnings.append(title, list);
  }
  function run() {
    sync();
    if (!input.value.trim()) { output.value = ''; $('outputCount').textContent = 'No output'; showWarnings([]); setStatus('Enter some source code first.', 'error'); return; }
    if (source.value === target.value) { output.value = input.value; showWarnings([]); setStatus('Source and target are the same. Code copied as-is.', 'success'); }
    else {
      try {
        const result = window.CodeBridgeTranslator.translate(input.value, source.value, target.value);
        output.value = result.code;
        showWarnings(result.warnings);
        setStatus(result.warnings.length ? 'Translation completed with notes. Review unsupported patterns.' : 'Translation completed. Review the output before using it.', 'success');
      } catch (error) { output.value = ''; showWarnings([]); setStatus('Translation error: ' + error.message, 'error'); }
    }
    $('outputCount').textContent = lines(output.value) + ' lines';
  }
  $('translateBtn').addEventListener('click', run);
  $('exampleBtn').addEventListener('click', () => { input.value = examples[source.value]; sync(); setStatus(source.value + ' example loaded.', 'success'); });
  $('clearBtn').addEventListener('click', () => { input.value = ''; output.value = ''; $('outputCount').textContent = 'Waiting for translation'; sync(); showWarnings([]); setStatus('Workspace cleared.'); input.focus(); });
  $('swapBtn').addEventListener('click', () => { const old = source.value; source.value = target.value; target.value = old; const code = input.value; input.value = output.value; output.value = code; sync(); $('outputCount').textContent = lines(output.value) + ' lines'; showWarnings([]); setStatus('Languages and code panes swapped.'); });
  $('copyBtn').addEventListener('click', async () => {
    if (!output.value) { setStatus('There is no output to copy.', 'error'); return; }
    try { await navigator.clipboard.writeText(output.value); setStatus('Translated code copied to clipboard.', 'success'); }
    catch { output.focus(); output.select(); setStatus('Clipboard permission blocked. Press Ctrl+C to copy the selected output.'); }
  });
  $('pasteBtn').addEventListener('click', async () => {
    try { input.value = await navigator.clipboard.readText(); sync(); setStatus('Code pasted from clipboard.', 'success'); }
    catch { input.focus(); setStatus('Clipboard access was blocked. Press Ctrl+V to paste your code.'); }
  });
  $('downloadBtn').addEventListener('click', () => {
    if (!output.value) { setStatus('Translate some code before downloading.', 'error'); return; }
    const ext = {Assembly: 'asm', Python: 'py', C: 'c', Java: 'java'}[target.value];
    const blob = new Blob([output.value], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = 'codebridge-output.' + ext; link.click(); URL.revokeObjectURL(url);
    setStatus('Output file downloaded.', 'success');
  });
  [source, target].forEach(el => el.addEventListener('change', sync));
  input.addEventListener('input', () => { sync(); setStatus('Code changed. Select Translate code to refresh the result.'); });
  sync();
})();
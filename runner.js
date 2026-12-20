/* CodeBridge local execution engine. No API, server, or AI service is used. */
(function (root) {
'use strict';
const number = v => { const n=Number(v); return Number.isFinite(n)?n:0; };
const show = v => v===null?'None':Array.isArray(v)?'['+v.map(show).join(', ')+']':typeof v==='object'?JSON.stringify(v):String(v);
function pyExpr(e, classes) {
 let s=e.trim();
 const tick=String.fromCharCode(96);
 s=s.replace(/\bf(['"])([\s\S]*?)\1/g,(_,q,b)=>tick+b.replace(/\{([^}]+)\}/g,tick+' + ($1) + '+tick)+tick);
 s=s.replace(/\bTrue\b/g,'true').replace(/\bFalse\b/g,'false').replace(/\bNone\b/g,'null').replace(/\band\b/g,'&&').replace(/\bor\b/g,'||').replace(/\bnot\s+/g,'!').replace(/\bis\s+not\b/g,'!==').replace(/\bis\b/g,'===').replace(/\bself\b/g,'this');
 classes.forEach(n=>{s=s.replace(new RegExp('\\b'+n+'\\s*\\(','g'),'new '+n+'(');});
 return s;
}
function pythonToJS(src) {
 const out=[], stack=[], classes=[], warnings=[];
 const lines=src.replace(/\t/g,'    ').split(/\r?\n/);
 const closeDeeper=n=>{while(stack.length&&stack[stack.length-1].level>n){stack.pop();out.push('}');}};
 for(const raw of lines){
  if(!raw.trim()||/^\s*#/.test(raw))continue;
  const level=(raw.match(/^ */)||[''])[0].length;
  let s=raw.trim().replace(/\s+#.*$/,'').trim(); if(!s)continue;
  if(/^elif\s+/.test(s)||/^else\s*:/.test(s)){
   closeDeeper(level);
   if(stack.length&&stack[stack.length-1].level===level&&stack[stack.length-1].kind==='branch'){
    stack.pop();
    out.push(/^else/.test(s)?'} else {':'} else if ('+pyExpr(s.replace(/^elif\s+/,'').replace(/:\s*$/,''),classes)+') {');
    stack.push({level,kind:'branch'});
   }else{warnings.push('Unmatched '+s);out.push('// '+s);}
   continue;
  }
  while(stack.length&&stack[stack.length-1].level>=level){stack.pop();out.push('}');}
  let m;
  if((m=s.match(/^class\s+([A-Za-z_]\w*)(?:\(([^)]+)\))?\s*:\s*$/))){classes.push(m[1]);out.push('class '+m[1]+(m[2]?' extends '+m[2].trim():'')+' {');stack.push({level,kind:'class'});continue;}
  if((m=s.match(/^def\s+([A-Za-z_]\w*)\s*\((.*?)\)\s*:\s*$/))){
   const method=stack.some(x=>x.kind==='class'&&x.level<level);
   let p=m[2].split(',').map(x=>x.trim()).filter(Boolean);if(method&&p[0]==='self')p.shift();
   out.push((method?'':'function ')+(method&&m[1]==='__init__'?'constructor':m[1])+'('+p.join(', ')+') {');stack.push({level,kind:'block'});continue;
  }
  if((m=s.match(/^if\s+(.+)\s*:\s*$/))){out.push('if ('+pyExpr(m[1],classes)+') {');stack.push({level,kind:'branch'});continue;}
  if((m=s.match(/^while\s+(.+)\s*:\s*$/))){out.push('while (__tick() && ('+pyExpr(m[1],classes)+')) {');stack.push({level,kind:'block'});continue;}
  if((m=s.match(/^for\s+(\w+)\s+in\s+range\((.*)\)\s*:\s*$/))){
   const a=m[2].split(',').map(x=>pyExpr(x,classes));let start='0',end=a[0]||'0',step='1';
   if(a.length===2){start=a[0];end=a[1];}if(a.length>2){start=a[0];end=a[1];step=a[2];}
   out.push('for(let '+m[1]+'='+start+'; ('+step+')>=0?'+m[1]+'<('+end+'): '+m[1]+'>'+ '('+end+'); '+m[1]+'+=('+step+')){__tick();');stack.push({level,kind:'block'});continue;
  }
  if((m=s.match(/^for\s+(\w+)\s+in\s+(.+)\s*:\s*$/))){out.push('for(const '+m[1]+' of '+pyExpr(m[2],classes)+'){__tick();');stack.push({level,kind:'block'});continue;}
  if(/^try\s*:/.test(s)){out.push('try {');stack.push({level,kind:'block'});continue;}
  if((m=s.match(/^except(?:\s+[\w.]+)?(?:\s+as\s+(\w+))?\s*:\s*$/))&&stack.length&&stack[stack.length-1].level===level){stack.pop();out.push('} catch ('+(m[1]||'error')+') {');stack.push({level,kind:'block'});continue;}
  if(s==='pass')continue;
  s=s.replace(/^raise\s+/,'throw ').replace(/super\(\)\.__init__/g,'super').replace(/\bself\b/g,'this');
  s=pyExpr(s,classes).replace(/^(\w+)\s*=\s*(?!=)(.+)$/,'var $1 = $2');
  out.push(s);
 }
 while(stack.length){stack.pop();out.push('}');}
 return {code:out.join('\n'),warnings};
}
function braceToJS(src,lang){
 const out=[],warnings=[];let depth=0,classDepth=0,className='';
 const strip=t=>t.replace(/\b(?:public|private|protected|static|final|abstract|synchronized|volatile|native)\s+/g,'');
 for(let s0 of src.replace(/\/\*[\s\S]*?\*\//g,'').split(/\r?\n/)){
  let s=s0.replace(/\/\/.*$/,'').trim();if(!s)continue;
  const isClassField=classDepth>0&&depth===1&&/^(?:int|double|float|long|short|char|boolean|String)\s+\w+\s*;$/.test(s);
  if(/^#include\b|^import\b|^package\b|^using\s+namespace\b|^@Override\b/.test(s))continue;
  if(/^public\s+class\s+/.test(s))s=s.replace(/^public\s+/,'');
  const cm=s.match(/^class\s+(\w+)/);if(cm)className=cm[1];
  if(/^(?:public\s+)?static\s+void\s+main\s*\(/.test(s))s=s.replace(/^(?:public\s+)?static\s+void\s+main\s*\([^)]*\)/,'main()');
  if(/^(?:int|void|double|float|long|short|char)\s+main\s*\(/.test(s))s=s.replace(/^(?:int|void|double|float|long|short|char)\s+main\s*\(\s*(?:void)?\s*\)/,'function main()');
  s=s.replace(/System\.out\.println\s*\(/g,'print(').replace(/System\.out\.print\s*\(/g,'print(').replace(/System\.out\.printf\s*\(/g,'cprint(').replace(/\bprintf\s*\(/g,'cprint(').replace(/\bputs\s*\(/g,'print(');
  s=s.replace(/Scanner\s+(\w+)\s*=\s*new\s+Scanner\s*\(System\.in\)\s*;/g,'var $1 = { nextInt: () => Number(input()), nextLine: () => input() };');
  s=s.replace(/for\s*\(\s*(?:int|long|short|var)\s+/g,'for (let ').replace(/for\s*\(\s*(?:String|char)\s+(\w+)\s*:\s*/g,'for (let $1 of ');
  s=s.replace(/\bnew\s+(?:int|double|float|boolean|String)\s*\[\s*(\d+)\s*\]/g,'Array($1).fill(0)');
  s=s.replace(/(?:int|double|float|long|short|byte|char|boolean|String)\s+(\w+)\s*\[\s*\]\s*=\s*\{/g,'let $1 = [');
  s=strip(s);
  const isClassField=classDepth>0&&depth===1&&/^(?:int|double|float|long|short|char|boolean|String)\s+\w+\s*;$/.test(s);
  let meth=null;
  if(classDepth>0&&className&&s.startsWith(className+'(')){
   const rawArgs=s.slice(className.length+1,s.indexOf(')'));
   const args=rawArgs.replace(/\b(?:int|double|float|long|short|char|boolean|String)\s+(\w+)/g,'$1');
   s='constructor('+args+')'+(s.includes('{')?' {':'');
  }else{meth=s.match(/^(?:void|int|double|float|long|short|char|boolean|String)\s+(\w+)\s*\(([^)]*)\)\s*(\{)?$/);}
  if(meth){const args=meth[2].replace(/\b(?:int|double|float|long|short|char|boolean|String)\s+(\w+)/g,'$1');const inClass=depth>0&&classDepth>0;const constructor=inClass&&meth[1]===className;s=(inClass?(constructor?'constructor':meth[1]):'function '+meth[1])+'('+args+')'+(meth[3]||'');}
  if(isClassField)s=s.replace(/^(?:int|double|float|long|short|char|boolean|String)\s+(\w+)\s*;$/,'$1;');
  else s=s.replace(/\b(?:int|double|float|long|short|char|boolean|String)\s+([A-Za-z_]\w*)/g,'let $1');
  s=s.replace(/^\s*return\s+0\s*;\s*$/,'return;');
  if(/\bscanf\s*\(/.test(s)){warnings.push('C scanf is not emulated; initialise the value directly or use Java Scanner.');s='// scanf not emulated';}
  if(/\bcout\s*<</.test(s)){warnings.push('C++ streams are not supported by this C/Java runner.');s='// C++ stream not supported';}
  out.push(s);
  const opens=(s.match(/\{/g)||[]).length,closes=(s.match(/\}/g)||[]).length;
  if(cm&&opens)classDepth+=opens-closes;else if(classDepth)classDepth+=opens-closes;
  depth+=opens-closes;if(depth<0)depth=0;if(classDepth<0)classDepth=0;
 }
 return {code:out.join('\n'),warnings};
}
function runAssembly(src,print,input){
 const labels=new Map(),mem=new Map(),p=[],r={AX:0,BX:0,CX:0,DX:0,SI:0,DI:0,BP:0,SP:0,IP:0},f={zf:false,sf:false,cf:false,of:false},stack=[];
 const clean=s=>s.replace(/;.*$/,'').trim();
 for(const raw of src.split(/\r?\n/)){const s=clean(raw);if(!s)continue;const d=s.match(/^(\w+)\s+(db|dw|dd|dq)\s+(.+)$/i);if(d){let v=d[3].trim();if(/^['"].*['"]$/.test(v))v=v.slice(1,-1);const a=v.split(',').map(x=>x.trim());mem.set(d[1],a.length===1?(/^-?\d+$/.test(a[0])?Number(a[0]):v):a.map(x=>/^-?\d+$/.test(x)?Number(x):x.replace(/^['"]|['"]$/g,'')));continue;}if(/^(section|global|extern|bits|default|org|segment|ends|\.model|\.stack)\b/i.test(s))continue;const l=s.match(/^(\w+):$/);if(l){labels.set(l[1],p.length);continue;}p.push(s);}
 const set=(k,v)=>{k=k.toUpperCase();v=Math.trunc(number(v));if(/^(AL|BL|CL|DL)$/.test(k)){const b=k[0]+'X';r[b]=(r[b]&0xff00)|(v&255);}else if(/^(AH|BH|CH|DH)$/.test(k)){const b=k[0]+'X';r[b]=(r[b]&255)|((v&255)<<8);}else if(k in r)r[k]=v&65535;};
 const get=k=>{k=k.toUpperCase();if(/^(AL|BL|CL|DL)$/.test(k))return r[k[0]+'X']&255;if(/^(AH|BH|CH|DH)$/.test(k))return(r[k[0]+'X']>>8)&255;return r[k];};
 const val=t=>{t=t.trim();if(/^-?\d+$/.test(t))return Number(t);if(/^[0-9a-f]+h$/i.test(t))return parseInt(t.slice(0,-1),16);if(/^\[.+\]$/.test(t))return mem.get(t.slice(1,-1))??0;const x=get(t);return x===undefined?(mem.get(t)??0):x;};
 const put=(d,v)=>{d=d.trim();if(/^\[.+\]$/.test(d))mem.set(d.slice(1,-1),v);else set(d,v);};
 const jump=o=>({JMP:true,JE:f.zf,JZ:f.zf,JNE:!f.zf,JNZ:!f.zf,JG:!f.zf&&f.sf===f.of,JGE:f.sf===f.of,JL:f.sf!==f.of,JLE:f.zf||f.sf!==f.of,JA:!f.cf&&!f.zf,JAE:!f.cf,JB:f.cf,JBE:f.cf||f.zf})[o]||false;
 let halted=false,steps=0;
 while(!halted&&r.IP<p.length){if(++steps>20000)throw Error('Assembly instruction limit reached; possible infinite loop.');const line=p[r.IP++],m=line.match(/^([A-Za-z]+)\s*(.*)$/);if(!m)continue;const op=m[1].toUpperCase(),a=m[2].split(',').map(x=>x.trim()),x=val(a[0]||'0'),y=val(a[1]||'0');
 if(op==='MOV'&&a.length===2)put(a[0],y);
 else if(['ADD','SUB','AND','OR','XOR'].includes(op)&&a.length===2){const z=op==='ADD'?number(x)+number(y):op==='SUB'?number(x)-number(y):op==='AND'?(x&y):op==='OR'?(x|y):(x^y);put(a[0],z);f.zf=(z&65535)===0;f.sf=!!(z&32768);f.cf=z<0||z>65535;}
 else if(['INC','DEC','NEG','NOT'].includes(op)&&a.length===1){const z=op==='INC'?x+1:op==='DEC'?x-1:op==='NEG'?-x:~x;put(a[0],z);f.zf=(z&65535)===0;f.sf=!!(z&32768);}
 else if(op==='CMP'&&a.length===2){const z=number(x)-number(y);f.zf=z===0;f.sf=z<0;f.cf=x<y;f.of=((x^y)&(x^z)&0x8000)!==0;}
 else if(['MUL','IMUL'].includes(op)){const z=r.AX*number(x);r.AX=z&65535;r.DX=(z>>>16)&65535;}
 else if(['DIV','IDIV'].includes(op)){if(!x)throw Error('Division by zero.');const z=r.AX;r.AX=Math.trunc(z/x)&65535;r.DX=Math.trunc(z%x)&65535;}
 else if(op==='PUSH')stack.push(x);else if(op==='POP')put(a[0],stack.pop()??0);
 else if(op==='CALL'&&labels.has(a[0])){stack.push(r.IP);r.IP=labels.get(a[0]);}else if(op==='RET'){if(stack.length)r.IP=stack.pop();else halted=true;}
 else if(op==='LOOP'&&labels.has(a[0])){r.CX=(r.CX-1)&65535;if(r.CX)r.IP=labels.get(a[0]);}
 else if(op.startsWith('J')&&labels.has(a[0])&&jump(op))r.IP=labels.get(a[0]);
 else if(op==='NOP'){}else if(op==='HLT')halted=true;
 else if(op==='INT'){const ah=get('AH'),dl=get('DL');if(x===0x21||x===21){if(ah===2)print(String.fromCharCode(dl));else if(ah===9)print(String(val('DX')).split('$')[0]);else if(ah===1)set('AL',(input('Input character:')||'\n').charCodeAt(0));else if(ah===0x4c)halted=true;}else if(x===0x10)print(String.fromCharCode(dl));else print('[INT '+show(x)+' not emulated]');}
 else if(op==='LEA'&&a.length===2)put(a[0],a[1].replace(/[\[\]]/g,''));else if(op==='CWD'||op==='CDQ')r.DX=(r.AX&0x8000)?65535:0;else throw Error('Unsupported Assembly instruction: '+line);
 }
 return {steps,warnings:['Educational 8086 subset simulator; segment registers, flags and DOS/BIOS services are simplified.']};
}
function run(source,language){
 const output=[],warnings=[],print=(...a)=>output.push(a.map(show).join(' ')),input=m=>typeof root.prompt==='function'?(root.prompt(m||'Program input:')??''):'';
 if(language==='Assembly'){const z=runAssembly(source,print,input);return{output:output.join('\n')||'(Program finished with no printed output.)',warnings:z.warnings,steps:z.steps};}
 const api={print,console:{log:print},input,range:(a,b,c)=>{if(b===undefined){b=a;a=0;}c=c===undefined?1:c;const x=[];if(!c)return x;for(let i=a;c>0?i<b:i>b;i+=c){x.push(i);if(x.length>20000)break;}return x;},len:x=>x==null?0:(x.length??Object.keys(x).length),str:String,int:x=>Math.trunc(Number(x)||0),float:x=>Number(x)||0,bool:Boolean,abs:Math.abs,round:(x,n=0)=>Number(Number(x).toFixed(n)),min:Math.min,max:Math.max,sum:x=>x.reduce((a,b)=>a+Number(b),0),cprint:(fmt,...args)=>{let i=0;output.push(String(fmt).replace(/%%|%[-+0-9.]*[dfs c]/g,m=>m==='%%'?'%':show(args[i++])));},__tick:(()=>{let n=0;return()=>{if(++n>30000)throw Error('Loop limit reached.');return true;};})()};
 const z=language==='Python'?pythonToJS(source):braceToJS(source,language);warnings.push(...z.warnings);
 try{const keys=Object.keys(api);new Function(...keys,z.code+'\n; if(typeof main==="function")main(); else if(typeof Main==="function" && Main.prototype.main) new Main().main();')(...keys.map(k=>api[k]));return{output:output.join('\n')||'(Program finished with no printed output.)',warnings,generated:z.code};}
 catch(e){return{output:output.join('\n'),warnings,error:e.message||String(e),generated:z.code};}
}
const api={run,pythonToJS,braceToJS,runAssembly};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.CodeBridgeRunner=api;
})(typeof window!=='undefined'?window:globalThis);
)):null;
  if(ctor){const args=ctor[1].replace(/\\b(?:int|double|float|long|short|char|boolean|String)\\s+(\\w+)/g,'$1');s='constructor('+args+')'+(ctor[2]||'');}
  const meth=ctor?null:s.match(/^(?:void|int|double|float|long|short|char|boolean|String)\s+(\w+)\s*\(([^)]*)\)\s*(\{)?$/);
  if(meth){const args=meth[2].replace(/\b(?:int|double|float|long|short|char|boolean|String)\s+(\w+)/g,'$1');const inClass=depth>0&&classDepth>0;const constructor=inClass&&meth[1]===className;s=(inClass?(constructor?'constructor':meth[1]):'function '+meth[1])+'('+args+')'+(meth[3]||'');}
  if(isClassField)s=s.replace(/^(?:int|double|float|long|short|char|boolean|String)\s+(\w+)\s*;$/,'$1;');
  else s=s.replace(/\b(?:int|double|float|long|short|char|boolean|String)\s+([A-Za-z_]\w*)/g,'let $1');
  s=s.replace(/^\s*return\s+0\s*;\s*$/,'return;');
  if(/\bscanf\s*\(/.test(s)){warnings.push('C scanf is not emulated; initialise the value directly or use Java Scanner.');s='// scanf not emulated';}
  if(/\bcout\s*<</.test(s)){warnings.push('C++ streams are not supported by this C/Java runner.');s='// C++ stream not supported';}
  out.push(s);
  const opens=(s.match(/\{/g)||[]).length,closes=(s.match(/\}/g)||[]).length;
  if(cm&&opens)classDepth+=opens-closes;else if(classDepth)classDepth+=opens-closes;
  depth+=opens-closes;if(depth<0)depth=0;if(classDepth<0)classDepth=0;
 }
 return {code:out.join('\n'),warnings};
}
function runAssembly(src,print,input){
 const labels=new Map(),mem=new Map(),p=[],r={AX:0,BX:0,CX:0,DX:0,SI:0,DI:0,BP:0,SP:0,IP:0},f={zf:false,sf:false,cf:false,of:false},stack=[];
 const clean=s=>s.replace(/;.*$/,'').trim();
 for(const raw of src.split(/\r?\n/)){const s=clean(raw);if(!s)continue;const d=s.match(/^(\w+)\s+(db|dw|dd|dq)\s+(.+)$/i);if(d){let v=d[3].trim();if(/^['"].*['"]$/.test(v))v=v.slice(1,-1);const a=v.split(',').map(x=>x.trim());mem.set(d[1],a.length===1?(/^-?\d+$/.test(a[0])?Number(a[0]):v):a.map(x=>/^-?\d+$/.test(x)?Number(x):x.replace(/^['"]|['"]$/g,'')));continue;}if(/^(section|global|extern|bits|default|org|segment|ends|\.model|\.stack)\b/i.test(s))continue;const l=s.match(/^(\w+):$/);if(l){labels.set(l[1],p.length);continue;}p.push(s);}
 const set=(k,v)=>{k=k.toUpperCase();v=Math.trunc(number(v));if(/^(AL|BL|CL|DL)$/.test(k)){const b=k[0]+'X';r[b]=(r[b]&0xff00)|(v&255);}else if(/^(AH|BH|CH|DH)$/.test(k)){const b=k[0]+'X';r[b]=(r[b]&255)|((v&255)<<8);}else if(k in r)r[k]=v&65535;};
 const get=k=>{k=k.toUpperCase();if(/^(AL|BL|CL|DL)$/.test(k))return r[k[0]+'X']&255;if(/^(AH|BH|CH|DH)$/.test(k))return(r[k[0]+'X']>>8)&255;return r[k];};
 const val=t=>{t=t.trim();if(/^-?\d+$/.test(t))return Number(t);if(/^[0-9a-f]+h$/i.test(t))return parseInt(t.slice(0,-1),16);if(/^\[.+\]$/.test(t))return mem.get(t.slice(1,-1))??0;const x=get(t);return x===undefined?(mem.get(t)??0):x;};
 const put=(d,v)=>{d=d.trim();if(/^\[.+\]$/.test(d))mem.set(d.slice(1,-1),v);else set(d,v);};
 const jump=o=>({JMP:true,JE:f.zf,JZ:f.zf,JNE:!f.zf,JNZ:!f.zf,JG:!f.zf&&f.sf===f.of,JGE:f.sf===f.of,JL:f.sf!==f.of,JLE:f.zf||f.sf!==f.of,JA:!f.cf&&!f.zf,JAE:!f.cf,JB:f.cf,JBE:f.cf||f.zf})[o]||false;
 let halted=false,steps=0;
 while(!halted&&r.IP<p.length){if(++steps>20000)throw Error('Assembly instruction limit reached; possible infinite loop.');const line=p[r.IP++],m=line.match(/^([A-Za-z]+)\s*(.*)$/);if(!m)continue;const op=m[1].toUpperCase(),a=m[2].split(',').map(x=>x.trim()),x=val(a[0]||'0'),y=val(a[1]||'0');
 if(op==='MOV'&&a.length===2)put(a[0],y);
 else if(['ADD','SUB','AND','OR','XOR'].includes(op)&&a.length===2){const z=op==='ADD'?number(x)+number(y):op==='SUB'?number(x)-number(y):op==='AND'?(x&y):op==='OR'?(x|y):(x^y);put(a[0],z);f.zf=(z&65535)===0;f.sf=!!(z&32768);f.cf=z<0||z>65535;}
 else if(['INC','DEC','NEG','NOT'].includes(op)&&a.length===1){const z=op==='INC'?x+1:op==='DEC'?x-1:op==='NEG'?-x:~x;put(a[0],z);f.zf=(z&65535)===0;f.sf=!!(z&32768);}
 else if(op==='CMP'&&a.length===2){const z=number(x)-number(y);f.zf=z===0;f.sf=z<0;f.cf=x<y;f.of=((x^y)&(x^z)&0x8000)!==0;}
 else if(['MUL','IMUL'].includes(op)){const z=r.AX*number(x);r.AX=z&65535;r.DX=(z>>>16)&65535;}
 else if(['DIV','IDIV'].includes(op)){if(!x)throw Error('Division by zero.');const z=r.AX;r.AX=Math.trunc(z/x)&65535;r.DX=Math.trunc(z%x)&65535;}
 else if(op==='PUSH')stack.push(x);else if(op==='POP')put(a[0],stack.pop()??0);
 else if(op==='CALL'&&labels.has(a[0])){stack.push(r.IP);r.IP=labels.get(a[0]);}else if(op==='RET'){if(stack.length)r.IP=stack.pop();else halted=true;}
 else if(op==='LOOP'&&labels.has(a[0])){r.CX=(r.CX-1)&65535;if(r.CX)r.IP=labels.get(a[0]);}
 else if(op.startsWith('J')&&labels.has(a[0])&&jump(op))r.IP=labels.get(a[0]);
 else if(op==='NOP'){}else if(op==='HLT')halted=true;
 else if(op==='INT'){const ah=get('AH'),dl=get('DL');if(x===0x21||x===21){if(ah===2)print(String.fromCharCode(dl));else if(ah===9)print(String(val('DX')).split('$')[0]);else if(ah===1)set('AL',(input('Input character:')||'\n').charCodeAt(0));else if(ah===0x4c)halted=true;}else if(x===0x10)print(String.fromCharCode(dl));else print('[INT '+show(x)+' not emulated]');}
 else if(op==='LEA'&&a.length===2)put(a[0],a[1].replace(/[\[\]]/g,''));else if(op==='CWD'||op==='CDQ')r.DX=(r.AX&0x8000)?65535:0;else throw Error('Unsupported Assembly instruction: '+line);
 }
 return {steps,warnings:['Educational 8086 subset simulator; segment registers, flags and DOS/BIOS services are simplified.']};
}
function run(source,language){
 const output=[],warnings=[],print=(...a)=>output.push(a.map(show).join(' ')),input=m=>typeof root.prompt==='function'?(root.prompt(m||'Program input:')??''):'';
 if(language==='Assembly'){const z=runAssembly(source,print,input);return{output:output.join('\n')||'(Program finished with no printed output.)',warnings:z.warnings,steps:z.steps};}
 const api={print,console:{log:print},input,range:(a,b,c)=>{if(b===undefined){b=a;a=0;}c=c===undefined?1:c;const x=[];if(!c)return x;for(let i=a;c>0?i<b:i>b;i+=c){x.push(i);if(x.length>20000)break;}return x;},len:x=>x==null?0:(x.length??Object.keys(x).length),str:String,int:x=>Math.trunc(Number(x)||0),float:x=>Number(x)||0,bool:Boolean,abs:Math.abs,round:(x,n=0)=>Number(Number(x).toFixed(n)),min:Math.min,max:Math.max,sum:x=>x.reduce((a,b)=>a+Number(b),0),cprint:(fmt,...args)=>{let i=0;output.push(String(fmt).replace(/%%|%[-+0-9.]*[dfs c]/g,m=>m==='%%'?'%':show(args[i++])));},__tick:(()=>{let n=0;return()=>{if(++n>30000)throw Error('Loop limit reached.');return true;};})()};
 const z=language==='Python'?pythonToJS(source):braceToJS(source,language);warnings.push(...z.warnings);
 try{const keys=Object.keys(api);new Function(...keys,z.code+'\n; if(typeof main==="function")main();')(...keys.map(k=>api[k]));return{output:output.join('\n')||'(Program finished with no printed output.)',warnings,generated:z.code};}
 catch(e){return{output:output.join('\n'),warnings,error:e.message||String(e),generated:z.code};}
}
const api={run,pythonToJS,braceToJS,runAssembly};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.CodeBridgeRunner=api;
})(typeof window!=='undefined'?window:globalThis);

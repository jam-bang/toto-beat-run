// src/의 조각들을 하나의 index.html로 조립한다: node build.js
const fs = require('fs'), path = require('path');
const r = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
let s = r('shell.html');
for (const [k, f] of [['/*CORE*/', 'core.js'], ['/*AUDIO*/', 'audio.js'], ['/*APP*/', 'app.js']]) s = s.replace(k, () => r(f));
fs.writeFileSync(path.join(__dirname, 'index.html'), s);
console.log('index.html', s.length, 'bytes');

'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const src = path.join(__dirname, 'src');
const dist = path.join(__dirname, 'dist');
fs.mkdirSync(dist, { recursive: true });
for (const file of ['index.html', 'styles.css', 'app.js']) {
  fs.copyFileSync(path.join(src, file), path.join(dist, file));
}
// A second, self-contained build for local opening/sharing. Hash only these
// exact source files in CSP; still no remote connections or arbitrary code.
const css = fs.readFileSync(path.join(src, 'styles.css'), 'utf8');
const js = fs.readFileSync(path.join(src, 'app.js'), 'utf8');
const hash = value => 'sha256-' + createHash('sha256').update(value).digest('base64');
if (/<\/style/i.test(css) || /<\/script/i.test(js)) throw new Error('Unexpected closing tag in inline bundle source.');
const standalone = fs.readFileSync(path.join(src, 'index.html'), 'utf8')
  .replace("style-src 'self'", "style-src 'self' '" + hash(css) + "'")
  .replace("script-src 'self'", "script-src 'self' '" + hash(js) + "'")
  .replace('<link rel="stylesheet" href="styles.css">', () => '<style>' + css + '</style>')
  .replace('<script src="app.js" defer></script>', () => '')
  .replace('</body>', () => '<script>' + js + '</script></body>');
fs.writeFileSync(path.join(dist, 'VLP-Staff-Demo.html'), standalone);
console.log('Standalone prototype built:', dist);

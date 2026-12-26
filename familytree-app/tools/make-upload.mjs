// Collects what the web hosting needs into dist/upload. Runs at the end of "npm run build".
import { cpSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
const out = 'dist/upload';
rmSync(out, { recursive: true, force: true });
mkdirSync(out + '/storage', { recursive: true });
cpSync('dist/familytree/browser', out, { recursive: true });
cpSync('api', out + '/api', { recursive: true });
mkdirSync(out + '/config');
for (const f of ['config/.htaccess', 'config/config.example.php', 'storage/.htaccess']) copyFileSync(f, `${out}/${f}`);
copyFileSync('hosting.htaccess', out + '/.htaccess');
console.log('Ready to upload: dist/upload');

// アプリ用に Web ファイルを www/ にコピーする (Capacitor の webDir)
import { cpSync, rmSync, mkdirSync } from 'node:fs';

const FILES = ['index.html', 'privacy.html', 'style.css', 'manifest.webmanifest', 'js', 'vendor', 'icons'];
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const f of FILES) cpSync(f, `www/${f}`, { recursive: true });
console.log('www/ を作成しました');

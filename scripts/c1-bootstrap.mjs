import { brotliDecompressSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

const expectedSha256 = '84111f4051aab43d18d365108bf75c9e7e746c339384e443f4e1d135b9c1d954';
const expectedFiles = 41;
const encoded = readFileSync(resolve('.c1/runtime.tar.br.b64'), 'utf8').trim();
const packed = Buffer.from(encoded, 'base64');
const actualSha256 = createHash('sha256').update(packed).digest('hex');
if (actualSha256 !== expectedSha256) throw new Error(`Runtime archive SHA-256 mismatch: ${actualSha256}`);
const tar = brotliDecompressSync(packed);
const blockSize = 512;
const text = (buf) => buf.toString('utf8').replace(/\0.*$/s, '');
let offset = 0;
let extracted = 0;
const root = resolve('.');
while (offset + blockSize <= tar.length) {
  const h = tar.subarray(offset, offset + blockSize);
  if (h.every((x) => x === 0)) break;
  const name = text(h.subarray(0, 100));
  const prefix = text(h.subarray(345, 500));
  const relative = (prefix ? `${prefix}/${name}` : name).replaceAll('\\\\', '/');
  const sizeText = text(h.subarray(124, 136)).trim();
  const size = sizeText ? Number.parseInt(sizeText, 8) : 0;
  const type = String.fromCharCode(h[156] || 48);
  if (!relative || relative.startsWith('/') || relative.split('/').some((p) => p === '..' || p === '.')) throw new Error(`Unsafe archive path: ${relative}`);
  const target = resolve(root, relative);
  if (target !== root && !target.startsWith(root + sep)) throw new Error(`Path escaped root: ${relative}`);
  const dataStart = offset + blockSize;
  const dataEnd = dataStart + size;
  if (dataEnd > tar.length) throw new Error(`Truncated tar entry: ${relative}`);
  if (type === '5') mkdirSync(target, { recursive: true });
  else if (type === '0' || type === '\0' || type === '7') {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, tar.subarray(dataStart, dataEnd));
    extracted++;
  } else throw new Error(`Unsupported archive entry type ${type} for ${relative}`);
  offset = dataStart + Math.ceil(size / blockSize) * blockSize;
}
if (extracted !== expectedFiles) throw new Error(`Expected ${expectedFiles} files, extracted ${extracted}`);
for (const required of ['package.json', 'package-lock.json', 'index.html', 'src/main.js', 'src/rigid-body-3d.js', 'vite.config.js', 'vercel.json']) {
  try { readFileSync(resolve(required)); } catch { throw new Error(`Required runtime file missing: ${required}`); }
}
console.log(`[SUMO500 C1] SHA-256 verified; ${extracted} source files extracted.`);

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();

async function assembleAsset(name, chunkCount, outputPath, expectedBytes) {
  const chunks = [];
  for (let index = 0; index < chunkCount; index += 1) {
    const chunkPath = path.join(root, 'scripts', 'brand-source', `${name}-${String(index).padStart(2, '0')}.b64`);
    chunks.push(await readFile(chunkPath, 'utf8'));
  }

  const base64 = chunks.join('').replace(/\\s+/g, '');
  const bytes = Buffer.from(base64, 'base64');

  if (bytes.length !== expectedBytes) {
    throw new Error(`${name}: expected ${expectedBytes} bytes, got ${bytes.length}`);
  }
  if (bytes.subarray(0, 4).toString('ascii') !== 'RIFF'
    || bytes.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error(`${name}: assembled file is not a valid WebP image`);
  }

  const destination = path.join(root, outputPath);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  process.stdout.write(`Prepared ${outputPath} (${bytes.length} bytes)\\n`);
}

// These are the two exact images supplied by the project owner, losslessly
// chunked in the repository for source control and assembled before Vite builds.
await assembleAsset('full-logo', 7, 'public/brand/studymate-full-logo.webp', 19954);
await assembleAsset('robot-avatar', 5, 'public/brand/studymate-chatbot-avatar.webp', 14364);

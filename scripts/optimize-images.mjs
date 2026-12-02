import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const inputDir = path.resolve('src/assets/images');
const outputDir = path.resolve('public/optimized');
const widths = [480, 768, 1200, 1600];
const supported = new Set(['.jpg', '.jpeg', '.png', '.webp']);

await fs.mkdir(outputDir, { recursive: true });
let converted = 0;

async function walk(directory) {
  let entries;
  try { entries = await fs.readdir(directory, { withFileTypes: true }); }
  catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(fullPath));
    else if (supported.has(path.extname(entry.name).toLowerCase())) files.push(fullPath);
  }
  return files;
}

for (const file of await walk(inputDir)) {
  const metadata = await sharp(file).metadata();
  const base = path.basename(file, path.extname(file)).replace(/[^a-zA-Z0-9_-]/g, '-');
  const targetWidths = widths.filter((candidate) => !metadata.width || candidate <= metadata.width);\n  if (targetWidths.length === 0 && metadata.width) targetWidths.push(metadata.width);\n  for (const width of targetWidths) {
    await sharp(file).resize({ width, withoutEnlargement: true }).avif({ quality: 55 }).toFile(path.join(outputDir, `${base}-${width}.avif`));
    await sharp(file).resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(outputDir, `${base}-${width}.webp`));
    converted += 2;
  }
}
console.log(`Image pipeline generated ${converted} AVIF/WebP variants from ${inputDir}.`);

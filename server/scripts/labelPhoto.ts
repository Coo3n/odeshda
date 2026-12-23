// Manual check of the naming step: sends one photo to OpenAI and prints the labels that come back.
// Use it after you change the wording, the model or the tags (src/garmentLabels.ts, ../shared/garmentVocabulary.ts).
// Run it in the server/ folder:
//
//   npm run label-photo -- path/to/photo.jpg
//
// This makes one real call to OpenAI with the key from .env. It costs less than 0.05 cents.

import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { labelGarmentAtOpenAi } from '../src/garmentLabels.ts';

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const photoFile = process.argv[2];
const mimeType = photoFile ? MIME_TYPES[extname(photoFile).toLowerCase()] : undefined;
if (!photoFile || !mimeType) {
  console.error('Usage: npm run label-photo -- <photo.jpg, photo.png or photo.webp>');
  process.exit(1);
}

const started = Date.now();
const result = await labelGarmentAtOpenAi({ bytes: readFileSync(photoFile), mimeType });
console.log(result);
console.log(`OpenAI took ${((Date.now() - started) / 1000).toFixed(1)} seconds.`);

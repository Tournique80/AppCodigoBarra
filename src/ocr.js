import { createWorker } from 'tesseract.js';
import { parseTarjaTexts } from './parser.js';

let workerPromise;

async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      logger: (message) => {
        if (typeof onProgress === 'function' && message.status) {
          onProgress(message);
        }
      }
    });
  }
  return workerPromise;
}

async function fileToCanvas(file) {
  const bitmap = await createImageBitmap(file);
  const maxSide = Math.max(bitmap.width, bitmap.height);
  const scale = maxSide < 1400 ? 1400 / maxSide : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    const contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.25 + 128));
    data[i] = data[i + 1] = data[i + 2] = contrasted;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export async function recognizeImage(file, onProgress) {
  const worker = await getWorker(onProgress);
  const texts = [];

  await worker.setParameters({
    tessedit_pageseg_mode: '6',
    tessedit_char_whitelist: ''
  });
  const original = await worker.recognize(file);
  texts.push(original.data.text || '');

  await worker.setParameters({
    tessedit_char_whitelist: '0123456789 '
  });
  const digits = await worker.recognize(file);
  texts.push(digits.data.text || '');
  await worker.setParameters({
    tessedit_char_whitelist: ''
  });

  const parsed = parseTarjaTexts(texts);
  const strong = parsed && (parsed.upc || String(parsed.campana).length >= 3);
  if (!strong) {
    const canvas = await fileToCanvas(file);
    const enhanced = await worker.recognize(canvas);
    texts.push(enhanced.data.text || '');
  }

  return texts;
}

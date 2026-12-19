import JsBarcode from 'jsbarcode';

const FORMAT_MAP = {
  UPC: 'UPC',
  EAN13: 'EAN13',
  CODE128: 'CODE128',
  ITF: 'ITF'
};

export function renderBarcode(svg, value, format = 'UPC') {
  svg.innerHTML = '';
  JsBarcode(svg, value, {
    format: FORMAT_MAP[format] || 'CODE128',
    lineColor: '#000000',
    background: '#ffffff',
    width: 2.4,
    height: 140,
    displayValue: true,
    fontSize: 20,
    textMargin: 6,
    margin: 18,
    marginTop: 16,
    marginBottom: 12,
    flat: true
  });
}

export function downloadBarcodePng(svg, filename) {
  const xml = new XMLSerializer().serializeToString(svg);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const image = new Image();

  return new Promise((resolve, reject) => {
    image.onload = () => {
      const scale = 3;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, image.width * scale);
      canvas.height = Math.max(1, image.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url);
        if (!blob) {
          reject(new Error('No se pudo crear el PNG'));
          return;
        }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        resolve();
      }, 'image/png');
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo rasterizar el código'));
    };
    image.src = url;
  });
}

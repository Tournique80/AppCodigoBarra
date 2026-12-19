# Tarja de pallet

PWA móvil en español para **Vidrala Chile**. Genera el UPC-A de 12 dígitos de cada pallet y permite pistolearlo directo desde la pantalla del celular.

Sitio: [https://tournique80.github.io/AppCodigoBarra/](https://tournique80.github.io/AppCodigoBarra/)

Enlace público: https://tournique80.github.io/AppCodigoBarra/

## Uso

1. En **Tarja**, elige la línea (`11`, `12`, `13`, `51`, `52`, `53`) e ingresa campaña y pallet, o toma una foto de la tarja.
2. El código se arma así: `0` + línea (2) + campaña (4) + pallet (4) + dígito verificador GS1.
3. Usa **Pantalla completa** para escanear con fondo blanco, o **Descargar PNG**.
4. En **Código libre** puedes generar Code 128, ITF, EAN-13 o UPC-A.

El historial queda solo en `localStorage` del navegador.

## Desarrollo

```bash
npm install
npm test
npm run dev
npm run build
```

La app se publica en GitHub Pages con base `/AppCodigoBarra/`.

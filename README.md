# I Love You · Adviento 2026

Un jardín de rosas ASCII con un corazón 3D que dice «te quiero» en 114 idiomas.
Al tocar el corazón se abre un calendario de adviento 3D con 24 regalos (del 1 al 24 de diciembre).

Hecho con **React + Vite** (JavaScript). El jardín usa WebGL2 directamente y el calendario usa **three.js**,
que se descarga aparte, solo cuando se necesita.

## Desarrollo

```bash
npm install
npm run dev       # http://localhost:5173 (con --host para abrirlo desde el iPhone en la misma red wifi)
npm run lint
npm run build     # genera /docs
npm run preview   # sirve /docs para revisarlo
```

## Publicar en GitHub Pages (desde la rama)

La compilación queda en la carpeta **`docs/`**, que **sí se sube al repo**.

1. `npm run build`
2. Commit y push de todo, incluida la carpeta `docs/`.
3. En GitHub: **Settings → Pages → Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: **main** · carpeta **/docs** → **Save**
4. En uno o dos minutos queda en `https://k4zzu.github.io/Cata_adviento_2026/`.

Cada vez que cambies algo: `npm run build`, commit y push. GitHub Pages se actualiza solo.

> `base: './'` en `vite.config.js` usa rutas relativas, así que funciona aunque cambies el nombre del repo.

## Editar el contenido

- **Regalos, textos, fotos por día y canciones:** `src/data/regalos.json`
- **Fotos:** `public/fotos/` (se citan como `fotos/fXX.jpg` en el JSON)
- **Canción del día 12:** `public/audio/se-fue-la-luz.mp3`. En `regalos.json`, `cancion.audio` hace que suene aquí mismo (sin YouTube) y `cancion.adelanto` define el pedacito que suena al tocar la caja musical (`inicio` y `duracion` en segundos)
- **Frases del corazón:** `src/data/idiomas.json`

## Modo prueba

Los regalos se desbloquean según la fecha del teléfono (1–24 de diciembre de 2026). Para verlos todos antes:

- abre la página con `?prueba` al final de la URL, o
- toca 7 veces seguidas el título «Para Cata» dentro del calendario, o
- pon `"prueba": true` en `regalos.json` (¡vuelve a ponerlo en `false` antes de publicar!).

Los regalos abiertos y los vales canjeados se guardan en el navegador (`localStorage`). Si abres regalos
probando en el iPhone de Cata, quedan marcados como abiertos.

## Pensado para iPhone 13

- WebGL2 (Safari 15+), resolución limitada a DPR 2 y ~4,2 MP para cuidar batería y memoria.
- Respeta el notch y la barra de inicio (`viewport-fit=cover` + `safe-area-inset`).
- El sonido suena aunque el interruptor de silencio esté activado (truco del audio mudo en bucle).
- Sin rebote de scroll ni zoom accidental; botones táctiles de 44 px.
- Se puede **agregar a la pantalla de inicio** (Compartir → Agregar a inicio) y abre a pantalla completa con su ícono.
- Si iOS descarta el contexto WebGL en segundo plano, la página se recarga sola.

## Estructura

```
index.html                 metadatos, íconos y fuentes
vite.config.js             salida en docs/, base relativa, target Safari 15
public/                    fotos, íconos, manifest, .nojekyll
src/
  main.jsx, App.jsx
  components/Garden.jsx    monta el jardín (React solo maneja el DOM)
  garden/
    GardenEngine.js        corazón 3D, post-proceso, entrada, HUD
    rose.js                rosa ASCII (port de ROSE/rose.py)
    shaders.js             GLSL
    iosAudio.js            desbloqueo de audio en iPhone
  advent/
    adviento.js            calendario 3D (three.js r160), carga diferida
    adviento.css
  data/                    regalos.json, idiomas.json
```

# Mejorador de imágenes con IA · EDITABLESGRAFICOS

Herramienta exclusiva de **EDITABLESGRAFICOS** para mejorar la calidad de cualquier imagen (también de Pinterest) y agrandarla **x2** o **x3** con inteligencia artificial.

- **IA:** [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (`realesr-general-x4v3`), entrenado con imágenes reales dañadas: compresión, ruido y desenfoque.
- **Todo corre en el navegador:** las imágenes no se suben a ningún servidor y no hay costo por imagen.
- **Rápida:** usa la placa de video con **WebGPU** (Chrome y Edge). Si el equipo no tiene WebGPU, usa el procesador con varios núcleos.
- **Lista para imprimir:** descarga en PNG o JPG con los **dpi guardados en el archivo** (300, 150 o 600).

---

## Publicarla en GitHub Pages (sin programar)

1. Entra a [github.com/new](https://github.com/new) y crea un repositorio, por ejemplo `mejorador-imagenes-ia`.
   - **Público:** GitHub Pages es gratis.
   - **Privado:** GitHub Pages requiere un plan pago (GitHub Pro o superior).
2. En el repositorio nuevo, haz clic en **«uploading an existing file»** (o **Add file → Upload files**).
3. Descomprime el ZIP en tu computadora y **arrastra todo el contenido de la carpeta** (no la carpeta misma) a la página de GitHub. Deben quedar `index.html`, `README.md` y las carpetas `css`, `js`, `assets`, `models` y `vendor` en la raíz del repositorio.
   - Incluye también los archivos `.nojekyll` y `coi-serviceworker.js`. Si tu sistema oculta `.nojekyll` (empieza con punto), activa «mostrar archivos ocultos» o créalo después en GitHub con **Add file → Create new file**, con ese nombre y vacío.
4. Haz clic en **Commit changes**.
5. Ve a **Settings → Pages**. En *Build and deployment* elige **Source: Deploy from a branch**, **Branch: `main`** y la carpeta **`/ (root)`**. Guarda.
6. En 1 o 2 minutos la app queda publicada en:
   `https://TU-USUARIO.github.io/mejorador-imagenes-ia/`

> El archivo más grande, `vendor/ort/ort-wasm-simd-threaded.jsep.wasm`, pesa unos 21 MB. Entra en el límite de 25 MB de la carga por la web de GitHub.

### Con Git, desde la terminal

```bash
cd mejorador-imagenes-ia
git init
git add .
git commit -m "Mejorador de imágenes con IA"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/mejorador-imagenes-ia.git
git push -u origin main
```

Después activa GitHub Pages como en el paso 5.

---

## Probarla en tu computadora

La app **no funciona abriendo `index.html` con doble clic**, porque el navegador bloquea la carga de la IA desde archivos locales. Para probarla sin publicarla, abre una terminal en la carpeta y ejecuta:

```bash
python -m http.server 8000
```

Luego abre `http://localhost:8000` en Chrome o Edge.

---

## Cómo se usa

1. **Carga la imagen:** arrástrala, elígela o pégala con **Ctrl+V**. En Pinterest: clic derecho → «Copiar imagen».
2. **Elige qué hacer:** *Mejorar* (mismo tamaño), *x2* o *x3*.
3. **Limpieza:** *Suave* (conserva textura), *Media* (recomendada) o *Fuerte* (para imágenes muy dañadas). Los ajustes rápidos *Pinterest / web*, *Foto buena*, *Ilustración* y *Muy dañada* configuran todo de una vez.
4. **Nitidez extra** y **contraste y color automático** son opcionales.
5. Compara con el deslizador, usa **100%** para ver el detalle y **descarga**.

**Primera vez:** el modelo de IA (unos 5 MB) y el motor se descargan una sola vez. Después el navegador los guarda y abre más rápido.

---

## Navegadores

| Navegador | Motor | Velocidad |
|---|---|---|
| Chrome / Edge (versión 113 o más nueva) | WebGPU (placa de video) | Rápida |
| Firefox / Safari, o equipos sin WebGPU | Procesador (varios núcleos) | Más lenta |

El texto debajo del botón **Descargar** indica qué motor se está usando.

**Límite:** imágenes de hasta unos 2500 × 2500 px de entrada. La IA trabaja internamente a x4 y luego reduce a x1, x2 o x3 con alta calidad.

---

## Estructura

```
index.html                 Página principal
css/estilos.css            Estilos
js/app.js                  Lógica: carga, IA, comparador, descarga con dpi
assets/                    Logo y favicon de EDITABLESGRAFICOS
models/                    Real-ESRGAN en formato ONNX (3 niveles de limpieza)
  realesr-general-x4v3-suave.onnx
  realesr-general-x4v3-media.onnx
  realesr-general-x4v3-fuerte.onnx
vendor/ort/                ONNX Runtime Web 1.22.0 (motor de IA)
coi-serviceworker.js       Activa el modo multihilo en GitHub Pages
.nojekyll                  Evita que GitHub Pages procese los archivos
THIRD_PARTY_LICENSES.md    Licencias de los componentes externos
```

Los tres modelos son la misma red de Real-ESRGAN con distinta mezcla de los pesos oficiales `realesr-general-x4v3` y `realesr-general-wdn-x4v3`. Es el mismo método que usa Real-ESRGAN para su opción de reducción de ruido (*Suave* = 0, *Media* = 0,5, *Fuerte* = 1).

---

## Licencias

- **La app** (diseño, código y marca): © EDITABLESGRAFICOS. Todos los derechos reservados.
- **Real-ESRGAN:** licencia BSD-3-Clause, permite uso comercial.
- **ONNX Runtime Web:** licencia MIT.
- **coi-serviceworker:** licencia MIT.

Los textos completos están en [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

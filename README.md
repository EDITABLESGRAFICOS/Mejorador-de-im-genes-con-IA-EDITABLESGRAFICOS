# Mejorador de imágenes con IA · EDITABLESGRAFICOS

Herramienta exclusiva de **EDITABLESGRAFICOS** para mejorar la calidad de cualquier imagen (también de Pinterest), agrandarla **x2** o **x3** y **quitarle el fondo** con inteligencia artificial.

- **Acceso con usuario y contraseña** (Supabase Auth). Tú creas y borras los usuarios desde el panel de Supabase.
- **IA:** [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (`realesr-general-x4v3`), entrenado con imágenes reales dañadas: compresión, ruido y desenfoque.
- **Todo corre en el navegador:** las imágenes no se suben a ningún servidor y no hay costo por imagen.
- **Rápida:** usa la placa de video con **WebGPU** (Chrome y Edge). Si el equipo no tiene WebGPU, usa el procesador con varios núcleos.
- **Quitar fondo:** recorte con IA ([U²-Net](https://github.com/xuebinqin/U-2-Net)) más varita mágica, quitar color, pincel inteligente y limpieza automática. Descarga en PNG transparente **sin semitransparencias**, listo para DTF.
- **Lista para imprimir:** descarga en PNG o JPG con los **dpi guardados en el archivo** (300, 150 o 600).

**El orden recomendado:**
- **Parte A:** configurar Supabase y completar `js/config.js`.
- **Parte B:** subir todo a GitHub y activar GitHub Pages.
- **Parte C:** cargar la dirección de GitHub en Supabase y crear los usuarios.

---

## Parte A · Configurar Supabase (el sistema de usuarios)

Supabase tiene un plan gratuito que alcanza de sobra para esta app. Puedes usar un proyecto que ya tengas (por ejemplo, el de DTF Studio) o crear uno nuevo.

### A1. Crear el proyecto (solo si no usas uno existente)

1. Entra a [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**.
2. Elige un nombre (por ejemplo `editablesgraficos`), una contraseña para la base de datos (guárdala) y la región **São Paulo**, que es la más cercana. Toca **Create new project** y espera 1 o 2 minutos.

### A2. Permitir el ingreso con email y contraseña

3. Menú de la izquierda: **Authentication** → **Sign In / Providers**.
4. Verifica que **Email** esté activado (lo está por defecto).

### A3. Impedir que cualquiera se registre solo

5. En la misma página, **desactiva «Allow new users to sign up»** y guarda.
   Así, solo tú creas usuarios desde el panel.

### A4. Obtener los datos de conexión

6. Toca el botón **Connect** (arriba), o ve a **Project Settings** → **Data API** y **API Keys**.
7. Copia estos dos valores:
   - **Project URL:** algo como `https://abcdxyz.supabase.co`.
   - **Publishable key** (empieza con `sb_publishable_…`). En proyectos antiguos se llama **anon public key** y empieza con `eyJ…`. Cualquiera de las dos sirve.

> **No uses la «secret key» ni la «service_role key».** Esas sí son privadas y nunca deben ir en la app.

### A5. Completar `js/config.js`

8. Abre `js/config.js` con un editor de texto (el Bloc de notas sirve) y reemplaza los valores de ejemplo:

```js
supabase: {
  url: "https://abcdxyz.supabase.co",
  anonKey: "sb_publishable_xxxxxxxxxxxxxxxx"
},
```

9. Guarda el archivo.

> **¿Es seguro publicar esa clave?** Sí. La publishable/anon key está pensada para usarse en páginas web y no da acceso de administrador. Lo que protege el ingreso son los usuarios y contraseñas.

---

## Parte B · Subir a GitHub y publicar

1. Entra a [github.com/new](https://github.com/new) y crea un repositorio, por ejemplo `mejorador-imagenes-ia`.
   - **Público:** GitHub Pages es gratis.
   - **Privado:** GitHub Pages requiere un plan pago (GitHub Pro o superior).
   - **No marques** «Add a README file».
2. En el repositorio nuevo, haz clic en **«uploading an existing file»**.
3. Abre la carpeta `mejorador-imagenes-ia` en tu computadora, **selecciona todo su contenido** (Ctrl+A / Cmd+A) y **arrástralo** a la página de GitHub. Arrastra el contenido, **no la carpeta**.
4. Espera a que cargue todo. El archivo más grande pesa unos 21 MB y puede tardar 1 o 2 minutos. Toca **Commit changes**.
5. Verifica que `index.html`, `css`, `js`, `assets`, `models` y `vendor` estén **directamente en la lista principal** del repositorio.
6. **Archivo oculto `.nojekyll`:** casi seguro no se subió, porque empieza con punto. Créalo así: **Add file → Create new file**, nombre `.nojekyll`, contenido vacío, **Commit changes**.
7. **Settings → Pages** → *Source:* «Deploy from a branch» → *Branch:* `main` y `/ (root)` → **Save**.
8. En 1 o 2 minutos aparece arriba: **«Your site is live at https://TU-USUARIO.github.io/mejorador-imagenes-ia/»**.

### Con Git, desde la terminal (alternativa)

```bash
cd mejorador-imagenes-ia
git init
git add .
git commit -m "Mejorador de imágenes con IA"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/mejorador-imagenes-ia.git
git push -u origin main
```

---

## Parte C · Dirección del sitio y usuarios

### C1. Cargar la dirección de tu app (para recuperar contraseñas)

1. En Supabase: **Authentication** → **URL Configuration**.
2. En **Site URL** escribe la dirección de tu app, por ejemplo `https://TU-USUARIO.github.io/mejorador-imagenes-ia/`. Toca **Save**.
3. En **Redirect URLs** → **Add URL**, agrega esa misma dirección. Si vas a probar en tu computadora, agrega también `http://localhost:8000/`.

Si ese proyecto de Supabase ya lo usa DTF Studio con otra Site URL, no la cambies: agrega la del mejorador solo en **Redirect URLs**.

### C2. Crear usuarios

1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. Tienes dos formas de crearlos:
   - **Con nombre de usuario corto:** email `juan@editablesgraficos.app` y una contraseña de al menos 6 caracteres. La persona ingresa escribiendo solo **`juan`**.
   - **Con su email real:** por ejemplo `cliente@gmail.com`. Ingresa escribiendo el email completo, y puede usar **«¿Olvidaste tu contraseña?»** para crear una nueva por correo.
3. **Marca «Auto Confirm User»**. Si no lo marcas, el usuario no podrá ingresar hasta confirmar su email, y los nombres cortos no reciben correos.
4. Toca **Create user**.

El dominio `editablesgraficos.app` es solo un formato interno para los nombres cortos: no necesitas tener ese dominio ni recibe correos. Si quieres usar otro, cámbialo en `dominioUsuarios` dentro de `js/config.js`.

### C3. Administrar usuarios

En **Authentication → Users**, abre el menú de cada usuario:
- **Delete user:** le quitas el acceso.
- **Send password recovery:** le llega un enlace para crear una contraseña nueva. Solo sirve para usuarios con email real.

Para cambiar la contraseña de un usuario con nombre corto, bórralo y vuelve a crearlo con la contraseña nueva.

### C4. Dos cosas a tener en cuenta del plan gratuito

- **Pausa por inactividad:** Supabase pausa los proyectos gratuitos que pasan unos 7 días sin uso. Si pasa, el login muestra «Sin conexión…». Entra al panel de Supabase y toca **Restore project**.
- **Correos de recuperación:** el servidor de correo incluido envía pocos emails por hora. Para mandar muchos, Supabase permite configurar tu propio servidor de correo (SMTP) en **Authentication → Emails**.

---

## Probarla en tu computadora

La app **no funciona abriendo `index.html` con doble clic**, porque el navegador bloquea la carga de la IA desde archivos locales. Para probarla sin publicarla, abre una terminal en la carpeta y ejecuta:

```bash
python -m http.server 8000
```

Luego abre `http://localhost:8000` en Chrome o Edge.

---

## Cómo se usa

1. **Ingresa** con tu usuario y contraseña. «Recordarme en este equipo» mantiene la sesión abierta.
2. **Carga la imagen:** arrástrala, elígela o pégala con **Ctrl+V**. En Pinterest: clic derecho → «Copiar imagen».
3. **Elige qué hacer:** *Mejorar* (mismo tamaño), *x2* o *x3*.
4. **Limpieza:** *Suave* (conserva textura), *Media* (recomendada) o *Fuerte* (para imágenes muy dañadas). Los ajustes rápidos *Pinterest / web*, *Foto buena*, *Ilustración* y *Muy dañada* configuran todo de una vez.
5. Compara con el deslizador, usa **100%** para ver el detalle y **descarga**.
6. **Quitar fondo (opcional):** en el panel «Quitar fondo», toca el botón. Se aplica a la imagen mejorada si ya la generaste; si no, a la original. Después ajusta:
   - **Recorte:** más bajo conserva más figura; más alto quita más fondo.
   - **Borde:** contrae o expande el contorno (por defecto −1 px, para que no quede halo del fondo).
   - **Varita:** clic en una zona y se borra (o recupera) todo lo conectado de color parecido.
   - **Color:** clic en un color y se aplica a ese color en toda la imagen (ideal para los huecos de letras como O, A o B).
   - **Pincel:** solo afecta a los colores parecidos al que tocaste al empezar el trazo, así no se come el diseño.
   - **Limpieza automática:** «Quitar motas» borra puntitos sueltos y «Rellenar huecos» cierra agujeros chicos dentro de la figura.
   - **Alt+clic** hace la acción contraria, **Ctrl+Z** deshace y «Ver sobre» muestra el recorte sobre cuadros, blanco o negro.
   
   El PNG se descarga sin semitransparencias: cada píxel es 100% visible o 100% transparente.
7. **Salir** (arriba a la derecha) cierra la sesión.

**Primera vez:** el modelo de IA (unos 5 MB; el de quitar fondo, otros 4,5 MB) y el motor se descargan una sola vez. Después el navegador los guarda y abre más rápido.

---

## Qué protege el login y qué no

El login impide **usar la app** sin un usuario válido, y te permite dar y quitar acceso cuando quieras. Pero como GitHub Pages solo sirve archivos, **los archivos del repositorio siguen siendo públicos**: alguien con conocimientos técnicos podría descargarlos directamente desde GitHub. Para cerrar también los archivos haría falta otro tipo de alojamiento, como Cloudflare Pages con Cloudflare Access.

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
index.html                 Página principal (pantalla de ingreso + app)
css/estilos.css            Estilos
js/config.js               ← Tus datos de Supabase (completar antes de publicar)
js/auth.js                 Login, cierre de sesión y recuperación de contraseña
js/app.js                  La app: carga, IA, comparador y descarga con dpi
js/quitar-fondo.js         Quitar fondo: recorte con IA, varita, color, pincel y limpieza
assets/                    Logo y favicon de EDITABLESGRAFICOS
models/                    Real-ESRGAN en formato ONNX (3 niveles de limpieza)
                           y u2netp.onnx (U²-Netp, para quitar fondo)
vendor/ort/                ONNX Runtime Web 1.22.0 (motor de IA)
vendor/supabase/           Supabase JS 2.120.0 (login)
coi-serviceworker.js       Activa el modo multihilo en GitHub Pages
.nojekyll                  Evita que GitHub Pages procese los archivos
THIRD_PARTY_LICENSES.md    Licencias de los componentes externos
```

Los tres modelos son la misma red de Real-ESRGAN con distinta mezcla de los pesos oficiales `realesr-general-x4v3` y `realesr-general-wdn-x4v3`. Es el mismo método que usa Real-ESRGAN para su opción de reducción de ruido (*Suave* = 0, *Media* = 0,5, *Fuerte* = 1).

---

## Problemas frecuentes

| Mensaje | Solución |
|---|---|
| «Falta configurar Supabase en js/config.js» | Completa `js/config.js` (paso A5) y vuelve a subirlo a GitHub. |
| «La app no está bien configurada (clave de Supabase)» | Revisa que copiaste bien la Project URL y la publishable/anon key. |
| «Usuario o contraseña incorrectos» | Revisa el usuario en Supabase → Authentication → Users. |
| «Tu usuario todavía no está confirmado» | En Supabase, créalo de nuevo marcando «Auto Confirm User» (paso C2). |
| «Sin conexión a internet (o el proyecto de Supabase está pausado)» | Revisa la conexión, o entra a Supabase y toca **Restore project**. |
| El enlace de recuperación lleva a otra página | Revisa la Site URL y las Redirect URLs (paso C1). |

---

## Licencias

- **La app** (diseño, código y marca): © EDITABLESGRAFICOS. Todos los derechos reservados.
- **Real-ESRGAN:** licencia BSD-3-Clause, permite uso comercial.
- **U²-Net (quitar fondo):** licencia Apache-2.0, permite uso comercial.
- **ONNX Runtime Web:** licencia MIT.
- **Supabase JS:** licencia MIT.
- **coi-serviceworker:** licencia MIT.

Los textos completos están en [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

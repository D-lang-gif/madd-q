# MADD-Q · RMV · Séptimo Ángel

Motor Algorítmico de Diagnóstico y Dictamen para taller eléctrico-mecánico. Acceso privado.

- `index.html`: pantalla de acceso (entrar / registrarse).
- `app.enc`: la aplicación, cifrada con AES-256-GCM. La llave **no** está en este repositorio; el servidor de acceso (Cloudflare Worker) la entrega sólo a usuarios válidos.
- Los registros llegan al servidor de acceso como «pendiente» y los aprueba el administrador desde Ajustes.
- Funciona sin internet después de la primera entrada en el equipo.

Los datos del taller se guardan en el propio dispositivo. Sin analítica ni monitoreo.

## Estructura
- `site/`: lo que se publica (pantalla de acceso + `app.enc` cifrada).
- `binarios.json`: imágenes PNG en base64 (el repositorio sólo guarda texto); `scripts/materializar.js` las reconstruye al publicar.
- `.github/workflows/pages.yml`: publica `site/` en GitHub Pages.

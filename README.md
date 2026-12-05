# MADD-Q · RMV · Séptimo Ángel

Motor Algorítmico de Diagnóstico y Dictamen para taller eléctrico-mecánico. Aplicación web (PWA) abierta: no pide contraseña para usarla.

- Diagnóstico bayesiano, códigos OBD-II/J1939, calculadoras eléctricas, equipos y dictamen imprimible.
- Funciona sin internet después de la primera carga.
- Los datos del taller se guardan en el propio dispositivo. Sin analítica ni monitoreo.
- «Registrarse» envía una solicitud (como *pendiente*) a un servidor propio (Cloudflare Worker + KV); la administración de solicitudes está protegida en el servidor con credencial de administrador, que **no** está en este repositorio.

## Estructura
- `site/`: lo que se publica en GitHub Pages (la app, abierta).
- `binarios.json`: imágenes PNG en base64 (el repositorio sólo guarda texto); `scripts/materializar.js` las reconstruye al publicar.
- `.github/workflows/pages.yml`: publica `site/` en GitHub Pages.

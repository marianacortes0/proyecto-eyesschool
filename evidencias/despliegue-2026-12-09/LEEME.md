# Prueba en vivo del despliegue · 09/12/2026

Prueba desde fuera de los despliegues reales, sin contraseñas y sin crear datos
(solo logins fallidos y envíos que la validación rechaza antes de la API).

| Servicio | Resultado |
| --- | --- |
| Web de producción (proyecto-eyesschool.vercel.app, `main` del PR #64) | **34 de 34** comprobaciones pasan ([produccion-resultados.txt](produccion-resultados.txt)) |
| API nueva (apieyesschool2, Brazil South) | 44 de 44 rutas de la web existen ([api-contrato-rutas.txt](api-contrato-rutas.txt)); login fallido 401, sin token 401, registro inválido 422 |
| Web de QA (qaeyesschool.netlify.app) | 404: el sitio ya no existe |
| API de QA (chilecentral) | 500 en todo lo que usa la base de datos |
| API de producción anterior (canadacentral) | 503 / 403 «Site Disabled» |

Antes del merge, la misma prueba en producción daba 13 de 21 (Vercel publicaba `main` del 18/06/2026).

## Repetirla

```bash
npx playwright install chromium        # una vez
npm run qa:vivo -- https://proyecto-eyesschool.vercel.app evidencias/<carpeta>
node scripts/contrato-rutas.mjs https://<api>/openapi.json
```

## Pendiente

- La prueba e2e con los cinco roles (`npm run e2e`) necesita `QA_PASSWORD` en `.env.test.local` y un entorno de pruebas con base de datos.
- La API no valida los caracteres de nombres, documento ni teléfono, y su CORS admite cualquier origen (`*`).
- Confirmar en Vercel que `NEXT_PUBLIC_API_URL` es la API nueva (desde fuera no se puede ver).

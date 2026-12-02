# Activos físicos de TI

Este módulo registra bienes físicos del área de TI (mouse, mousepad, monitores, hubs, cargadores y accesorios) y su historial de asignaciones. Es independiente de `Inventario.jsx`, que conserva el inventario técnico de PCs y laptops.

## Archivos incluidos

- `src/pages/ActivosTI.jsx`: pantalla del módulo.
- `supabase/migrations/20261202150000_create_activos_ti.sql`: catálogo e historial, con validación de empresa.
- `supabase/functions/activos-ti/index.ts`: API que verifica identidad Microsoft, rol y empresa antes de leer o cambiar datos.
- `supabase/migrations/20261202170000_add_activos_ti_comentarios.sql`: comentarios guardados por colaborador.
- `supabase/migrations/20261202220000_auto_codigo_activo.sql`: secuencia y trigger para crear códigos automáticos.
- `supabase/functions/activos-ti/README.md`: configuración de verificación JWT.

## Conectar al proyecto principal

La copia de trabajo disponible para esta sesión no incluye `src/App.jsx`, `src/components/Layout.jsx`, `src/Config/authConfig.js`, `supabase/config.toml` ni los archivos de entorno. Por eso el componente aún no está conectado al menú de la aplicación principal. Al integrar en el repositorio completo:

1. Copiar los archivos listados arriba respetando sus rutas.
2. Aplicar la migración SQL en el proyecto Supabase.
3. Agregar a `supabase/config.toml`:

   ```toml
   [functions.activos-ti]
   enabled = true
   verify_jwt = false
   ```

   La función valida por sí misma el token de Microsoft consultando Graph y luego comprueba el permiso activo en `accesos_empresa`.

4. Confirmar que `src/lib/supabase.js` exporta el cliente Supabase usado por el resto del frontend y que el login Microsoft solicita el permiso delegado `User.Read` para validar al usuario con Graph. Nunca guardar la service role key en el navegador.
5. Agregar la pantalla a la navegación existente e importarla desde `src/pages/ActivosTI.jsx`:

   ```jsx
   <ActivosTI empresaUsuario={empresaUsuario} esAdminGlobal={rol === "admin_global"} />
   ```

   Para usuarios `ti_empresa`, pasar su empresa autorizada y dejar `esAdminGlobal={false}`. El servidor vuelve a imponer el alcance de empresa y no confía en el filtro visual.
6. Desplegar la función `activos-ti` y publicar el frontend.

## Alcance inicial

La pantalla usa la tabla `colaboradores` como padrón maestro: presenta una card para cada colaborador, aunque aún no tenga asignaciones. En cada card se pueden asignar activos y agregar comentarios persistentes. Los códigos se generan en la base de datos por empresa y categoría, por ejemplo `AUR-MOU-001`; el formulario ya no los pide manualmente. También permite registrar devoluciones, actualizar el estado cuando no hay una asignación vigente y revisar el historial reciente. Los comentarios quedan en `activos_ti_comentarios`, relacionados con `colaboradores.id` y validados por empresa.

# Función activos-ti

Esta función verifica el token de Microsoft con Graph y autoriza únicamente usuarios activos con rol admin_global o ti_empresa. Las cuentas ti_empresa solo consultan y modifican datos de su propia empresa.

Añade esta sección a supabase/config.toml:

```toml
[functions.activos-ti]
enabled = true
verify_jwt = false
```

La verificación JWT de Supabase se desactiva para que la función pueda recibir el token Microsoft; la identidad y los permisos se validan dentro de la función.

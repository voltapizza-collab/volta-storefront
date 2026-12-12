# ENT-03 — tiendas sin horarios

11 de diciembre de 2026. Publicada y verificada en producción.

## Regla aprobada

«Carta visible, pedidos bloqueados hasta configurar horarios». Sin al menos una fila válida de `StoreHours`, no se admiten pedidos inmediatos ni programados. Antes, una tienda sin filas aceptaba pedidos inmediatos a cualquier hora y generaba franjas de respaldo 14:00–23:30, con margen de 30 minutos.

La disponibilidad y los requisitos para abrir recepción comparten la validación de las filas existentes. No se crean campos, tablas, migraciones, horarios por defecto ni copias entre pizzerías. Se conserva el editor «Horarios» de cada sucursal.

## Comportamiento

- El servidor deriva `hoursConfigured: false`, disponibilidad deshabilitada y cero franjas. Para una tienda activa con recepción habilitada, devuelve `hours_missing`; los cierres manuales y la inactividad mantienen su prioridad.
- Checkout devuelve HTTP 409 `store_hours_not_configured` para ese estado, con tarjeta o efectivo y también con una programación antigua. Conserva las validaciones antes de crear el pedido y dentro de la transacción.
- Entrada y carta explican «Horario pendiente de confirmar». El carrito conserva sus productos, marca, moneda y destino; el pago y la confirmación de programación quedan deshabilitados.
- El backoffice y el control compartido de recepción explican cómo resolverlo desde «Horarios», en ES/EN/IT/FR/PT, incluso para tiendas antiguas cuya recepción sigue habilitada.
- Al guardar franjas válidas, la disponibilidad se recalcula. No se abre automáticamente la recepción ni se eliminan pausas o cierres.
- Revisión del 13 de diciembre de 2026. El cálculo anterior de «Cierra en» solo alimentaba un registro de depuración. [INI-02](storefront-service-close.md) retira ese cálculo y muestra el cierre del turno real únicamente cuando procede.
- Los resúmenes de mutaciones que no cargan la relación `hours` no inventan un estado de horario ausente; las lecturas completas sí calculan la disponibilidad.

## Impacto en producción, consulta de solo lectura

12 sucursales de 11 negocios: 6 sin franjas válidas. Solo **Demo Central / volta-demo (id 5)** tiene activa la tienda y habilitada la recepción sin horarios. Tras publicar, su disponibilidad efectiva bloquea pedidos hasta que se guarden sus horarios reales. No se han inventado ni modificado horarios para evitar ese efecto. Esta tienda existente se usa como caso de prueba; el cambio se aplica a todas las sucursales del SaaS.

Las otras cinco están inactivas o tienen recepción cerrada: Asomasima TR (7), Pizza Planet (8), Napolit TM (10), Pizzería_name S.L (11) y sdfdsfs (12). El inventario refleja la lectura del 11 de diciembre, no garantiza el estado futuro.

## Validación

- Backend: 66 pruebas aprobadas de disponibilidad, apertura, pausas, checkout, Stripe, selección de tienda y avisos. Cubren ausencia/filas inválidas, horarios parciales, medianoche, horario de verano, restauración y bloqueo antes de crear pedidos o sesiones de pago.
- Frontend: 29 pruebas aprobadas en cuatro suites (la suite de programación se repitió después de corregir un selector de prueba ambiguo). Incluyen retirada de horarios con carrito abierto, error del servidor tras la última consulta, recuperación y textos de recepción en cinco idiomas.
- Compilación de producción con `CI=true` correcta.
- Navegador local a 320 px: carta y carrito accesibles, explicación visible, pago bloqueado, programación sin franjas y confirmación deshabilitada. Guardar horarios en la tienda de prueba B recupera el pago manteniendo Pizza B y total de 14 USD. Componentes reales y cálculo real del backend con API de prueba; sin pedidos ni cobros.
- El servidor y la entrada de QA se retiraron antes de compilar. Evidencia del workspace: `outputs/ent03-hours-audit.json`, `outputs/storefront-ent03-validacion.json` y `outputs/ent03-sin-horarios-movil.jpg`.

## Publicación y comprobación en producción

Backend `df3b669`, Railway `93b7dd99-1985-4ab6-b2ba-19a9872b0d84`, publicado primero; storefront `c4b11ca`, Railway `fc0d0b3c-aa50-42be-a0e1-582f4338bb99`, después. Ambos SUCCESS. Producción sirve `main.3912462c.js` y `main.28e5b2ef.css`.

- Disponibilidad comprobada por API en las 12 sucursales: las seis sin horarios tienen cero franjas y pedidos bloqueados; cierres manuales e inactividad conservados. En Demo Central, cuatro solicitudes de checkout con una línea incompleta no comprable, tarjeta/efectivo y sin fecha/con fecha antigua, responden 409 `store_hours_not_configured`. Sin pedidos ni sesiones de pago.
- Configuración pública de los 11 negocios comparada sin cambios; consulta directa de horarios y estados de las 12 sucursales también idéntica antes/después.
- Usuario autoriza expresamente aceptar términos en Demo y MyCrushPizza. Se acepta el diálogo de Demo; MyCrushPizza ya permite entrar y no lo vuelve a solicitar.
- Demo Central a 320 px: carta visible y aviso de horarios pendientes. Añadir una unidad a su carrito conserva marca, recogida, moneda EUR y total de 13,89 EUR. Pago deshabilitado. Programación sin franjas, fechas y confirmación deshabilitadas. Volver conserva el producto. Se retira solo esa unidad y se verifica carrito vacío, como estaba inicialmente.
- MyCrushPizza: se conserva el carrito existente de Anchoas Lovers, 10,99 EUR, recogida en Plaza Diario y programación del 11 de diciembre a las 14:30 Europe/Madrid. Franjas visibles 14:30–23:30, pago habilitado y regreso al carrito sin alterarlo. No se pulsa pagar ni confirmar una compra.
- La nota `storefrontMissingHoursAnnouncementDraft` se activa después de estas comprobaciones con backend `f392d9f`, en ES/EN/IT/FR/PT. Doce pruebas del catálogo aprobadas.

Evidencia del workspace: `outputs/storefront-ent03-publicacion.json`, `outputs/ent03-production-config-check.json`, `outputs/ent03-production-full-check.json`, `outputs/ent03-hours-after.json`, `outputs/ent03-produccion-carrito-demo.jpg`, `outputs/ent03-produccion-carta-demo.jpg` y `outputs/ent03-produccion-carrito-mycrushpizza.jpg`. La recuperación al guardar horarios se verificó localmente; no se modificaron horarios en producción. No se verificó un pago real.

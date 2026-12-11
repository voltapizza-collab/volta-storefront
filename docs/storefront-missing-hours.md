# ENT-03 — tiendas sin horarios

11 de diciembre de 2026. Implementada y comprobada localmente; pendiente de publicación.

## Regla aprobada

«Carta visible, pedidos bloqueados hasta configurar horarios». Sin al menos una fila válida de `StoreHours`, no se admiten pedidos inmediatos ni programados. Antes, una tienda sin filas aceptaba pedidos inmediatos a cualquier hora y generaba franjas de respaldo 14:00–23:30, con margen de 30 minutos.

La disponibilidad y los requisitos para abrir recepción comparten la validación de las filas existentes. No se crean campos, tablas, migraciones, horarios por defecto ni copias entre pizzerías. Se conserva el editor «Horarios» de cada sucursal.

## Comportamiento

- El servidor deriva `hoursConfigured: false`, disponibilidad deshabilitada y cero franjas. Para una tienda activa con recepción habilitada, devuelve `hours_missing`; los cierres manuales y la inactividad mantienen su prioridad.
- Checkout devuelve HTTP 409 `store_hours_not_configured` para ese estado, con tarjeta o efectivo y también con una programación antigua. Conserva las validaciones antes de crear el pedido y dentro de la transacción.
- Entrada y carta explican «Horario pendiente de confirmar». El carrito conserva sus productos, marca, moneda y destino; el pago y la confirmación de programación quedan deshabilitados.
- El backoffice y el control compartido de recepción explican cómo resolverlo desde «Horarios», en ES/EN/IT/FR/PT, incluso para tiendas antiguas cuya recepción sigue habilitada.
- Al guardar franjas válidas, la disponibilidad se recalcula. No se abre automáticamente la recepción ni se eliminan pausas o cierres.
- Se oculta «Cierra en» cuando no hay horarios. El cálculo anterior de ese contador para tiendas con horarios no forma parte de este cambio y sigue pendiente de alinearse con el cierre real de cada sucursal.
- Los resúmenes de mutaciones que no cargan la relación `hours` no inventan un estado de horario ausente; las lecturas completas sí calculan la disponibilidad.

## Impacto en producción, consulta de solo lectura

12 sucursales de 11 negocios: 6 sin franjas válidas. Solo **Demo Central / volta-demo (id 5)** está activa y con recepción habilitada sin horarios. Al publicar, dejará de aceptar pedidos hasta que se guarden sus horarios reales. No se han inventado ni modificado horarios para evitar ese efecto.

Las otras cinco están inactivas o tienen recepción cerrada: Asomasima TR (7), Pizza Planet (8), Napolit TM (10), Pizzería_name S.L (11) y sdfdsfs (12). El inventario refleja la lectura del 11 de diciembre, no garantiza el estado futuro.

## Validación

- Backend: 66 pruebas aprobadas de disponibilidad, apertura, pausas, checkout, Stripe, selección de tienda y avisos. Cubren ausencia/filas inválidas, horarios parciales, medianoche, horario de verano, restauración y bloqueo antes de crear pedidos o sesiones de pago.
- Frontend: 29 pruebas aprobadas en cuatro suites (la suite de programación se repitió después de corregir un selector de prueba ambiguo). Incluyen retirada de horarios con carrito abierto, error del servidor tras la última consulta, recuperación y textos de recepción en cinco idiomas.
- Compilación de producción con `CI=true` correcta.
- Navegador local a 320 px: carta y carrito accesibles, explicación visible, pago bloqueado, programación sin franjas y confirmación deshabilitada. Guardar horarios en la tienda de prueba B recupera el pago manteniendo Pizza B y total de 14 USD. Componentes reales y cálculo real del backend con API de prueba; sin pedidos ni cobros.
- El servidor y la entrada de QA se retiraron antes de compilar. Evidencia del workspace: `outputs/ent03-hours-audit.json`, `outputs/storefront-ent03-validacion.json` y `outputs/ent03-sin-horarios-movil.jpg`.

## Publicación pendiente

Publicar backend y después storefront cuando se solicite. Comprobar el efecto previsto sobre Demo Central y revisar en producción las tiendas con/sin horarios, conservando su configuración. La nota `storefrontMissingHoursAnnouncementDraft` está preparada en cinco idiomas y permanece fuera del feed hasta verificar la publicación. No se han cambiado configuraciones ni publicado esta entrega.

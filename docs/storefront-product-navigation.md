# PRO-01 — acciones de producto y revisión del plan

11 de diciembre de 2026. Publicada y verificada en producción.

## Cambio

«Volver al menú» cierra la selección sin añadir al carrito. «Añadir · importe» conserva el alta existente y el formato de `Partner.currency`. Se aplica a producto, promoción, mitad y mitad y armado personalizado; «Cantidad» y «Tamaño» sustituyen las etiquetas inglesas.

Tras añadir aparece una confirmación fija en pantalla con cantidad, nombre e importe de esa línea del carrito, visible aunque la carta esté desplazada. No es el total final con descuentos o envío: «Ver pedido» conserva ese cálculo. El aviso es una región accesible, se puede cerrar y desaparece al abrir otra selección o el carrito. Solo se conserva en memoria dentro del contexto existente de partner/sucursal; no crea almacenamiento ni configuración.

Las selecciones incompletas indican tamaño, base o ingrediente pendiente. Las promociones señalan la categoría y cantidad que falta usando sus reglas actuales. Los constructores conservan la selección de bases, sus permisos, el catálogo, extras, ingredientes, precios y validaciones del servidor. Volver no confirma una receta; el constructor sigue reiniciando la selección al abrirse, como antes.

## Comprobación

- 25 pruebas frontend de cuatro suites: producto/retorno/añadido y aislamiento entre negocios; ingredientes y armado; moneda; liquidación/disponibilidad. Incluye la repetición final de la suite de ingredientes.
- 12 pruebas del catálogo de avisos del backend.
- Compilación de producción con `CI=true` correcta; `git diff --check` sin errores.
- Navegador local con componentes reales, dos negocios EUR/USD y modos comercial/Volta. Volver conserva el pedido; añadir incrementa y muestra confirmación; otra pizzería no hereda ese aviso. Botones, total y mensajes de mitad y mitad y armado revisados a 320 px.
- Sin llamadas de pago ni pedidos reales. La entrada y API de prueba se excluyen de la compilación.

## Publicación y comprobación en producción

Backend `62799e4` publicado primero (Railway `b57539ce-e7fd-4b0c-89df-fd8d658144b0`, SUCCESS), seguido por storefront `d454f74` (`0033d841-4ad6-4043-852e-7ddf4cde88e3`, SUCCESS). La revisión detectó que el aviso podía quedar fuera de pantalla al desplazar la carta. Corregido en `3bf9184` (`d7c09faf-b15c-49c9-b713-f8afe4647133`, SUCCESS), con aviso fijo comprobado a 320 px. Producción sirve `main.c610eabf.js` y `main.e7602e15.css`.

- MyCrushPizza / Plaza Diario: volver mantiene el producto previo y 10,99 EUR. Añadir 4 Quesos incorpora exactamente una unidad a 10,19 EUR y muestra su confirmación; carrito de dos productos a 21,18 EUR. Retirada solo la unidad de prueba: vuelve a 10,99 EUR y conserva la programación. Comprobados retornos de mitades y armado personalizado, bloqueo sin ingredientes y categoría pendiente de promoción sin añadir productos.
- Volta Pizza Demo / Demo Central: volver mantiene el carrito vacío; sin tamaño elegido, añadir está deshabilitado. Seleccionar M y añadir incorpora Demo Pepperoni Boost a 13,64 EUR y confirma ese importe. Retirado el producto de prueba; carrito vacío. No hereda carrito ni aviso de MyCrushPizza.
- Comparados 24 campos de configuración pública, incluidas tiendas y horarios, en los 11 negocios: sin cambios. La disponibilidad calculada según la hora queda excluida de la comparación. Ambas marcas revisadas en navegador usan EUR; monedas distintas verificadas localmente.
- Sin pedidos, cobros, migraciones ni configuraciones nuevas. Captura: `outputs/pro01-produccion-confirmacion.jpg`; comparación: `outputs/pro01-production-config-check.json`; registro: `outputs/storefront-pro01-publicacion.json` en el workspace de la auditoría.

La nota `storefrontProductNavigationAnnouncementDraft`, traducida a ES/EN/IT/FR/PT, se incorpora al feed después de verificar el storefront, mediante backend `a8dce2b`. Las 12 pruebas del catálogo de avisos pasan tras activarla.

## Pendientes ajustados al código actual

| Prioridad | Tarea | Estado y siguiente paso |
| --- | --- | --- |
| P1 | PRO-01: acciones de producto | Publicada y comprobada en producción. La moneda ya quedó publicada en SAS-04. |
| P1 | PAG-02: identidad en pago | Publicada: `Partner.name` identifica el pedido y Volta figura como gestor del cobro. Verificado en Stripe con dos sesiones live sin pagar y caducadas; configuración de 11 negocios sin cambios. Términos reutilizan identidad de Volta del contrato. Véase [PAG-02](storefront-payment-identity.md). |
| P1 | ENT-03: tiendas sin horarios | Publicada y verificada: carta visible, pedidos bloqueados sin franjas válidas en `StoreHours`. Caso sin horarios comprobado con Demo Central; MyCrushPizza conserva horarios y carrito. Configuración de 11 negocios y horarios/estados de 12 sucursales sin cambios. Véase [ENT-03](storefront-missing-hours.md). |
| P1 | QA-01: aceptación | P0 y P1 publicados y verificados con los límites de cada entrega, incluida ENT-03. No se realizaron pagos exitosos reales. |
| P2 | CFG-01: marca de entrada | Publicada: las 11 entradas coinciden con la marca resuelta de cada `Partner`, sin cambios de configuración. Fuentes ausentes o no admitidas mantienen el fallback existente. Véase [CFG-01](storefront-entrance-branding.md). |
| P2 | ENT-04: dirección | Publicada y comprobada en MyCrushPizza y Magic Pizza. El complemento es opcional. Se conservan las reglas de reparto de cada tienda. Véase [ENT-04](storefront-optional-address.md). |
| P1 | ENT-05 · Selección con Enter | Publicada y verificada en MyCrushPizza y Magic Pizza. La geocodificación manual con distancia sigue pendiente de una credencial de servidor de Volta. Véase [ENT-05](storefront-address-selection.md). |
| P2 | CON-02 · Idioma y contacto | Publicada y verificada en MyCrushPizza y Magic Pizza. Diez recorridos en cinco idiomas con prefijos internacionales. Configuración de los 11 negocios intacta. Véase [CON-02](storefront-contact-internationalization.md). |
| P2 | [INI-02 · Cierre del turno](storefront-service-close.md) | Publicada. Disponibilidad verificada en 12 tiendas. En dos marcas se comprobó la programación fuera de horario en vivo y el paso automático a programación con el cierre simulado. |
| P2 | SAS-02 · Reglas operativas | Condicional. Las ocho sucursales visibles consultadas usan Europe/Madrid. Añadir zonas o excepciones solo cuando haya una necesidad confirmada, sobre `Store` y `StoreHours`. |
| P2 | [MET-01 · Abandono](storefront-funnel-inventory.md) | A, B y C publicadas. Medición opcional, intentos vinculados y panel en Pedidos. Recorridos de dos marcas y filtros comprobados en producción. Retornos a la carta desde producto, carrito y contacto comprobados en producción con y sin medición. |
| P2 | [MET-02 · Estudios de compra](storefront-purchase-studies.md) | Publicada el 14 de diciembre de 2026. El primer estudio global estaba activo en la revisión de las 13:45 de Madrid. |
| P0 | Recuperación de pago | Publicada. El cliente puede retomar una sesión abierta o cerrarla para revisar su carrito. Se evita un segundo intento mientras se comprueba el resultado. |
| P1 | Recuperación en Stripe | Publicada. El informe y el CSV distinguen los pagos confirmados en la sesión original o en una nueva. La tasa se calcula sobre compras con 24 horas completas. |
| P1 | [CAR-02 · Anticipar el mínimo en la carta](storefront-order-minimum.md) | Nueva prioridad de seguimiento. Implementada y verificada en local, pendiente de publicación. |
| P1 | PRO-02 · Abrir la ficha al tocar el producto | Verificada en local el 15 de diciembre. Pendiente de publicación. |

SAS-03, PAG-03, INI-01, MEN-01, MEN-02 y SAS-04 están publicados. Los JSON del workspace contienen las evidencias de cada entrega; el PDF inicial conserva el estado de la auditoría original.

## PRO-02 · Acceso directo al producto

La foto, el nombre, el precio y el carrito de la tarjeta usan la misma ficha de producto en categorías, Top Deal, Trending y resultados de búsqueda. «Volver al menú» conserva el carrito. Solo «Añadir» incorpora el producto. Las promociones y los próximos lanzamientos conservan su interacción anterior.

Se reutilizan el catálogo, los precios y la medición de aperturas de ficha. Al comparar periodos, tener presente que antes del cambio el giro para leer la descripción quedaba fuera del recuento de fichas abiertas.

Verificación local en MyCrushPizza y Magic Pizza con teclado, ratón y pantalla táctil emulada. Se probó el deslizamiento entre categorías y la apertura inmediata posterior. Pasaron 88 pruebas de storefront y 13 del catálogo de avisos. El aviso permanece en borrador.

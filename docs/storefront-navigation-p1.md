# Navegabilidad P1 — 11 de diciembre de 2026

Implementación local de INI-01, MEN-01 y MEN-02. Pendiente de publicación.

- **Entrada y selección:** cada tienda consulta `GET /api/checkout/availability/:storeId`. Se muestra apertura, pausa, fuera de horario o recepción cerrada. La próxima franja procede del servidor y se presenta en su zona horaria. La entrada ofrece pedir, consultar la carta o consultar y programar según la respuesta. Un fallo elimina la afirmación de disponibilidad y permite reintentar. Se actualiza cada 30 segundos, al recuperar foco/visibilidad y conexión. Las respuestas antiguas no sustituyen las de otra tienda.
- **Carta:** reutiliza la consulta de disponibilidad que ya empleaba el checkout. `DeliveryMethodSelector` muestra modalidad, dirección completa y hora seleccionada sin carrusel. «Cambiar» conserva el editor y la selección existentes; no hay una segunda dirección.
- **Pedido:** `ViewOrderButton` muestra cantidad y total simultáneamente y abre el carrito. Conserva la clave de visibilidad `payNow`, el cálculo existente de descuentos/envío y la moneda y colores de `Partner`. El selector de pago sigue dentro del checkout. Se usa el mismo botón en los modos comercial y Volta.

No hay migraciones ni campos nuevos. Se conservan las reglas de `StoreHours`, pausa, recepción, modalidades, mínimos y cobertura. La política del servidor para tiendas sin horarios no cambia (decisión ENT-03 pendiente).

## Comprobación

Pruebas de entrada por marca/estado, errores y reintentos, respuestas tardías entre tiendas, revisión del carrito, cambio de modalidad, aislamiento P0, retorno del pago y programación. Navegador local con componentes reales y API de prueba, sin pedidos ni cobros: recogida y domicilio con dirección larga a 320 px, escritorio a 1280 px, modos comercial/Volta y dos marcas con distintas monedas y colores.

Resultado: 106 pruebas frontend de nueve suites aprobadas (incluye la repetición de las suites ajustadas), 11 pruebas del catálogo de avisos y compilación de producción con `CI=true` correcta. El código temporal del navegador quedó fuera del repositorio y de la compilación de producción.

La prueba con USD detectó etiquetas EUR preexistentes en otros elementos de carta y carrito. El nuevo botón respeta `Partner.currency`; la normalización del resto de importes requiere una tarea aparte antes de habilitar negocios no EUR. No se convierte ningún importe ni se modifica la moneda del negocio.

## Publicación

La nota `storefrontNavigationAnnouncementDraft` está preparada en el backend en ES/EN/IT/FR/PT y fuera del feed. Publicar el storefront y verificarlo antes de activar la nota. No necesita un despliegue funcional previo del backend, porque utiliza el endpoint existente.

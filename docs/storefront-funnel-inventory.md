# MET-01 · Dónde se interrumpe la compra

Inventario del 12 de diciembre de 2026 · P2 · Pendiente de instrumentación

Hoy podemos contar pedidos confirmados y contrastar el resultado de intentos online. Falta el historial de pasos anterior a la creación de una venta. No hay base para dar una tasa de abandono desde la entrada ni para identificar la pantalla con mayor pérdida.

## Señales disponibles

| Paso | Qué existe | Qué falta |
| --- | --- | --- |
| Entrada y elección de tienda | `PartnerPage`, `StoreGate` y `PartnerOrderPage` resuelven accesos directos, selección, cobertura y disponibilidad. | Medir entradas antes de conocer tienda y distinguir una selección omitida de una interrumpida. |
| Dirección y horario | Validaciones de cobertura, disponibilidad y franjas en el flujo actual. | Saber si se mostró el paso, qué bloqueo hubo y si se pudo corregir. Una consulta de disponibilidad puede repetirse. |
| Carta, producto y carrito | `StorePage` conserva el borrador local por negocio y tienda. El TPV ve actividad reciente. | Separar vista de producto, añadido confirmado y apertura del carrito. Tener artículos ya activa `cart`. |
| Pago y contacto | `startCheckout` comprueba servicio, mínimos, descuentos y contacto. Abrir métodos activa `checkout`. | Separar intención, validación fallida, corrección, envío y creación de sesión en el proveedor. |
| Pedido | El backend guarda `Sale` tras validar y antes de abrir Stripe. Hay negocio, tienda, modalidad, medio y estado. | Enlazar varios intentos al recorrido. Distinguir espera real, sesión sin crear, caducidad y fallo. |
| Backoffice | Mis pedidos tiene cola, histórico y mapa de productos por día y hora. Hay informes de ventas, cupones y reseñas. | Denominador de recorridos elegibles y último paso alcanzado. La cola `PAID` sin procesar representa trabajo operativo. El histórico procesado incluye otros canales. |

## Comprobaciones

- Se revisaron las entradas públicas de 11 negocios y el paquete desplegado `main.af44b47c.js`, el código de ambos servicios y los nombres de variables relevantes. No se detectaron etiquetas habituales de analítica ni un embudo de compra externo en las rutas observadas. Quedan fuera paneles privados, exportaciones y medición exclusivamente de servidor ajena al código revisado. Antes de integrar otro proveedor, contrastar esos canales con quien los gestione.
- Dos recorridos móviles de recogida programada en negocios distintos llegaron hasta la revisión en efectivo. Se interceptaron localmente los avisos de presencia, sin enviar pedidos ni pagos. En cada recorrido se observaron 11 avisos, 6 de ellos en `checkout`, sin crear una sesión de pago. El teléfono inválido y su corrección carecieron de señal específica.
- El TPV recibe el último estado por tienda y visitante en memoria del proceso. Hay actualizaciones por cambio, visibilidad e intervalo de 15 segundos. En prueba local un visitante seguía activo a 30 000 ms y desaparecía a 30 001 ms. Otra tienda conservó su estado. No sumar avisos ni inferir salidas a partir de su caducidad. La clave local de presencia se comparte por origen entre marcas. Las sesiones de acceso del personal tampoco representan recorridos de compra.
- En la muestra operativa se verificaron sesiones caducadas sin cobro que aún figuraban como `AWAITING_PAYMENT`. Los manejadores de caducidad y fallo asíncrono liberan reservas de cupones. El estado de la venta por sí solo no resuelve el resultado. También se observaron pedidos posteriores coincidentes, sin prueba de que correspondieran al mismo recorrido. Las cifras de negocios quedan fuera del repositorio.

## Desarrollo propuesto en orden de entrega

### MET-01A · Entrada, entrega, carta, producto, carrito y contacto

Medir cada paso visible y sus bloqueos con un identificador temporal por negocio. Resolver tienda y disponibilidad con los datos actuales. Acordar consentimiento, exclusión de pruebas y retención antes de activar.

**Aceptación.** Probar dos negocios en el mismo navegador, enlace directo y cambio de tienda. Corregir un teléfono inválido, recargar y continuar. Un recorrido por negocio, sin duplicados ni datos del formulario.

### MET-01B · Pago y confirmación

Vincular al recorrido los intentos de Sale y su resultado verificado. Distinguir efectivo, cobro online, expiración, fallo y pago pendiente.

**Aceptación.** Simular en pruebas un intento caducado y otro confirmado, retorno ausente y webhook repetido. Una conversión, dos intentos y ningún cobro online atribuido al efectivo.

### MET-01C · Backoffice · Mis pedidos

Mostrar recorridos únicos, avance, último paso y bloqueos corregidos por negocio, tienda, periodo, modalidad y estado de servicio. Separar pruebas, recorridos abiertos y pasos omitidos.

**Aceptación.** Contrastar con recorridos conocidos, probar aislamiento de tiendas y negocios y reconciliar los pedidos desde el servidor. Sin base elegible, mostrar «Sin datos».

### Contrato mínimo para A

| Disparador | Hecho propuesto | Regla |
| --- | --- | --- |
| Primera vista de compra, incluida ruta directa | `journey_started` | Un inicio por recorrido y negocio. Tienda inicialmente opcional. |
| Selección resuelta y carta visible | `destination_resolved`, `menu_viewed` | Mantener el orden real. Distinguir selección automática y manual. |
| Ficha, añadido y carrito | `product_viewed`, `item_added`, `cart_viewed` | Emitir al ver la ficha, al confirmar el añadido y al abrir el carrito. Volver a la carta no suma un añadido. |
| Continuar y elegir método | `checkout_started`, `method_selected` | Distinguir abrir el selector de continuar. Registrar solo la categoría del medio. |
| Pasos condicionales | `step_shown`, `step_completed` | Dirección, franja y contacto solo cuando correspondan. Respetar recogida y accesos directos. |
| Bloqueo visible y resolución | `step_blocked`, `step_resolved` | Catálogo cerrado de motivos como cobertura, sin horarios, mínimo, teléfono o error técnico. Una corrección no implica abandono. |

- Reutilizar la relación existente entre negocio y tienda. Validar en servidor que la tienda pertenece al negocio y derivar el ámbito autorizado. El formato de los identificadores públicos de presencia no acredita esa relación. Leer la modalidad y el estado de servicio que devuelve el flujo actual. No replicar marca, horarios, moneda, zonas, mínimos ni fichas de clientes.
- Identificador opaco temporal aislado por negocio y clave idempotente por evento. Sobrevive a la recarga dentro del recorrido. Tras una confirmación, una nueva compra inicia otro recorrido. Al cambiar de tienda dentro de una marca, mantener un recorrido y segmentar los pasos por tienda. El total del negocio cuenta recorridos distintos, sin sumar subtotales de tiendas. Las entradas sin tienda quedan en el negocio.
- Evitar identificadores de visitante compartidos, datos de contacto, direcciones, coordenadas, URL, texto libre y contenido del carrito. Validar una lista cerrada de campos y limitar el envío. Definir consentimiento aplicable, retención y exclusión de pruebas antes de activar la recogida. No deducir consentimiento de analítica de la aceptación de los términos. La compra debe seguir funcionando si la medición se desactiva o falla.

### Reglas para B y C

1. Vincular de forma opcional cada intento a `Sale.id` del mismo ámbito en el servidor. Usar `WEB`, `WEB_ORDER` y origen `storefront`. Separar creación de venta, creación de sesión y resultado online verificado. La redirección del navegador no prueba que se haya cobrado.
2. Una venta confirmada en efectivo (`PAID` con `cash_pending`) cuenta como pedido aceptado. Para cobro online exigir confirmación verificada del servidor. Contar una vez cada venta aunque lleguen retorno y webhook. Registrar expiración y fallo por intento sin alterar la operativa de pedidos. Reconciliar confirmaciones tardías. Si faltan señales, dejar resultado desconocido. Una conversión por recorrido con al menos un pedido confirmado.
3. Probar como hipótesis una ventana de 30 minutos de inactividad. Mantener aparte recorridos activos, pagos sin resolver y tiendas que no admiten pedidos. Recalcular ante confirmación tardía. El tiempo de presencia del TPV no define esta ventana. Una visita a la carta sin intención de compra se informa por separado del abandono del carrito.
4. Por paso, dividir los recorridos cerrados elegibles que se detienen ahí sin confirmación entre los que alcanzaron el paso y podían continuar. Asignar una sola salida al último paso efectivo de cada recorrido sin conversión. Para pasos opcionales usar solo recorridos expuestos. Separar bloqueos resueltos, falta de servicio y salidas sin motivo observado. No deducir frustración de una salida.
5. Filtrar por periodo de inicio, modalidad y estado de servicio observado. Comparar periodos equivalentes con el mismo tiempo de maduración. Verificar permisos de negocio y tienda en servidor, incluso al modificar filtros. Mostrar cobertura de medición y pedidos sin recorrido asociado por separado.

## Referencias de código

- Storefront · `src/components/StoreGate.jsx`, `src/pages/PartnerOrderPage.jsx`, `src/pages/StorePage.jsx`, `src/utils/checkoutPresence.js`, `src/components/CouponGallery/CouponGallery.jsx`, `src/pos/PosApp.jsx`, `src/components/GlobalManager/MyOrdersModule.jsx`.
- Backend · `routes/presence.js`, `services/webAccess.js`, `prisma/schema.prisma` (Sale), `routes/checkout.js`, `services/couponReservations.js`, `services/stripe.js`, `routes/myorders.js`, `routes/billing.js`, `routes/coupons.js` y `routes/productReviews.js`.

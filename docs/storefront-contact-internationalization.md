# CON-02 · Idioma de compra y contacto

Publicada y verificada en producción el 12 de diciembre de 2026.

## Decisiones de producto

- La entrada, la carta, la ficha, el carrito, el contacto, el pago y los mensajes de retorno usan la primera preferencia compatible del navegador. Se admiten español, inglés, italiano, francés y portugués. Por ejemplo, `fr-CA` selecciona francés. Si no hay coincidencias se usa español.
- El idioma se lee al cargar la aplicación. Cambiar las preferencias y recargar permite probar otro idioma. Se mantiene la preferencia del backoffice.
- Se conserva el contenido de cada negocio, incluidos nombre comercial, productos, ingredientes, direcciones y promociones. Las condiciones legales completas siguen en español y se indica su idioma. Se traducen el título, las identidades comerciales, el aviso de aceptación y el botón. El texto contractual en otros idiomas requiere revisión aparte.
- `Partner.currency` determina la moneda. El idioma da formato a precios y fechas. La disponibilidad mantiene la zona horaria recibida de la tienda. Se conservan las reglas de reparto, el mínimo, los métodos de pago y los horarios.
- `Partner.country` determina cómo interpretar un teléfono local. Se admiten códigos de país ISO de dos letras reconocidos y las variantes históricas de España. Cuando se desconoce el país, el comprador debe introducir un prefijo. Los números internacionales se pueden escribir con + o 00. Se valida su longitud posible, sin comprobar la titularidad.
- Los perfiles y carritos siguen usando sus claves actuales. Se guarda el teléfono completo en formato E.164 en el flujo de compra. El servidor comprueba el país de la pizzería y coteja valores completos dentro del negocio. Se reconocen números locales antiguos sin separadores y variantes internacionales. Un número que ya se guardó truncado no se puede reconstruir automáticamente. No se hace migración masiva.
- Repetir un pedido sigue exigiendo justificantes firmados. Si un contacto guardado no coincide, se permite corregir el teléfono antes de reintentar. Las reservas usan el mismo criterio. El botón de llamada utiliza el teléfono existente de la tienda.
- Stripe recibe el idioma admitido de la sesión, la identidad de la pizzería y Volta como gestor. Un pago sin confirmar conserva el carrito. Se distinguen cancelación y rechazo explícito. Para mostrar un pago recibido se exige la respuesta de confirmación con estado `PAID`, código de pedido y la tienda y negocio correctos.

## Comprobación reproducible

1. Abrir la entrada con cada idioma. En la misma tienda, verificar que cambian las acciones y se mantienen nombre, dirección, productos y moneda. Probar también un idioma no admitido y la preferencia secundaria.
2. En un negocio español, comprobar que un número local de nueve cifras se normaliza con +34. Probar un prefijo francés y uno italiano con cero significativo. Introducir diez cifras locales y comprobar que el formulario mantiene el texto para corregirlo y no envía la solicitud.
3. Probar con datos simulados dos clientes con el mismo final de teléfono y diferentes prefijos. Verificar los filtros por negocio y el justificante al repetir. Comprobar la recuperación de un contacto obsoleto.
4. En pruebas simuladas, verificar la moneda, fecha, idioma, nombre comercial y gestor que recibe Stripe. Simular pago pendiente, rechazado, cancelado y confirmado.
5. En producción comprobar sin crear pedidos, pagos, reservas ni SMS. La verificación de Stripe alojado queda separada si requiere crear una sesión real.

## Límites

El cambio no habilita nuevos países de operación, canales SMS ni coberturas. Las campañas QR con validación de teléfono español mantienen sus restricciones. Quedan fuera las comunicaciones posteriores a la compra, la traducción editorial del catálogo y la página independiente de seguimiento. No se crean campos por pizzería.

## Verificación local previa

Pasaron 603 pruebas del storefront en 81 suites, 90 pruebas seleccionadas del backend y la compilación optimizada con CI. Se verificó el envío del idioma y del teléfono en el formulario de compra con API simulada. Las pruebas del backend inspeccionaron los parámetros destinados a Stripe mediante un sustituto local. Ninguna sesión real de Stripe, reserva, compra, pago ni SMS.

El archivo JavaScript principal comprimido pasa de 546,65 kB en ENT-05 a 606,98 kB. Conviene medir la carga en móvil antes de ampliar el catálogo de traducciones.

## Verificación en producción

Railway confirmó primero el backend `9ca9d25` y después el storefront `44314a1`. La revisión detectó que el botón inicial seguía en español y que el aviso de teléfono inválido seguía visible al corregirlo. Se publicaron las correcciones `b6462c1` y `adc7e21`. La compilación final sirve `main.af44b47c.js`. Pasaron las 608 pruebas locales del storefront. El aviso del backoffice se activó por separado en `3a24e2c` tras comprobar el recorrido público.

Chrome con pantalla de 390 × 844 verificó cinco recorridos en MyCrushPizza (Plaza Diario) y otros cinco en Magic Pizza (magic centro). Cada prueba empezó con un navegador aislado, conservó la marca y la moneda y eligió recogida con una franja disponible del negocio. Se verificaron la portada, la carta, el producto, el carrito, el selector de métodos con Volta Pizza, la programación, el formulario y la revisión en efectivo.

| Idioma del navegador | Prefijo introducido | Resultado en ambas tiendas |
| --- | --- | --- |
| Español | +33 | Correcto |
| Inglés | +1 | Correcto |
| Italiano | 0039 | Correcto, incluido el cero de la línea fija |
| Francés | +351 | Correcto |
| Portugués | 0034 | Correcto |

«Repetir pedido» mostró cada teléfono completo normalizado en formato E.164 sin consultar históricos. El contacto rechazó diez cifras locales y conservó lo escrito. Tras corregir el campo desapareció el aviso y se pudo avanzar. Se bloquearon las escrituras en el navegador de pruebas y se detuvo el recorrido antes de confirmar. No se verificó la persistencia de nuevos teléfonos en la base de producción ni el pago alojado de Stripe.

Se cotejaron 26 campos de configuración pública en 11 negocios, incluidos los datos de las ocho sucursales y sus horarios. No hubo cambios. El informe local `outputs/CON-02-produccion.html` reúne 40 capturas y `outputs/storefront-con02-publicacion.json` conserva la evidencia técnica.

# CAR-02 · Mostrar en la carta cuánto falta para el pedido mínimo

14 de diciembre de 2026 · Prioridad de seguimiento del estudio de compra.

## Motivo

El informe global del 14 de diciembre a las 13:45 de Madrid registró un aviso por mínimo en el carrito de recogida. Es un recuento de eventos. Se desconoce si ese cliente abandonó la compra. Al revisar la carta, el total del pedido aparecía antes que la explicación del mínimo y podía incluir portes que no cuentan para alcanzarlo.

## Recorrido

1. Al añadir productos, «Ver pedido» conserva cantidad, acción y total. Debajo de la acción se indica cuánto falta para el mínimo. La cabecera mantiene su altura.
2. Si el negocio desactivó «Ver pedido», la confirmación de producto o cupón muestra la diferencia. Se respeta la visibilidad configurada.
3. El aviso desaparece si se alcanza el mínimo, si la recogida queda exenta por liquidación o mientras se comprueba un cupón.
4. El carrito explica la base de cálculo y deja una sola acción «Seguir comprando» junto al aviso. Volver conserva los productos.

## Fuentes y comprobaciones

Se reutilizan `Partner.minimumPaymentAmount`, la modalidad, `getOrderMinimum`, `formatMoney` y la moneda del negocio. La validación final sigue en el servidor. No hay migraciones, peticiones, identificadores ni eventos nuevos.

Comprobar el aviso con descuentos de producto, cupones de envío, entrega, recogida, liquidación, importe exacto, mínimo cero y botón oculto. Revisar la lectura en móvil y los cinco idiomas. La nota de backoffice queda en borrador hasta publicar y verificar el storefront.

Para estudiar el efecto, comparar días completos con el mismo alcance y modalidad en MET-02. Observar los avisos por mínimo junto con las aperturas de carrito y los avances a «Continuar». Los contadores son acciones, pueden repetirse y no permiten atribuir una venta o un abandono a un aviso concreto.

## Resultado local

Se comprobó la compilación, 168 pruebas de storefront en 13 suites y 22 de backend. Se repitió la suite de modalidad tras corregir una aserción sobre el espacio de la moneda. En el navegador se usaron carritos simulados, consultas de lectura y bloqueo de escrituras. MyCrushPizza mostró la diferencia y la ocultó al superar el mínimo. Magic Pizza conservó su mínimo cero. Pasaron los cinco idiomas y los anchos de 320, 360 y 1280 px. No hubo pedidos ni pagos.

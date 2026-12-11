# Moneda de la carta y el carrito — 11 de diciembre de 2026

SAS-04 publicada y verificada en producción el 11 de diciembre de 2026.

`Partner.currency` es la única configuración de moneda. `storefrontCurrency` normaliza el código y mantiene EUR como valor de compatibilidad cuando falta; no añade campos ni una moneda por sucursal. `formatMoney` reutiliza el formato `Intl.NumberFormat` en español que ya usaban «Ver pedido» y el selector de pago.

Se retiraron EUR, símbolos de euro y una variante de texto mal codificada de precios de carta, precios anteriores, ofertas, promos, trending, tamaños, extras, armado visual/rápido, mitad y mitad, minicart, líneas del carrito, descuentos, envío y totales. También se conectaron los nombres accesibles de tamaños, mínimos y topes de cupones, texto de moneda de compra e indicador de efectivo.

Los cálculos, impuestos, descuentos, precios y tarifas mantienen sus valores numéricos. No hay conversión de divisas, cambios de configuración, migraciones ni nuevos métodos de pago. El backend ya obtiene la moneda de Partner, independientemente de lo enviado por el navegador. Los recibos históricos conservan su moneda original.

## Verificación

- 59 pruebas frontend de ocho suites aprobadas, incluidas las repeticiones de las suites ajustadas. Cubren EUR/USD/GBP en carta, nombres accesibles, minicart, envío y total; cambio de negocio; cupones, mínimos y topes; ingredientes; descuentos, liquidación y pago.
- 22 pruebas backend aprobadas. Stripe recibe `eur`, `usd` o `gbp` y el mismo importe de 1490 unidades menores en las pruebas, sin llamadas reales a Stripe.
- Compilación de producción con `CI=true` correcta y `git diff --check` sin errores.
- Navegador local con componentes reales y datos de prueba: USD en carta y carrito, cupón de 2 USD que reduce 14 a 12 USD y cambio USD → EUR → USD conservando cada carrito. Revisión móvil de 320 px y escritorio. Sin pedidos ni cobros reales.
- Tres expectativas antiguas de categorías no personalizables fallaban también con el StorePage anterior (reproducción guardada en el workspace). Se actualizaron para comprobar el comportamiento existente: botón de armado oculto cuando no hay bases configuradas; no se cambió esa regla de producto.

La comprobación de pago se limita a EUR, USD y GBP. Esta entrega no amplía la compatibilidad del procesador con otras monedas ni cambia la conversión existente a unidades menores.

## Publicación

Se publicó primero backend `64eb4cd` (Railway `fc1b6427-905a-450a-b9e1-924c45c1d284`, SUCCESS) y después storefront `833a35e` (Railway `006b8fa4-6b05-4466-9f0d-4807b79ef304`, SUCCESS). Producción sirve `main.8427e4c7.js`. La compilación no incluye el entorno temporal de revisión. La nota `storefrontCurrencyAnnouncementDraft` en ES/EN/IT/FR/PT se incorpora al feed después de verificar la mejora; sus 12 pruebas pasan.

Consulta de solo lectura de los 11 negocios y sus endpoints públicos: todos tienen EUR configurado y la API devuelve esa misma moneda. Comprobados en navegador carta, producto, minicart, «Ver pedido», subtotal y total para las cinco marcas con productos: MyCrushPizza (10,99 EUR), Volta Pizza Demo (13,85 EUR), pizza luigi (5,25 EUR), magic pizza (12,03 EUR) y Parrillas Ssergio (20,54 EUR). Los importes de prueba con trending corresponden al precio fijado al añadir. Los ajustes y descuentos usan también EUR. Se mantienen los bloqueos por cierre y la programación según horarios.

Las otras seis marcas tienen tiendas inactivas o carta vacía; no se afirma una comprobación de carrito con productos en ellas. Tampoco se afirma una prueba de USD/GBP en producción: esas monedas solo están en las pruebas locales, sin modificar los negocios reales.

Comparación antes/después de 24 campos de marca, moneda, botones y políticas para los 11 negocios, además de su configuración de tiendas y horarios: sin cambios (se excluye el estado de disponibilidad calculado según la hora). Sin pedidos ni cobros. Se retiraron los cuatro productos añadidos a carritos vacíos para la prueba y se conservó el carrito previo de MyCrushPizza.

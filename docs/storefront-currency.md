# Moneda de la carta y el carrito — 11 de diciembre de 2026

SAS-04 implementada y verificada localmente. Pendiente de publicación.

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

`storefrontCurrencyAnnouncementDraft` está preparada en el backend, traducida a ES/EN/IT/FR/PT y fuera del feed. Activar tras desplegar y verificar el storefront. El backend funcional no necesita cambios para esta presentación. La compilación no incluye el entorno temporal de revisión.

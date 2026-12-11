# PAG-02 — identidad del restaurante y cobro de Volta

11 de diciembre de 2026. Implementada y verificada localmente; pendiente de publicación y comprobación de la pantalla alojada por Stripe.

## Modelo confirmado

Luigi confirmó que Volta centraliza los cobros y posteriormente liquida a las pizzerías. El nombre comercial del restaurante procede de `Partner.name`; la cuenta Stripe común mantiene el cobro. No se crean cuentas conectadas, nombres de pago por tienda ni nuevas configuraciones de negocio.

## Cambios

- El resumen antes del pago y el selector de métodos muestran «Pedido en {nombre del negocio}». El efectivo también identifica el restaurante, conservando el pago al recibir o recoger.
- Las nuevas sesiones de pedidos Stripe usan el nombre del partner cargado por el servidor en `branding_settings.display_name` y en el concepto «Pedido {nombre} - {código}». La sucursal y programación siguen en la descripción; importe, moneda, metadatos, retorno e idempotencia se conservan. Se añade «Cobro gestionado por {plataforma}» junto al pago. SMS, Boost y contratación conservan su comportamiento.
- `services/platformIdentity.js` en backend centraliza los datos de Volta que ya existían en el contrato de adhesión: razón social, NIF y domicilio. El contrato reutiliza esa fuente sin cambiar su texto resultante. El nombre visible conserva `STRIPE_CHECKOUT_DISPLAY_NAME`; el contacto reutiliza `ONBOARDING_REPLY_TO` y su respaldo existente. No se publican datos del representante.
- La respuesta pública existente `/partners/:slug` incorpora `paymentCollector`, calculado desde esa fuente común, sin guardarlo en `Partner` ni añadir tablas o migraciones. El storefront lo utiliza para explicar el cobro y reemplazar los datos fijos de MyCrushPizza en los términos. El nombre comercial del restaurante no se convierte en razón social.
- La versión de aceptación pasa a `2026-12-platform-identity-v4`: los términos se vuelven a presentar una vez por navegador. Se conserva el mecanismo actual de aceptación; esta tarea no constituye una revisión integral del resto del texto legal.

## Verificación

- 57 pruebas frontend, cuatro suites: producto/identidad/términos, modalidad y efectivo, métodos de pago, aislamiento y retorno.
- 62 pruebas backend: construcción Stripe y moneda EUR/USD/GBP, nombres A/B y cambio de nombre, independencia de compras SMS, confirmación de pago, catálogo de avisos y contratación. Se interceptan las solicitudes Stripe; no se crean sesiones reales.
- Navegador local con componentes reales y datos de prueba: Pizzería A/EUR y B/USD, retorno entre negocios, configuración de horarios, identificación del cobrador, efectivo y selector a 320 px. Términos de B muestran su moneda y la identidad de Volta, sin atribuirle los datos de MyCrushPizza.
- Compilación de producción con `CI=true` correcta. Entrada de prueba retirada antes de compilar. Sin cambios de configuración en producción, pedidos ni cobros.
- Evidencia del workspace: `outputs/pag02-identidad-pago-movil.jpg` y `outputs/storefront-pag02-validacion.json`.

Se utiliza la personalización por sesión de la [API de Checkout de Stripe](https://docs.stripe.com/api/checkout/sessions/create). El nombre visible no cambia el titular de la cuenta ni el descriptor bancario. El logo de la pasarela continúa siendo el configurado en la cuenta común; esta entrega personaliza la identificación textual del pedido.

## Publicación y pendiente de aceptación

Publicar backend antes que storefront para servir `paymentCollector` antes de cambiar los términos. Comprobar dos marcas, sus monedas y datos de Volta. Validar también la página alojada de Stripe en modo de prueba y su retorno: los tests locales comprueban parámetros y comportamiento, no la representación del proveedor. La nota `storefrontPaymentIdentityAnnouncementDraft` está traducida a ES/EN/IT/FR/PT y queda fuera del feed hasta desplegar y verificar.

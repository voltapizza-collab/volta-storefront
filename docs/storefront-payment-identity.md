# PAG-02 — identidad del restaurante y cobro de Volta

11 de diciembre de 2026. Publicada y verificada en producción y en la pantalla alojada por Stripe, sin completar pagos.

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

## Publicación y comprobación alojada

Publicado primero backend `1ff3935` (Railway `9db7445b-9183-4960-9984-fd6131648a08`, SUCCESS) y después storefront `58384a2` (`73d10be3-64b9-4ed2-8688-f6b6759c5db6`, SUCCESS). Producción sirve `main.a8ddeb39.js` y `main.28e5b2ef.css`. La nota ES/EN/IT/FR/PT se activa después de la verificación mediante backend `e276d07`.

Solo había credencial live disponible. Se crearon dos sesiones temporales de Stripe con el mismo servicio de checkout publicado, usando los nombres, sucursales, moneda y un importe de catálogo de la API pública. Se utilizaron referencias negativas sintéticas que no corresponden a ningún pedido; no se llamó a la creación de pedidos de Volta ni se introdujeron datos personales o de pago. La comprobación no valida de nuevo el cálculo completo de descuentos del endpoint de checkout.

- MyCrushPizza: cabecera y concepto con su nombre, Plaza Diario y 9,99 EUR. «Cobro gestionado por Volta Pizza» visible junto a Pagar.
- Volta Pizza Demo: su propio nombre, Demo Central y 13,90 EUR. El mismo aviso de cobro de Volta; volver desde Stripe lleva a `/volta-demo/demo-central`.
- Sesiones cerradas explícitamente: ambas `expired` y `unpaid`. Sin pedidos, cobros ni cambios de cuenta. No se comprobó un pago exitoso real.
- Términos publicados leídos en ambas marcas: identifican la pizzería correspondiente y los datos comunes de Volta. No se aceptaron los términos durante esta revisión ni se completó el recorrido de carrito a pago en producción.
- Comparación antes/después de 24 campos de configuración pública en los 11 negocios, incluidas tiendas y horarios: sin cambios. El estado operativo calculado según la hora queda excluido. Ambas marcas revisadas usan EUR; monedas distintas cubiertas por pruebas locales.

Evidencia del workspace: `outputs/pag02-stripe-mycrushpizza.jpg`, `outputs/pag02-stripe-volta-demo.jpg`, `outputs/pag02-stripe-verification.json`, `outputs/pag02-production-config-check.json` y `outputs/storefront-pag02-publicacion.json`.

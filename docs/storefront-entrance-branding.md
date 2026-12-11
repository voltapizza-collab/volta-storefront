# CFG-01 — marca en la entrada

11 de diciembre de 2026. Publicada y verificada en producción.

## Qué faltaba

`PartnerPage` ya obtiene la configuración pública de cada negocio y evita reutilizar respuestas de otro partner. `StoreGate` ya mostraba su nombre y logo, pero el fondo, la fuente, el botón y la decoración estaban fijados en CSS. La carta ya resolvía colores y tipografía mediante `buildBrandThemeVars`.

## Cambio

La entrada consume `Partner.brandPrimary`, `brandSecondary`, `brandAccent`, `brandSurface`, `brandTextColor` y `brandFontFamily` de esa misma respuesta. `buildBrandThemeStyle` concentra el mapa de variables CSS que antes estaba en `StorePage` y reutiliza el generador, los valores predeterminados y las tres opciones de fuente existentes. Entrada y carta comparten ese mapa; la carta conserva las sobreescrituras de sus modos actuales.

- Fondo y avisos usan la superficie configurada; la acción principal usa el color primario. Decoración y relieve usan secundario/acento.
- El cálculo de contraste existente elige el color del texto cuando el configurado no resulta legible sobre el fondo. El foco usa el color legible sobre la superficie.
- La fuente se aplica al nombre, los avisos y el botón. El logo conserva su archivo y proporciones, sin saturación ni contraste artificiales.
- La animación queda confinada a su capa decorativa para no cubrir avisos o controles. El nombre tiene fondo opaco de la superficie para proteger la lectura; el logo no se recorta. Se conserva la preferencia de movimiento reducido.
- Las variables se limitan al contenedor de cada entrada, sin tocar `documentElement`, almacenamiento ni datos persistidos. Durante carga/error se usan los predeterminados; no queda la marca del negocio anterior.
- Logo ausente o roto mantiene el nombre; disponibilidad, acceso a carta, destino y reglas de pedido conservan su comportamiento.

No se añaden campos, migraciones, peticiones, paneles ni configuraciones. No se modifican datos de producción.

## Configuración y permisos existentes

La API ya devuelve los campos de marca y conserva la ruta de actualización `/partners/by-id/:partnerId/branding`. `services/webAccess.js` limita al backoffice a su propio partner y permite el acceso del administrador global. CFG-01 no cambia estos permisos ni llama a esa ruta de escritura.

El componente actual de Personalización del backoffice (`SettingsBrandingModule`) expone el selector de modo, no un editor de colores/fuentes. Esta entrega aplica los valores ya guardados; no añade otro editor ni promete controles que ese panel no tiene.

## Comprobación

- 41 pruebas frontend aprobadas: entrada/marca, selección/modalidad y programación. Incluyen logo válido/roto/ausente, tema guardado, fuente desconocida, valores ausentes, contraste corregido y cambio de negocio con carga lenta, error o respuesta tardía.
- 12 pruebas del catálogo de avisos backend aprobadas. Nota `storefrontEntranceBrandingAnnouncementDraft` preparada en ES/EN/IT/FR/PT, fuera del feed hasta publicar y verificar.
- Compilación de producción con `CI=true` correcta; la entrada temporal de QA se retiró antes de compilar.
- Navegador local con componentes reales y marcas ficticias: Bosque (superficie clara, botón azul verdoso y Georgia) y Brasa (superficie oscura, botón amarillo, texto oscuro y Trebuchet). A 320 px, sin desbordamiento horizontal; disponibilidad legible y destino `/brasa/centro` correcto.
- Sin personalización usa los predeterminados y muestra el nombre tras fallar el logo. Error de carga muestra explicación y acción deshabilitada. Cambio A/B visible sin heredar fuente o colores.
- Se revisaron escritorio y móvil; capturas finales móviles en `outputs/cfg01-marca-clara-movil.jpg` y `outputs/cfg01-marca-oscura-movil.jpg` del workspace.

## Publicación y comprobación en producción

Backend `1503d9f`, Railway `47b15da6-1b8e-4b31-a092-612d17f285c7`, publicado primero; storefront `49f2af6`, Railway `4cc0683e-b210-4e8b-9314-e6c0820fc944`, después. Ambos SUCCESS. Producción sirve `main.1fcf9868.js` y `main.a514e614.css`.

- Comprobadas en navegador las entradas de los 11 negocios contra su configuración pública guardada antes de desplegar. Coinciden todas las variables de marca, el fondo y los colores calculados del botón y las fuentes de entrada y botón.
- MyCrushPizza conserva logo, superficie blanca, primario `#3B008B` y fuente moderno. Se conserva disponibilidad por sucursal y «Ver carta y programar».
- Volta Pizza Demo usa primario `#111827`, su propio nombre y los demás colores guardados; muestra el aviso de horarios pendientes y «Ver carta». Conserva el valor histórico `Inter`, que no está entre las tres fuentes admitidas: entrada y carta resuelven al mismo fallback moderno. No se ha modificado ese dato ni añadido otra fuente.
- Los nueve negocios sin colores/fuente personalizados usan los valores predeterminados existentes. Georgia y Trebuchet siguen cubiertas con fixtures locales, sin alterar negocios reales para comprobarlas.
- Revisión móvil a 320 px sin desbordamientos. Capturas: `outputs/cfg01-produccion-mycrushpizza.jpg` y `outputs/cfg01-produccion-segunda-marca.jpg` del workspace.
- Comparados 24 campos de configuración pública en los 11 negocios, incluidas tiendas y horarios: cero cambios. No se crearon pedidos ni pagos, ni se cambiaron marca, moneda, modos, horarios o reglas de compra.
- Nota de administradores activada en ES/EN/IT/FR/PT después de la verificación; 12 pruebas del catálogo aprobadas al activarla.

Evidencia: `outputs/storefront-cfg01-publicacion.json`, `outputs/cfg01-production-browser-check.json` y `outputs/cfg01-production-config-check.json`. No se crearon datos ni configuraciones duplicadas.

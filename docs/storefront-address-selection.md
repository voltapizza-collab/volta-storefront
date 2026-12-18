# ENT-05 · Selección de la dirección y geocodificación manual

12 de diciembre de 2026. Publicada y verificada en producción.

## Comportamiento del formulario

Al pulsar Enter sobre una sugerencia destacada, Google Places completa la dirección. El formulario espera la respuesta antes de permitir que el cliente confirme con el botón o un segundo Enter. Puede añadir piso o puerta si lo necesita. Si la selección no termina en ocho segundos, el campo se desbloquea y el cliente puede volver a elegir. Al editar la calle se descartan las coordenadas anteriores.

Sin sugerencia destacada, Enter mantiene el envío manual. Si falta distancia y hay autocompletado, se indica cómo seleccionar la dirección. La advertencia de fuera de zona se muestra por separado. Solo se ofrece recogida si la tienda la admite.

El backend conserva la decisión sobre cobertura, tarifa y sucursal. Se reutilizan el país del negocio, la selección de tienda del carrito y el formulario de ENT-04. No se crean datos ni ajustes por pizzería.

## Geocodificación manual

El servicio existente en `services/deliveryGeography.js` busca la dirección con la región del negocio. Si no obtiene resultados, puede completar la consulta con la primera ciudad de las tiendas elegibles y el país. Desde el carrito, la búsqueda está limitada a su sucursal. En búsquedas sin sucursal con varias ciudades, conviene incluir la ciudad para evitar ambigüedad.

En producción solo el storefront tiene configurada la clave de Google del navegador. La consulta manual sin coordenadas puede continuar si hay una única tienda elegible con tarifa fija y sin radio. Cuando el servidor necesita distancia para elegir tienda, verificar radio o calcular tarifa, el cliente debe seleccionar una sugerencia con coordenadas. El cálculo de cobertura puede usar la estimación existente cuando no hay ruta. El checkout de tarifa variable conserva su propia verificación y revisión manual.

En desarrollo, la clave de geocodificación coincide con la del navegador. Una consulta pública de Ourense devolvió una dirección precisa. La consulta a la matriz de rutas recibió HTTP 403 ACCESS_DENIED. No se copiaron claves ni se tocaron variables de producción.

Para habilitar el texto manual con distancia, configurar una credencial de servidor de Volta en la variable existente `GOOGLE_GEOCODING_KEY` del backend con acceso comprobado a Geocoding y Routes. Validar una dirección dentro y otra fuera del radio y comprobar la fuente de distancia y la tarifa variable. La credencial es común al servicio. No requiere campos en el backoffice.

## Verificación local

- Google Places real en navegador, servidor local de cobertura y dos negocios simulados. Una selección con flecha abajo y Enter seguida de una confirmación envió una sola consulta con coordenadas y llegó a la carta. Se comprobó también la confirmación con un segundo Enter.
- Con un radio de 5 km y tarifa de 2,50 €, Ourense pasó, Vigo quedó fuera y el texto sin coordenadas pidió elegir una sugerencia. Una tienda sin radio con tarifa fija aceptó la dirección manual con «2B».
- 51 pruebas del storefront, 29 del backend, incluidas las del catálogo de avisos, y compilación con CI. La prueba de tarifa variable simula las respuestas del proveedor. No se crearon pedidos ni pagos.

## Comprobación en producción

Railway completó primero el backend `cc840eb` y después el storefront `510ec04`, que sirve `main.5cc10916.js`. Se activó el aviso del backoffice en cinco idiomas con `54ca76b` tras comprobar el formulario. Pasaron las 12 pruebas del catálogo.

- MyCrushPizza mostró «Cargando dirección…» y deshabilitó la confirmación al seleccionar con flecha abajo y Enter. Al aparecer «Dirección seleccionada», un segundo Enter abrió Plaza Diario sin complemento ni error. El carrito mostró 10,99 € de producto, 2,50 € de envío y 13,49 € de total.
- Desde el mismo carrito, Vigo quedó fuera del radio de 5 km. Escribir la dirección de Ourense sin seleccionar una sugerencia pidió elegirla de la lista. Se recuperó la recogida en Plaza Diario con un producto por 10,99 €.
- Magic Pizza, sin radio configurado, aceptó la misma dirección de Vigo seleccionada con Enter. El botón de confirmación abrió la carta con el complemento «2B».
- Pasaron 19 consultas de cobertura en ocho sucursales activas con reparto habilitado, incluidas las cuatro con recepción cerrada. La prueba de tarifa variable devolvió 3,90 € para una distancia estimada de 3,76 km. Se compararon 24 campos públicos en 11 negocios sin diferencias.

Se mantiene la limitación del texto manual cuando el servidor necesita distancia. No se modificaron credenciales, reglas ni horarios. Sin pedidos ni pagos. El registro y las evidencias están en `outputs/storefront-ent05-publicacion.json`, `outputs/ent05-coverage.json` y `outputs/ent05-production-config-check.json`.

## ENT-05B · Dirección manual con distancia · 18 de diciembre de 2026

Implementación local para todas las sucursales. Se conserva la selección de Google Places con Enter. Si el cliente envía texto libre, el formulario consulta primero el servicio de cobertura existente. La respuesta `canSuggestAddress` permite intentar una búsqueda en el navegador cuando hace falta distancia o elegir una tienda y el servidor no tiene credencial para geocodificar. Una sucursal única sin radio con tarifa fija puede seguir aceptando el texto directamente. Una tienda que no reparte o está cerrada no recibe esta propuesta.

Se usa el geocodificador de Google Maps que ya carga el storefront, con el país del negocio cuando se conoce. Se hace como máximo una consulta adicional por envío manual que cumpla esas condiciones. La consulta puede generar consumo en la cuenta de Google Maps de Volta. No se envía el complemento de dirección al geocodificador ni se añade información de domicilio al estudio.

La propuesta requiere un resultado único con dirección, coordenadas válidas y tipo de inmueble o dirección de calle. Ante una coincidencia parcial, varias alternativas o una calle sin dirección precisa, se pide revisar la entrada. Si el proveedor no responde en ocho segundos, el cliente puede volver a editar. Editar la calle descarta la propuesta. El botón «Usar esta dirección» solicita una nueva validación al servidor con las coordenadas y la sucursal de origen, igual que una selección de la lista. Solo el éxito de esa validación permite continuar. Se mantienen los campos del formulario, el carrito y la modalidad previa hasta confirmar el cambio.

La capa de servidor evita utilizar la primera ciudad de una lista con municipios diferentes. Rechaza resultados ambiguos o imprecisos como base para decidir distancias. El cálculo de cobertura, el precio y la revisión de tarifas variables en el pago siguen las políticas existentes.

### Alcance pendiente

La credencial central de servidor para Geocoding y Routes sigue pendiente. Esta mejora permite resolver texto desde el navegador cuando el servicio está disponible. No habilita rutas por carretera en el servidor. Antes de activar la credencial hay que validar rutas reales, límites de radio, tarifa variable y coste del servicio. No usar la clave del navegador como credencial del servidor.

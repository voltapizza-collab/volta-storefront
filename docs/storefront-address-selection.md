# ENT-05 · Selección de la dirección y geocodificación manual

12 de diciembre de 2026. Cambio local, pendiente de publicación.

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

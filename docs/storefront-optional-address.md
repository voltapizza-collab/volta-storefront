# ENT-04 — complemento de dirección opcional

12 de diciembre de 2026. Publicada y verificada en producción.

## Cambio

En `PartnerOrderPage`, «Piso, puerta o casa (opcional)» admite un valor vacío o solo espacios. Se elimina el bloqueo, el foco forzado y el mensaje de campo obligatorio. La dirección principal sigue siendo necesaria antes de consultar cobertura.

Se reutilizan `deliveryAddressLine2` en la selección existente y `delivery.addressLine2` en checkout. Si el cliente aporta un complemento, se recortan sus espacios exteriores y se conserva al pasar a la carta y al carrito. El backend ya acepta el complemento vacío y compone la dirección con los valores presentes; no requiere cambios funcionales, campos, migraciones ni ajustes de cada pizzería.

El resolver sigue consultando las reglas de `Partner` y `Store`; el checkout sigue revalidando la dirección, cobertura y tarifa. La selección desde un carrito continúa limitada a su sucursal. Cancelar el cambio de modalidad recupera la selección anterior; confirmar recogida elimina el destino de reparto del pedido, como antes.

## Comprobación local

- Formulario: complemento vacío, solo espacios y con texto; dirección principal obligatoria y cobertura negativa sin navegación.
- Complemento guardado en la selección existente y enviado en el payload de checkout, vacío o informado, con el mismo total y coste de envío.
- Aislamiento entre pizzerías, respuesta tardía de otro negocio, restricción a la sucursal del carrito, modalidades y disponibilidad mediante las suites existentes.
- Backend: cobertura, cálculo y revisión de tarifas y catálogo de avisos. Pruebas con dependencias simuladas, sin pedidos ni pagos reales.

Pasaron 48 pruebas frontend en cuatro suites, 28 pruebas backend y la compilación con `CI=true`. Los resultados se registran en `outputs/storefront-ent04-validacion.json` del workspace de la auditoría.

## Publicación

Railway publicó primero el backend `f4eebff` y después el storefront `a5a6a6c`. Ambos finalizaron en SUCCESS. La versión servida fue `main.c0114d74.js`. Tras la revisión se activó la nota en ES/EN/IT/FR/PT con `1cf2c54`. Pasaron las 12 pruebas del catálogo.

- MyCrushPizza exigió la dirección principal. Al seleccionar con un clic la sugerencia de Ourense y confirmar sin complemento se volvió al carrito de Plaza Diario en el primer intento. Anchoas Lovers de 10,99 € más 2,50 € de envío sumaron 13,49 €. La dirección de Vigo quedó fuera del radio de 5 km. Se restableció recogida en Plaza Diario con un producto por 10,99 €.
- Magic Pizza, sin radio configurado, admitió la dirección de Vigo escrita manualmente. La carta mostró la dirección sin complemento y, en otra prueba, con «2B».
- La API de cobertura se comprobó sin coordenadas en las ocho sucursales activas con reparto habilitado. Cuatro no admitían pedidos y no se redirigieron a otra tienda. Dos requerían distancia y no confirmaron cobertura. Las otras dos admitieron la dirección manual con tarifa cero. Los 24 campos de configuración pública comparados en 11 negocios permanecieron iguales. Sin pedidos ni pagos.

## Incidencia pendiente de revisión

En MyCrushPizza, seleccionar con flecha abajo y Enter inició la comprobación antes de que apareciera la dirección completa. Mostró un error de cobertura. Confirmar de nuevo con la sugerencia ya cargada permitió avanzar sin rellenar el complemento. La API indicó que falta la clave de geocodificación del servidor para direcciones manuales. Revisar la sincronización de Enter con Google Places y el tratamiento del texto manual sin omitir radios ni tarifas. Evidencias en `outputs/storefront-ent04-publicacion.json`, `outputs/ent04-coverage.json` y `outputs/ent04-production-config-check.json`.

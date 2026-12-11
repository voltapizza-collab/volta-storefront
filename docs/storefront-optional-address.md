# ENT-04 — complemento de dirección opcional

12 de diciembre de 2026. Implementación local; pendiente de publicación y comprobación en producción.

## Cambio

En `PartnerOrderPage`, «Piso, puerta o casa (opcional)» admite un valor vacío o solo espacios. Se elimina el bloqueo, el foco forzado y el mensaje de campo obligatorio. La dirección principal sigue siendo necesaria antes de consultar cobertura.

Se reutilizan `deliveryAddressLine2` en la selección existente y `delivery.addressLine2` en checkout. Si el cliente aporta un complemento, se recortan sus espacios exteriores y se conserva al pasar a la carta y al carrito. El backend ya acepta el complemento vacío y compone la dirección con los valores presentes; no requiere cambios funcionales, campos, migraciones ni ajustes de cada pizzería.

El resolver sigue consultando las reglas de `Partner` y `Store`; el checkout sigue revalidando la dirección, cobertura y tarifa. La selección desde un carrito continúa limitada a su sucursal. Cancelar el cambio de modalidad recupera la selección anterior; confirmar recogida elimina el destino de reparto del pedido, como antes.

## Comprobación local

- Formulario: complemento vacío, solo espacios y con texto; dirección principal obligatoria y cobertura negativa sin navegación.
- Complemento guardado en la selección existente y enviado en el payload de checkout, vacío o informado, con el mismo total y coste de envío.
- Aislamiento entre pizzerías, respuesta tardía de otro negocio, restricción a la sucursal del carrito, modalidades y disponibilidad mediante las suites existentes.
- Backend: cobertura, cálculo y revisión de tarifas y catálogo de avisos. Pruebas con dependencias simuladas, sin pedidos ni pagos reales.

Resultado: 48 pruebas frontend en cuatro suites y 28 pruebas backend aprobadas; compilación con `CI=true` correcta. Los resultados se registran en `outputs/storefront-ent04-validacion.json` del workspace de la auditoría. La revisión de navegador en producción queda pendiente de publicar.

## Publicación

La nota `storefrontOptionalAddressAnnouncementDraft` está preparada en ES/EN/IT/FR/PT y queda fuera del feed. Publicar primero backend, después storefront; comprobar el recorrido en producción sin crear pedidos ni pagos y activar el aviso solo cuando la mejora esté disponible. No cambiar configuraciones reales para probarla.

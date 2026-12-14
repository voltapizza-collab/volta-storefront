# MET-02 · Estudios de compra

Global Manager permite estudiar en qué pasos se repiten bloqueos y vueltas a la carta. Solo el administrador global puede iniciar, detener y consultar estudios. La función arranca apagada.

## Uso

1. En Global Manager, abrir **Estudios de compra** y elegir 24 horas, 7, 14 o 30 días. El valor inicial es 14 días. Al iniciar se incluyen las pizzerías activas, salvo el negocio de demostración. Las nuevas pizzerías activas entran sin configuración adicional.
2. Consultar primero el conjunto. Usar fechas, modalidad, negocio o tienda para investigar una diferencia. Los filtros solo cambian la consulta. Antes de conocer el destino hay acciones sin tienda que se excluyen al filtrar por sucursal.
3. Descargar el CSV y comparar días completos en la zona operativa de Volta (`TIMEZONE`, por defecto Europe/Madrid). El primer y último día pueden ser parciales.
4. Detener el estudio o esperar al vencimiento. El servidor rechaza recuentos tardíos aunque la pestaña siga abierta. El histórico se consulta durante 62 días desde el inicio. La limpieza diaria elimina después el estudio y sus contadores.

## Lectura del informe

- El estudio cuenta acciones por día, paso, motivo de bloqueo, modalidad y negocio o tienda. Una persona puede abrir varias veces el carrito. Una vuelta desde producto, carrito o contacto también cuenta como vista de carta. Los recuentos no permiten deducir clientes únicos ni tasas de abandono.
- Los pedidos web pagados se consultan por fecha de creación en el sistema de ventas. Se muestran aparte, sin unirlos a los contadores.
- [MET-01](storefront-funnel-inventory.md) aporta los recorridos con permiso iniciados en el periodo. Se suman los resultados por negocio. La salida por inactividad se estima a los 30 minutos. Las sesiones recientes pueden seguir abiertas. Esta muestra puede ser pequeña o poco representativa.
- Para priorizar un cambio, buscar un bloqueo o retorno repetido en varios días, comprobar el flujo en móvil y contrastar con la muestra voluntaria. Si solo hay pruebas internas, no concluir que los clientes abandonan.

## Datos y verificación

El contador acepta códigos cerrados. No guarda eventos individuales, contenido de formularios, teléfonos, direcciones, tokens de usuario ni identificadores de pedido. La solicitud omite credenciales y referencia. El aviso admite exclusión local por negocio y se respetan GPC y DNT. Para pruebas internas usar `?volta_qa=1`. El permiso para recorridos individuales sigue siendo independiente.

Antes de publicar, revisar con el responsable de privacidad el uso de estadísticas conjuntas, los avisos y la retención. Aplicar la migración `20261214100000_storefront_studies` y publicar el backend antes del storefront. Verificar los dos despliegues antes de habilitar la nota de novedades. El inicio de un estudio es una acción independiente.

En una base de pruebas aislada, comprobar el acceso de administrador y el rechazo de otros roles, dos marcas bajo el mismo estudio, la exclusión voluntaria, las vueltas a la carta, el CSV, el cierre y el rechazo de acciones tardías. Comprobar que la compra sigue operativa si falla la medición. No usar credenciales de producción en pruebas. Si el acceso devuelve `admin_access_not_configured`, comprobar en el proceso del backend las variables `VOLTA_ADMIN_USERNAME` y `VOLTA_ADMIN_PASSWORD_HASH`. La validación de la contraseña ocurre después.

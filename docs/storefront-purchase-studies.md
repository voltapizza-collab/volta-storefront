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

Se publicó el 14 de diciembre de 2026 con la medición apagada. Se aplicó la migración `20261214100000_storefront_studies` en el backend `dac581e`, se comprobó el control autenticado desde localhost contra la API publicada y se desplegó el storefront `88316cc`. Se verificaron las cartas de MyCrushPizza y Magic Pizza y los 26 campos de configuración de los 11 negocios consultados antes de activar la nota de novedades en `8c5cfed`. El aviso de exclusión durante un estudio, los filtros con datos y el CSV se probaron en local con datos ficticios. Antes del primer estudio, revisar con el responsable de privacidad el uso de estadísticas conjuntas, los avisos y la retención.

En una base de pruebas aislada, comprobar el acceso de administrador y el rechazo de otros roles, dos marcas bajo el mismo estudio, la exclusión voluntaria, las vueltas a la carta, el CSV, el cierre y el rechazo de acciones tardías. Comprobar que la compra sigue operativa si falla la medición. No usar credenciales de producción en pruebas. Si el acceso devuelve `admin_access_not_configured`, comprobar en el proceso del backend las variables `VOLTA_ADMIN_USERNAME` y `VOLTA_ADMIN_PASSWORD_HASH`. La validación de la contraseña ocurre después.

## Detección de problemas repetidos

El informe agrupa cada motivo por pantalla y cuenta en cuántos días distintos aparece. Se ordena primero por días y después por número de avisos. Un mismo aviso que aparece dos veces el lunes y tres veces el martes suma dos días y cinco avisos. La columna de días permite separar picos de problemas persistentes. Para decidir qué cambiar, comprobar la modalidad, contrastar varias semanas y reproducir el caso antes de atribuir una causa. El CSV conserva el detalle diario agregado.

## Tráfico de MET-02

Prueba local del 14 de diciembre de 2026 con Chrome, HTTP/1.1 en dos orígenes, rutas reales de Express y respuestas simuladas de base de datos. Se simularon la entrada y el paso a una tienda durante menos de un minuto. Solo se contabilizó el tráfico HTTP adicional del control y los contadores, incluidas las cabeceras.

| Estado | Consultas de estado | Permisos CORS | Acciones enviadas | Entrada al servidor | Salida del servidor |
| --- | ---: | ---: | ---: | ---: | ---: |
| Apagado | 2 | 0 | 0 | 1.218 B | 752 B |
| Activo con 15 acciones | 2 | 1 | 15 | 12.039 B | 5.376 B |

Al reutilizar durante diez minutos el permiso CORS de los contadores, las 15 comprobaciones previas de la simulación se redujeron a una. Las respuestas y los contadores no se almacenan en la caché del navegador. La consulta del estado se realiza al entrar, al cambiar de tienda y en la siguiente acción si pasó más de un minuto. Una pestaña inactiva no sondea el estado. El servidor recuerda durante diez segundos la ausencia de estudio y vacía ese dato al iniciar uno. Verifica cada escritura contra el estudio vigente.

Con la [tarifa de red de Railway](https://docs.railway.com/pricing/plans) de 0,05 USD por GB, 100.000 recorridos como el simulado supondrían unos 0,025 USD en salida HTTP de estos endpoints con la función activa. Es una proyección orientativa. Excluye la descarga de la aplicación, la apertura de informes, MET-01, TLS, base de datos, cómputo y almacenamiento. Los tiempos, el protocolo y el navegador pueden cambiar el resultado. Revisar uso real de CPU, consultas y errores del backend durante la primera ventana de medición.

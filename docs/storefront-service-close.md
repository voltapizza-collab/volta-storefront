# INI-02 · Hora límite de pedidos inmediatos

13 de diciembre de 2026 · P2 · Publicada en producción.

## Por qué se eligió

El plan original tiene las P0 y P1 publicadas. La siguiente P2, SAS-02, está condicionada a necesidades distintas entre tiendas. Las ocho sucursales visibles en las entradas públicas consultadas reciben la misma zona operativa. No hay un requisito confirmado de otras zonas o excepciones. El campo de asistencia del personal se mantiene separado.

La revisión detectó que el cálculo de las 23:30 se usaba solo en un registro de depuración de la carta. El cliente veía «Disponible ahora», sin la hora límite. Se retiraron el cálculo fijo y el registro.

## Qué ve el cliente

- Durante un turno abierto, la entrada, la selección de tienda, la carta y el carrito de un pedido inmediato muestran el cierre del turno en el idioma del navegador y la zona de la tienda. Se incluye el día por si el turno cruza medianoche.
- El carrito de un pedido programado conserva la fecha y hora elegidas. Sin servicio inmediato se mantiene el mensaje de pausa, cierre, programación o falta de horarios que corresponda. Sin una hora de cierre fiable se omite la hora.
- Al llegar al límite, el cliente vuelve a consultar la disponibilidad. El servidor sigue validando el pedido antes del pago.

## Una sola configuración

El endpoint existente `GET /api/checkout/availability/:storeId` añade `serverTime` y `serviceClosesAt`. El primero es la referencia temporal del cálculo. El segundo es el instante de cierre en UTC o `null`. El navegador aplica el `timeZone` de la respuesta al mostrar la hora. Las versiones anteriores siguen siendo compatibles.

`buildOrderAvailability` reutiliza las ventanas derivadas de `StoreHours`. Los turnos consecutivos o solapados permiten pedidos inmediatos hasta el primer hueco efectivo. Si no hay un cierre identificable dentro del horizonte se omite la hora. La programación mantiene sus propios márgenes e intervalos. No se modifican horarios, precios, modalidades, reglas de cobertura, pagos ni el esquema de base de datos.

## Verificación

- Se compararon 288 casos sobre una copia de los horarios de 12 tiendas en tres fechas, incluidos ambos cambios de hora de Madrid. Todos los campos de disponibilidad anteriores coincidieron. Se probaron también horarios partidos, minutos no múltiplos de 15, pausa, cierre manual, servicio continuo y medianoche.
- Diez recorridos móviles locales con dos marcas y cinco idiomas. Se simuló un turno abierto con los horarios existentes y el navegador en otra zona. La entrada, la carta y el carrito mostraron la misma hora para cada tienda. Se interceptaron las escrituras y se llegó hasta el carrito.

## Producción · 13 de diciembre de 2026

Se publicó el backend (009af8e) seguido del storefront (ff9b93d). Se activó la nota del backoffice (f40fbb5) tras las comprobaciones. Se compararon 26 campos de configuración pública en 11 negocios y los horarios y estados de recepción de 12 sucursales. No hubo cambios.

- **En vivo.** Las 12 respuestas de disponibilidad coincidieron con el cálculo sobre los horarios existentes. Las dos tiendas probadas en móvil estaban fuera de horario. La entrada y la carta ofrecieron programar desde las 14:30 en MyCrushPizza y desde las 19:30 en Magic Pizza. El carrito mostró «Programar y continuar».
- **Cierre simulado en el storefront publicado.** Se sustituyó en el navegador la respuesta de disponibilidad por la calculada con el mismo código del backend, las franjas existentes y una hora de prueba. Con el navegador en Nueva York, la entrada, la carta y el carrito mostraron la hora de Madrid. Al alcanzar las 23:30 en MyCrushPizza y las 23:00 en Magic Pizza, el botón pasó de «Pagar ahora» a «Programar y continuar». El total se conservó en los dos casos.
- Se interceptaron las escrituras de prueba. Ningún recorrido creó pedidos ni inició pagos. Queda por observar el cambio durante un cierre real.

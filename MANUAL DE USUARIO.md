# Manual de usuario: Gastos del Hogar

## 1. Configuración inicial

En el primer inicio, completa el asistente:

1. Indica cuántas personas viven permanentemente en el hogar y asigna un nombre o apodo a cada una.
2. Agrega las reglas de absorción permanente, indicando quién es absorbido y quién asume sus gastos.
3. Define la regla general para invitados y, si corresponde, agrega reglas reutilizables para invitados frecuentes.
4. Activa y personaliza las categorías disponibles y selecciona pesos argentinos o dólares estadounidenses como moneda.

La configuración se puede editar después desde **Ajustes**. Para conservar el historial, los integrantes se dan de baja de forma lógica; no se eliminan físicamente.

## 2. Cargar y administrar gastos

En **Gastos**, elige una categoría activa, ingresa monto, fecha y descripción opcional. Para compras y servicios:

- Selecciona quién pagó. Si hay varios pagadores, puedes dejar los aportes vacíos para repartirlos en partes iguales o especificar los montos; los aportes personalizados deben sumar el total.
- Selecciona los integrantes participantes. La configuración inicial marca a los integrantes activos.
- Agrega invitados y usa una regla guardada, la regla predeterminada, división entre presentes o una excepción puntual con responsables.
- Revisa la vista previa de cuánto corresponde a cada responsable antes de guardar.

Las categorías de **Gastos informales / Préstamos** presentan un formulario 1 a 1: quién presta y a quién. Por defecto, la deuda es directa y no aplica absorciones permanentes; puedes activar la excepción cuando corresponda.

Puedes editar gastos existentes. La edición regenera sus obligaciones conservando la fecha original del gasto. No es posible eliminar un gasto si ya hay pagos entre integrantes asociados a esa deuda.

## 3. Saldos y pagos

La pantalla **Saldos y Resumen** presenta cada deuda neta como deudor → acreedor, su monto y la fecha del movimiento impago más antiguo. Abre **Ver movimientos** para consultar el detalle pendiente.

Usa **Registrar pago** para cargar un pago total o parcial, con fecha y nota opcional. Los pagos parciales se aplican primero a las obligaciones más antiguas (FIFO). El historial permite eliminar un pago ingresado por error; los saldos y fechas se recalculan.

**Reiniciar historial** elimina gastos, obligaciones y pagos. Descarga una exportación o crea una copia de seguridad antes de confirmar: no se puede deshacer.

## 4. Detalle por integrante

En **Detalle por Persona**, selecciona un integrante activo o inactivo con historial o saldo pendiente. La pantalla muestra cuánto pagó, su responsabilidad en gastos, deudas a favor y en contra, partes absorbidas y la cronología de gastos y pagos.

## 5. Exportación a Excel

En **Exportar a Excel**, descarga el libro con las hojas de gastos, deudas netas, saldos por integrante, movimientos pendientes/saldados y pagos. Los saldos, pagos y fechas se calculan con el mismo motor que utiliza el panel de la aplicación; los importes usan la moneda configurada.

## 6. Acceso desde otra computadora

En **Ajustes**, copia la dirección de red local o con el celular escanea el codigo QR. Abre esa dirección en el navegador de otra computadora conectada a la misma red. La PC principal debe permanecer encendida y la aplicación/servidor en ejecución. Ambos equipos comparten el mismo archivo JSON del servidor principal.

## 7. Copia de seguridad

En la aplicación de escritorio, usa **Copia de Seguridad** para guardar el archivo JSON del hogar en una ubicación elegida. Conserva la copia fuera de la carpeta de datos para poder restaurarla si fuera necesario.

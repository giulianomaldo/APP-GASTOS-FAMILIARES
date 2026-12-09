# Manual de Uso: Gastos Familiares

Bienvenido a la aplicación de Control de Gastos Familiares. Esta herramienta fue diseñada para facilitar la división de los gastos de la casa entre Luana, Steve, Noe y Máximo, automatizando quién le debe a quién.

---

Esta es la pantalla principal de la aplicación y la más importante para ver el estado financiero de la casa. Aquí encontrarás tres cosas clave:

1.  **Total Gastado en la Casa:** La suma de todos los gastos que cargaron en el mes.
2.  **🤝 ¿Cómo saldamos las cuentas?:** Este es el corazón de la aplicación. Te mostrará instrucciones textuales exactas (Ej: *🔴 Steve le tiene que transferir $3.250 a 🟢 Luana*) para que todos queden en cero a fin de mes, ahorrándoles hacer la matemática mental. El sistema automáticamente empareja a los que deben dinero con los que tienen saldo a favor.
3.  **Tabla Individual:** El detalle crudo de cómo le está yendo a cada uno.
    *   **Pagó de su bolsillo (+):** Cuánta plata puso esa persona en total para pagar cosas de la casa.
    *   **Su consumo (-):** Cuánto le tocó pagar de las cosas que disfrutó. *(Importante: Como regla familiar, el consumo de Máximo se suma directamente a la cuenta de Noe).*
    *   **Saldo Final (=):** La resta de los dos valores anteriores. Si está en **verde (+)** la casa le debe dinero. Si está en **rojo (-)** esa persona debe dinero.

*(Importante: Si a fin de mes quieres resetear todo para empezar de nuevo, usa el botón "Reiniciar Cuentas" arriba a la derecha. Asegúrate de descargar el Excel antes de hacerlo).*

---

## 2. Control de Gastos

En esta sección es donde **agregarás los nuevos tickets y compras**.

### Crear un Nuevo Gasto (o Pago Dividido)
1.  Haz clic en el botón azul **"+ Nuevo Gasto"** arriba a la derecha.
2.  **Concepto:** Escribe qué compraron (ej. "Supermercado Día", "Verdulería", "Internet").
3.  **Monto:** Ingresa el valor total del ticket.
4.  **Pagado por:** Marca quiénes pusieron la plata.
    *   *Si pagó uno solo:* Marca solo su nombre.
    *   *Pago Dividido:* Si Steve y Luana sacaron su billetera y pusieron mitad y mitad en el instante, **marca a Steve y a Luana**. El sistema automáticamente sumará la mitad del monto a los aportes de Steve y la otra mitad a Luana.
5.  **Fecha:** Elige la fecha de la compra.
6.  **Involucrados:** Selecciona **solo a las personas** que van a disfrutar de ese gasto (consumidores).
    *   *Por defecto:* Están todos marcados (se divide entre 4).
    *   *Gasto solo para 2 personas:* Si Steve y Luana pidieron comida solos, desmarca a Noe y a Máximo. El costo se dividirá 50% y 50% entre Steve y Luana.
    *   *Gasto para Noe pero sin Máximo:* Si compran algo solo para Noe, marca a Noe y desmarca al resto. Todo el monto se le asignará solo a ella.
7.  Haz clic en **"Guardar"**.

### 💸 Saldar una Deuda (Transferencia)
Si a mitad de mes alguien le devuelve plata a otra persona (ej: Luana le transfiere $5.000 a Noe por una hamburguesa vieja):
1. Ve a "Control de Gastos" y presiona el botón verde **"💸 Saldar Deuda / Transferir"**.
2. Selecciona **Quién envió el dinero** (Luana).
3. Selecciona **Quién recibió el dinero** (Noe).
4. Ingresa el **monto** transferido.
5. Al guardar, el sistema automáticamente ajustará las cuentas, restándole deuda al que envió la plata, y descontándole saldo a favor al que la recibió.

### Editar o Eliminar
*   Si te equivocaste al cargar un monto o seleccionaste mal a los involucrados, busca el gasto en la lista y presiona el ícono del **lápiz ✏️** a la derecha.
*   Al modificarlo y guardar, todos los saldos en el Dashboard se **recalcularán instantáneamente**.
*   Para borrar un gasto que no correspondía, usa el ícono del **basurero 🗑️**.

---

## 3. Exportar a Excel o Google Sheets

Si necesitas enviar un resumen al grupo de WhatsApp, guardarlo por seguridad, o si tu familia utiliza Google Sheets (Documentos de Google) en lugar de Excel:
1.  Ve a la pestaña **"Exportar a Excel"**.
2.  Haz clic en **"Descargar Planilla"**.
3.  Se generará un archivo `.xlsx` con la fecha actual en tu computadora.

**¿Cómo abrirlo si no tienen Excel? ¡Usando Google Sheets!**
1. Entra a [Google Drive](https://drive.google.com) desde el navegador.
2. Haz clic en **+ Nuevo** y selecciona **Subir archivo**.
3. Selecciona el archivo `.xlsx` que acabas de descargar de la aplicación.
4. Una vez que se suba, hazle doble clic. ¡Se abrirá en Google Sheets con todo el diseño y las pestañas funcionando perfectamente!

**¿Qué contiene el archivo?**
El archivo tiene dos hojas (pestañas abajo):
*   **Gastos Detallados:** La lista de todo lo que compraron, quién pagó, y quiénes estaban marcados bajo la columna "Aplica A".
*   **Resumen y Saldos:** Los saldos de deuda con los textos completamente detallados (Ej: "SALDO FINAL LUANA (Pagó - Consumió)") para evitar confusiones.

## 4. Detalle por Persona

Si quieres verificar por qué tu saldo final es el que es o revisar si te cobraron algo que no correspondía, ve a la pestaña **"Detalle por Persona"**.
1. Allí verás un menú desplegable para elegir a **Steve, Luana o Noe**.
2. Al seleccionar a alguien, la tabla filtrará automáticamente para mostrar **solo los tickets donde esa persona fue marcada** (o donde Máximo fue marcado, en el caso de Noe).
3. Verás una columna especial llamada **"Su Parte"**. Esa columna te dice exactamente cuánta plata de ese ticket en particular se te sumó a tu cuenta como consumo personal.

---

## 5. Reinicio Mensual de Cuentas (Cierre de Mes)

Cuando termine el mes o todos se hayan pagado lo que debían y quieran empezar de cero:
1. Ve a la pantalla principal **"Saldos y Resumen"**.
2. Arriba a la derecha encontrarás un botón rojo que dice **"⚠️ Reiniciar Cuentas"**.
3. Al presionarlo, la aplicación te mostrará un cartel de confirmación por seguridad.
4. **IMPORTANTE:** Si aceptas, se borrará absolutamente todo el historial de gastos y todas las cuentas volverán a $0.00. 
*Sugerencia:* Antes de reiniciar las cuentas, te recomendamos descargar el Excel o hacer una copia de seguridad para que el mes viejo te quede guardado como archivo.

---

## 6. Copia de Seguridad (Backup)
Abajo de todo a la izquierda tienes un botón que dice **"💾 Copia de Seguridad"**. 
Si presionas ese botón, podrás descargar el archivo interno `JSON` de la base de datos a donde tú quieras (por ejemplo a un Pendrive o Google Drive). Esto es muy útil por si alguna vez quieres formatear la PC y no quieres perder el historial de los gastos, o justo antes de hacer un Cierre de Mes.

# 📦 Control de Stock PC — Manual de Usuario

**Versión 1.0.0**

---

## ¿Qué hace esta aplicación?

Permite controlar el stock de componentes y accesorios de computadora. Podés:
- Ver el stock actual de todos tus productos
- Registrar ingresos (compras) y salidas (ventas)
- Agregar nuevas categorías y nuevos productos
- Buscar productos con filtros
- Importar y exportar datos en formato Excel
- Hacer copias de seguridad de la base de datos

---

## Instalación

1. Ejecutá el instalador **`Control de Stock PC Setup 1.0.0.exe`**
2. Seguí el asistente: elegí la carpeta de instalación (o dejá la que viene por defecto) y hacé clic en **Instalar**
3. Al terminar, aparecerá un acceso directo en el escritorio: **Control de Stock PC**
4. Si Windows muestra un aviso de seguridad al abrir el instalador, hacé clic en **"Más información"** → **"Ejecutar de todas formas"**

> Los datos se guardan automáticamente en `C:\Users\[tu usuario]\AppData\Roaming\control-stock-pc\stock.db`
> Esta carpeta **no se borra** si desinstalás o actualizás la aplicación.

---

## Pantallas de la aplicación

### 🖥️ Dashboard (Inicio)

Es la pantalla principal que se abre al iniciar la app.

**Qué muestra:**
- **Total Productos** — cuántos tipos de productos distintos hay registrados
- **Unidades Totales** — suma de todas las unidades en stock
- **Stock Bajo** — cantidad de productos que están por debajo de su stock mínimo configurado
- **Sin Stock** — cantidad de productos con 0 unidades

**Alertas en rojo/amarillo:**
Debajo de las tarjetas aparecen avisos con los productos que necesitan atención urgente (agotados o con stock bajo).

**Últimos Movimientos:**
Tabla con las últimas 15 entradas/salidas registradas.

**Botón 🔄 Actualizar:** recarga todos los datos desde la base de datos.

---

### 📦 Stock / Productos

Muestra todos los productos con su stock actual.

#### Filtros de búsqueda

| Filtro | Qué hace |
|---|---|
| **Buscar** (texto) | Filtra por nombre, código/SKU, marca o descripción |
| **Categoría** | Muestra solo los productos de esa categoría |
| **Estado** | Filtra por: Stock OK / Stock Bajo / Sin Stock |

Podés combinar los tres filtros a la vez. El botón **✕ Limpiar** quita todos los filtros.

#### Agregar un nuevo componente

1. Hacé clic en **+ Nuevo Componente** (arriba a la derecha)
2. Completá el formulario:
   - **Código (SKU)** *(obligatorio)* — identificador único del producto, ej: `RAM-DDR4-8GB-KIN`. No puede repetirse.
   - **Nombre** *(obligatorio)* — nombre descriptivo del producto
   - **Categoría** *(obligatorio)* — seleccioná una de la lista (se administran desde la pantalla Categorías)
   - **Marca** — opcional, ej: Kingston, Seagate, ASUS
   - **Unidad** — cómo se cuenta: Unidad, Pieza, Caja, Metro, Par
   - **Stock Inicial** — cuántas unidades hay al momento de agregar el producto
   - **Stock Mínimo** — cuando el stock baje de este número, el producto aparece como "Stock Bajo" en el Dashboard
   - **Descripción** — especificaciones técnicas u observaciones
3. Hacé clic en **💾 Guardar**

#### Editar un producto

Hacé clic en el ícono ✏️ en la fila del producto. Podés cambiar nombre, categoría, marca, unidad, descripción y stock mínimo.

> **Nota:** Para modificar la cantidad en stock, usá la pantalla **Movimientos** (no se edita directamente aquí para mantener el historial).

#### Ver detalles de un producto

Hacé clic en el **nombre** del producto (aparece en azul). Se abre una ventana con todos los datos, incluida la fecha de creación y última actualización.

#### Eliminar un producto

Hacé clic en 🗑️. Se pedirá confirmación. Al eliminar un producto **también se elimina su historial de movimientos**.

---

### 🔄 Movimientos de Stock

Acá se registran las entradas (compras/ingresos) y salidas (ventas/consumo) de stock.

#### Registrar un movimiento

1. Elegí el **Tipo de movimiento**:
   - **▲ Entrada** — cuando recibís mercadería (compra, devolución de cliente, ajuste)
   - **▼ Salida (Venta)** — cuando sale mercadería (venta, uso interno, devolución a proveedor)

2. Seleccioná el **Producto** de la lista. Se muestra el stock actual y el mínimo.

3. Ingresá la **Cantidad**. Para salidas, si la cantidad supera el stock disponible, el sistema la rechaza con un mensaje de error.

4. Seleccioná el **Motivo** de la lista.

5. Agregá **Notas** opcionales (ej: número de factura, nombre del cliente).

6. Hacé clic en **▲ Registrar Ingreso** o **▼ Registrar Salida / Venta**.

Después de registrar, aparece un mensaje de confirmación con el **nuevo stock resultante**.

#### Historial de movimientos

A la derecha se muestra el historial completo. Podés filtrarlo por:
- **Producto** — ver solo los movimientos de un artículo en particular
- **Tipo** — ver solo entradas o solo salidas

---

### 📂 Categorías

Administrá las categorías que se usan para clasificar los productos.

#### Agregar una categoría

1. En el formulario de la izquierda, escribí el **Nombre** de la nueva categoría
2. Opcionalmente, agregá una **Descripción**
3. Hacé clic en **+ Agregar Categoría**

#### Eliminar una categoría

Hacé clic en 🗑️ junto a la categoría. Solo se puede eliminar si **ningún producto la está usando**. Si tiene productos asociados, el sistema lo informa y no permite el borrado.

**Categorías preconfiguradas:** Al instalar la aplicación ya vienen cargadas las categorías más comunes para PC (CPU, RAM, Almacenamiento, Tarjetas de Video, etc.).

---

### 📊 Excel — Importar y Exportar

#### Exportar a Excel

1. En la pantalla **Excel**, hacé clic en **📥 Exportar Stock (.xlsx)**
2. Se descarga automáticamente un archivo con el nombre `stock_YYYY-MM-DD.xlsx`
3. El archivo tiene **dos hojas**:
   - **Hoja 1 — Stock Actual:** todos los productos con código, nombre, marca, categoría, stock actual y mínimo
   - **Hoja 2 — Historial Movimientos:** todo el registro de entradas y salidas con fecha y motivo

#### Importar desde Excel

Permite actualizar el stock masivamente desde un archivo `.xlsx`.

**Formato del archivo:**
La primera hoja del Excel debe tener los siguientes encabezados en la primera fila:

| Código | Nombre | Categoría | Marca | Unidad | Stock Actual | Stock Mínimo | Descripción |
|---|---|---|---|---|---|---|---|
| RAM-8GB | Memoria RAM 8GB DDR4 | Memorias RAM | Kingston | unidad | 10 | 2 | 3200MHz |

> Los únicos campos obligatorios son **Código** y **Nombre**. Los demás pueden dejarse vacíos.

**Cómo importar:**
1. Hacé clic en **📤 Seleccionar archivo Excel** (o arrastrá el archivo a la zona punteada)
2. Elegí el archivo `.xlsx` o `.xls`
3. El sistema procesa cada fila:
   - Si el **Código** ya existe → actualiza el stock y registra el movimiento automáticamente
   - Si el **Código** no existe → crea el producto nuevo
   - Las categorías nuevas se crean automáticamente
4. Al terminar se muestra un resumen: cuántos productos se crearon, actualizaron u omitieron

---

### 💾 Backup (Copia de Seguridad)

El botón **💾 Backup** está en la parte inferior de la barra lateral izquierda, siempre visible desde cualquier pantalla.

**Cómo hacer un backup:**
1. Hacé clic en **💾 Backup**
2. Se abre un diálogo para elegir dónde guardar el archivo
3. El nombre sugerido es `backup_stock_YYYY-MM-DD.db`
4. Elegí la carpeta (ej: un pendrive, carpeta de Documentos, etc.) y hacé clic en **Guardar**
5. Aparece una notificación verde confirmando que el backup se guardó correctamente

**¿Con qué frecuencia hacer backup?**
Se recomienda hacer un backup al menos una vez por semana, o antes de cualquier importación masiva de Excel.

**¿Cómo restaurar un backup?**
1. Cerrá la aplicación
2. Navegá a `C:\Users\[tu usuario]\AppData\Roaming\control-stock-pc\`
3. Renombrá el archivo `stock.db` existente a `stock_viejo.db` (por si acaso)
4. Copiá tu archivo de backup y renombralo a `stock.db`
5. Abrí la aplicación normalmente

---

## Preguntas frecuentes

**¿Dónde se guardan mis datos?**
En `C:\Users\[tu usuario]\AppData\Roaming\control-stock-pc\stock.db`. Esta carpeta no se toca si desinstalás la aplicación.

**¿Puedo usar la app en más de una computadora?**
Cada instalación tiene su propia base de datos local. Para compartir datos entre computadoras, exportá el Excel desde una máquina e importalo en la otra.

**¿Puedo modificar el stock directamente sin registrar un movimiento?**
No — el diseño es intencional. Toda modificación de stock queda registrada en el historial para poder auditar entradas y salidas. Si necesitás corregir un error, registrá un movimiento de "Ajuste de inventario".

**¿Qué pasa si cierro la app sin guardar?**
No hay nada que guardar manualmente. Cada acción (agregar producto, registrar movimiento, etc.) se guarda automáticamente en la base de datos en el momento en que la confirmás.

**El Excel que exporté, ¿puedo editarlo y volver a importarlo?**
Sí. El formato del Excel exportado es compatible con el importador. Solo asegurate de no cambiar los encabezados de columna ni el formato del campo **Código**.

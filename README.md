# Gastos del Hogar

Aplicación de escritorio para configurar los integrantes de un hogar, registrar gastos compartidos y préstamos personales, y consultar saldos pendientes. La configuración no incluye nombres ni reglas familiares predefinidas.

## Funcionalidades

- Asistente inicial para integrantes, absorciones permanentes, reglas de invitados, categorías y moneda.
- Registro de gastos de compras y servicios con uno o varios pagadores, participantes e invitados.
- Préstamos informales con deuda directa entre prestamista y beneficiario.
- Panel de deudas netas, movimientos pendientes por fecha y pagos parciales aplicados FIFO.
- Edición de gastos, detalle por integrante y exportación de gastos, saldos, deudas y pagos a Excel.
- Archivo de datos JSON local y acceso opcional desde otras computadoras de la misma red.

## Requisitos

- Node.js 18 o superior.
- npm.

## Desarrollo

```powershell
npm install
npm run dev
```

El comando inicia Vite y la aplicación Electron. Las pruebas automatizadas se ejecutan con:

```powershell
npm test
```

Para compilar la interfaz o generar el instalador de Windows:

```powershell
npm run build
npm run dist
```

El instalador se genera en `release/`.

## Configuración y datos

En el primer inicio, completa los pasos del asistente. Después puedes editar integrantes, categorías, moneda y reglas desde **Ajustes**. La moneda se selecciona entre pesos argentinos y dólares estadounidenses. Los integrantes con historial se conservan al darlos de baja.

En **Ajustes**, consulta la dirección de red local para abrir la aplicación desde otra computadora conectada al mismo Wi-Fi o LAN. El servidor debe permanecer activo en la PC principal.

La aplicación guarda el libro mayor en un archivo JSON dentro del directorio de datos de Electron. Usa **Copia de Seguridad** para guardar una copia antes de cambios importantes.

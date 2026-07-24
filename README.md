<div align="center">
  <img src="./build/icon.png" alt="Control de Stock PC Logo" width="120" />
</div>

<h1 align="center">Control de Stock PC</h1>

<p align="center">
  <strong>Un sistema de gestión de inventario de escritorio, minimalista y eficiente, diseñado específicamente para tiendas de componentes y periféricos de PC.</strong>
</p>

<p align="center">
  <a href="#características">Características</a> •
  <a href="#tecnologías">Tecnologías</a> •
  <a href="#instalación-y-desarrollo">Instalación</a> •
  <a href="#empaquetado">Empaquetado</a>
</p>

---

## 📌 Descripción

**Control de Stock PC** es una aplicación de escritorio multiplataforma orientada a simplificar el control de inventario de hardware (procesadores, placas de video, motherboards, periféricos, etc.). 
Destaca por su interfaz limpia, rápida y sin distracciones (inspirada en la sobriedad clásica), permitiendo a los vendedores enfocarse en registrar entradas, salidas y controlar el stock mínimo.

Toda la información se almacena de forma local mediante SQLite, garantizando privacidad y funcionamiento 100% offline.

## ✨ Características

- 📦 **Gestión de Productos:** CRUD completo de artículos con soporte multi-moneda (USD y ARS).
- 🔄 **Historial de Movimientos:** Registro auditable de todas las entradas y salidas de stock.
- 🚨 **Alertas de Stock:** Indicadores visuales en el Dashboard para productos con stock bajo o agotado.
- 📊 **Importación y Exportación:** Sincronización masiva de inventario mediante archivos de Excel (`.xlsx`).
- 💾 **Backups Locales:** Sistema integrado para crear y restaurar copias de seguridad de la base de datos de manera sencilla.
- 🗂️ **Categorización Dinámica:** Organización estructurada por hardware y accesorios.

## 🛠️ Tecnologías

Este proyecto está construido con tecnologías web modernas empaquetadas para escritorio:

- **Frontend:** React 18, Vite, CSS puro (diseño sobrio y minimalista).
- **Backend (Local):** Node.js, Express (API interna).
- **Base de Datos:** SQLite3 (vía `better-sqlite3`).
- **Escritorio:** Electron.
- **Empaquetado:** Electron Builder (con soporte para instaladores NSIS).

## 🚀 Instalación y Desarrollo

### Requisitos Previos
- [Node.js](https://nodejs.org/) (v18 o superior).
- Git.

### Pasos para iniciar en modo desarrollo

1. **Clonar el repositorio**
   ```bash
   git clone https://github.com/TU_USUARIO/control-stock-pc.git
   cd control-stock-pc
   ```

2. **Instalar dependencias**
   ```bash
   npm install
   ```

3. **Reconstruir módulos nativos** (Necesario para SQLite en Electron)
   ```bash
   npm run rebuild
   ```

4. **Iniciar el entorno de desarrollo**
   ```bash
   npm run dev
   ```
   *Esto iniciará Vite y abrirá la ventana de Electron simultáneamente.*

## 📦 Empaquetado (Producción)

Para generar el instalador `.exe` para Windows:

```bash
npm run dist
```
Los ejecutables generados se guardarán en la carpeta `release/`.

---
*Desarrollado con ❤️ para optimizar la gestión de tiendas de informática.*

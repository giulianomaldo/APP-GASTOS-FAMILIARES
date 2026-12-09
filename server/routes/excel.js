const express = require('express')
const router = express.Router()
const db = require('../db')
const XLSX = require('xlsx')

router.get('/export', (_req, res) => {
  try {
    const gastos = db.getGastos()
    const integrantes = db.getIntegrantes()
    gastos.sort((a, b) => new Date(a.fecha) - new Date(b.fecha))

    const wb = XLSX.utils.book_new()

    // ── Hoja 1: Gastos ────────────────────────────────────────────────────────
    let totalGastos = 0
    let aportes = {}
    let deberiaAportar = {}

    integrantes.forEach(i => {
      aportes[i] = 0
      deberiaAportar[i] = 0
    })

    const gastosRows = gastos.map(g => {
      totalGastos += g.monto
      if (Array.isArray(g.pagado_por)) {
        if (g.pagado_por.length > 0) {
          const splitAporte = g.monto / g.pagado_por.length
          g.pagado_por.forEach(p => {
            if (aportes[p] !== undefined) aportes[p] += splitAporte
          })
        }
      } else {
        if (aportes[g.pagado_por] !== undefined) {
          aportes[g.pagado_por] += g.monto
        }
      }
      
      const inv = g.involucrados || integrantes
      if (inv.length > 0) {
        const cuota = g.monto / inv.length
        inv.forEach(p => {
          if (p === 'MAXIMO') return
          if (deberiaAportar[p] !== undefined) deberiaAportar[p] += cuota
        })
        if (inv.includes('MAXIMO') && deberiaAportar['NOE'] !== undefined) {
          deberiaAportar['NOE'] += cuota
        }
      }

      return {
        'Fecha': g.fecha,
        'Concepto': g.concepto,
        'Pagado Por': Array.isArray(g.pagado_por) ? g.pagado_por.join(', ') : g.pagado_por,
        'Monto': g.monto,
        'Aplica A': inv.join(', ')
      }
    })

    const ws1 = XLSX.utils.json_to_sheet(gastosRows)
    ws1['!cols'] = [
      { wch: 15 }, { wch: 40 }, { wch: 15 }, { wch: 15 }, { wch: 40 }
    ]

    XLSX.utils.book_append_sheet(wb, ws1, 'Gastos Detallados')

    // ── Hoja 2: Resumen y Saldos ──────────────────────────────────────────────
    const saldos = {}
    integrantes.forEach(i => {
      if (i === 'MAXIMO') saldos[i] = 0
      else saldos[i] = aportes[i] - deberiaAportar[i]
    })

    let resumenRows = [
      { 'Resumen': 'Total Gastado en la Casa', 'Monto': totalGastos },
      { 'Resumen': '', 'Monto': null }
    ]

    integrantes.forEach(i => {
      if (i === 'MAXIMO') return // Máximo no se muestra porque paga Noe
      resumenRows.push(
        { 'Resumen': `Pagado del bolsillo de ${i} (+)`, 'Monto': aportes[i] },
        { 'Resumen': `Consumo de ${i} / Lo que le toca ${i === 'NOE' ? '(Incluye a Máximo) ' : ''}(-)`, 'Monto': deberiaAportar[i] },
        { 'Resumen': `SALDO FINAL ${i} (Pagó - Consumió)`, 'Monto': saldos[i] },
        { 'Resumen': '', 'Monto': null }
      )
    })

    const ws2 = XLSX.utils.json_to_sheet(resumenRows)
    ws2['!cols'] = [ { wch: 60 }, { wch: 20 } ]
    XLSX.utils.book_append_sheet(wb, ws2, 'Resumen y Saldos')

    // ── Enviar Archivo ──────────────────────────────────────────────
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
    const filename = `gastos_familiares_${new Date().toISOString().slice(0, 10)}.xlsx`

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    })
    res.send(buffer)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/import', (req, res) => {
  res.status(400).json({ error: 'La importación desde Excel no está disponible en la versión actual.' })
})

module.exports = router

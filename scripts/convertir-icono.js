const fs    = require('fs')
const path  = require('path')
const toIco = require('to-ico')

const pngPath = path.join(__dirname, '../build/icon.png')
const icoPath = path.join(__dirname, '../build/icon.ico')

const buf = fs.readFileSync(pngPath)

toIco([buf], { resize: true, sizes: [16, 32, 48, 64, 128, 256] })
  .then(ico => {
    fs.writeFileSync(icoPath, ico)
    console.log('✅ Ícono generado en:', icoPath)
  })
  .catch(err => {
    console.error('❌ Error:', err.message)
  })

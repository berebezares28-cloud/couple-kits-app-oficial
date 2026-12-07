'use client'
import { useState } from 'react'

type Grupo = { fecha: string; lugar: string; detalle: { nombre: string; kits: { nombre: string; cantidad: number }[] }[] }

export default function ExportarResumen({ grupos, desde, hasta }: { grupos: Grupo[]; desde: string; hasta: string }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  async function descargar(formato: 'pdf' | 'png') {
    setOcupado(true)
    setError('')
    try {
      const { jsPDF } = await import('jspdf')
      const medida = new jsPDF({ unit: 'pt', format: 'a4' })
      const ancho = 595
      const margen = 34
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('No se pudo generar la imagen.')
      type Linea = { texto: string; tam: number; negrita: boolean; color: string; espacio: number }
      const lineas: Linea[] = []
      const agregar = (texto: string, tam: number, negrita: boolean, color: string, espacio = 0) => {
        ctx!.font = (negrita ? 'bold ' : '') + tam + 'px Arial'
        for (const parrafo of texto.split('\n')) {
          let linea = ''
          for (const palabra of parrafo.split(/\s+/)) {
            const candidata = linea ? linea + ' ' + palabra : palabra
            if (ctx!.measureText(candidata).width > ancho - margen * 2 && linea) {
              lineas.push({ texto: linea, tam, negrita, color, espacio: 0 })
              linea = palabra
            } else linea = candidata
            while (ctx!.measureText(linea).width > ancho - margen * 2 && linea.length > 1) {
              let corte = linea.length - 1
              while (corte > 1 && ctx!.measureText(linea.slice(0, corte)).width > ancho - margen * 2) corte--
              lineas.push({ texto: linea.slice(0, corte), tam, negrita, color, espacio: 0 })
              linea = linea.slice(corte)
            }
          }
          lineas.push({ texto: linea, tam, negrita, color, espacio })
        }
      }
      let fechaAnterior = ''
      for (const grupo of grupos) {
        if (grupo.fecha !== fechaAnterior) {
          agregar(new Date(grupo.fecha + 'T12:00:00Z').toLocaleDateString('es-MX', { dateStyle: 'full', timeZone: 'UTC' }), 20, true, '#c6302c', 10)
          fechaAnterior = grupo.fecha
        }
        agregar(grupo.lugar, 16, true, '#252525', 8)
        for (const pedido of grupo.detalle) {
          agregar(pedido.nombre, 14, true, '#252525', 2)
          agregar(pedido.kits.map(k => k.cantidad + ' × ' + k.nombre).join(', ') || 'Sin kits asignados', 13, false, '#444444', 10)
        }
      }
      const altoLinea = (l: Linea) => l.tam * 1.4 + l.espacio
      const dibujar = (contenido: Linea[], alto: number, escala: number) => {
        canvas.width = Math.ceil(ancho * escala)
        canvas.height = Math.ceil(alto * escala)
        ctx!.setTransform(escala, 0, 0, escala, 0, 0)
        ctx!.fillStyle = '#ffffff'
        ctx!.fillRect(0, 0, ancho, alto)
        ctx!.textBaseline = 'top'
        let y = margen
        for (const l of contenido) {
          ctx!.font = (l.negrita ? 'bold ' : '') + l.tam + 'px Arial'
          ctx!.fillStyle = l.color
          ctx!.fillText(l.texto, margen, y)
          y += altoLinea(l)
        }
      }
      const nombre = 'entregas-' + desde + '-' + hasta
      if (formato === 'pdf') {
        // Render text in a canvas to preserve accented names and all Unicode characters.
        const altoPagina = medida.internal.pageSize.getHeight()
        const paginas: Linea[][] = [[]]
        let y = margen
        for (const linea of lineas) {
          if (y + altoLinea(linea) > altoPagina - margen && paginas[paginas.length - 1].length) {
            paginas.push([])
            y = margen
          }
          paginas[paginas.length - 1].push(linea)
          y += altoLinea(linea)
        }
        paginas.forEach((pagina, i) => {
          if (i) medida.addPage()
          dibujar(pagina, altoPagina, 2)
          medida.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, ancho, altoPagina)
        })
        medida.save(nombre + '.pdf')
      } else {
        const alto = margen * 2 + lineas.reduce((s, l) => s + altoLinea(l), 0)
        if (alto > 16000) throw new Error('El resumen es demasiado largo para una sola imagen. Usa el PDF o un rango menor.')
        dibujar(lineas, alto, Math.min(2, 16000 / alto))
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('No se pudo crear el PNG.')), 'image/png'))
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = nombre + '.png'
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
      }

    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo descargar el resumen.') }
    finally { setOcupado(false) }
  }
  if (!grupos.length) return null
  return <div className="rounded-2xl border border-gray-200 bg-white p-4 mb-5">
    <p className="text-sm font-semibold text-gray-900">Descargar lista de entregas</p>
    <p className="text-xs text-gray-500 mt-1 mb-3">Solo fechas, puntos de entrega, nombres y kits del resumen generado.</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={ocupado} onClick={() => descargar('pdf')} className="rounded-lg border border-[#c6302c] px-4 py-2 text-sm font-semibold text-[#c6302c] disabled:opacity-50">Descargar PDF</button>
      <button type="button" disabled={ocupado} onClick={() => descargar('png')} className="rounded-lg border border-[#c6302c] px-4 py-2 text-sm font-semibold text-[#c6302c] disabled:opacity-50">Descargar imagen (PNG)</button>
    </div>
    {ocupado && <p role="status" className="text-xs mt-2">Generando archivo…</p>}
    {error && <p role="alert" className="text-xs text-red-700 mt-2">{error}</p>}
  </div>
}

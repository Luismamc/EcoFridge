import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/session'
import { askClaude, imageBlockFromBase64, claudeErrorToResponse } from '@/lib/claude'

/**
 * POST /api/barcode/scan
 * Recibe una imagen base64 (ya comprimida por el cliente),
 * usa Claude (vision) para leer el número del código de barras,
 * y devuelve el número para buscarlo.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser()
    if (!auth.ok) return auth.response
    const body = await request.json()
    const { imageBase64 } = body as { imageBase64: string }

    if (!imageBase64) {
      return NextResponse.json(
        { error: 'La imagen es obligatoria' },
        { status: 400 }
      )
    }

    // Check image size (reject if too large, > 4MB base64 ~ 3MB image)
    const base64Data = imageBase64.split(',')[1] || imageBase64
    if (base64Data.length > 5_000_000) {
      return NextResponse.json(
        { error: 'La imagen es demasiado grande. Intenta de nuevo con mejor iluminacion.' },
        { status: 400 }
      )
    }

    const content = await askClaude({
      system: `Eres un experto en lectura de codigos de barras. Tu UNICA tarea es encontrar y extraer numeros de codigos de barras de imagenes.
Responde SOLO con el numero del codigo de barras, sin espacios, guiones ni puntos.
Los formatos mas comunes son EAN-13 (13 digitos), EAN-8 (8 digitos), UPC-A (12 digitos).
Si no ves claramente un codigo de barras, responde exactamente: NO_BARCODE
No expliques nada. Solo el numero o NO_BARCODE.`,
      content: [
        imageBlockFromBase64(imageBase64),
        {
          type: 'text',
          text: 'Examina esta imagen con atencion. Busca un codigo de barras formado por lineas verticales con numeros debajo. Extrae SOLO los numeros del codigo. Si no hay codigo de barras visible, responde NO_BARCODE.',
        },
      ],
      // Thinking counts toward max_tokens, so leave room beyond the short answer
      maxTokens: 4000,
      effort: 'low',
    })

    if (!content || content.toUpperCase() === 'NO_BARCODE') {
      return NextResponse.json(
        { error: 'No se detecto ningun codigo de barras en la imagen' },
        { status: 404 }
      )
    }

    // Clean the barcode number (remove spaces, dashes, dots, etc.)
    let barcode = content.replace(/[\s\-\.\,\/\\]/g, '').trim()

    // Remove any non-numeric characters except X (checksum)
    barcode = barcode.replace(/[^0-9X]/gi, '')

    if (!barcode || barcode.length < 8) {
      return NextResponse.json(
        { error: 'El codigo detectado no es valido (demasiado corto)' },
        { status: 404 }
      )
    }

    if (barcode.length > 14) {
      // If too long, try to extract just the numeric part
      const match = barcode.match(/\d{8,14}/)
      if (match) {
        barcode = match[0]
      }
    }

    return NextResponse.json({ barcode })
  } catch (error: any) {
    console.error('Error al escanear codigo de barras:', error?.message || error)
    
    const aiError = claudeErrorToResponse(error)
    if (aiError) {
      return NextResponse.json({ error: aiError.error }, { status: aiError.status })
    }

    return NextResponse.json(
      { error: 'No se pudo analizar la imagen. Intenta con mejor iluminacion o escribe el codigo manualmente.' },
      { status: 500 }
    )
  }
}

import { useRef, useEffect, useState, useCallback, useImperativeHandle, forwardRef } from 'react'
import { useTranslation } from 'react-i18next'

export interface SignaturePadRef {
  clear: () => void
  hasDrawn: () => boolean
}

interface Props {
  width?: number
  height?: number
  initialData?: string
  onChange?: (dataUrl: string) => void
}

const SignaturePad = forwardRef<SignaturePadRef, Props>(function SignaturePad(
  { width = 400, height = 150, initialData, onChange },
  ref
) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [isEmpty, setIsEmpty] = useState(!initialData)
  const initializedRef = useRef(false)
  const hasStrokeRef = useRef(false)
  const hasEverDrawnRef = useRef(!!initialData)

  const getCtx = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    return ctx
  }, [])

  useEffect(() => {
    const ctx = getCtx()
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    initializedRef.current = false
  }, [getCtx, width, height])

  useEffect(() => {
    if (initializedRef.current || !initialData) return
    const ctx = getCtx()
    if (!ctx) return
    const img = new Image()
    img.onload = () => {
      const currentCtx = getCtx()
      if (currentCtx) currentCtx.drawImage(img, 0, 0)
      initializedRef.current = true
    }
    img.src = initialData
  }, [getCtx, initialData])

  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const scaleX = width / rect.width
    const scaleY = height / rect.height

    if ('touches' in e) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY
      }
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    }
  }

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    const ctx = getCtx()
    if (!ctx) return
    const pos = getPos(e)
    ctx.beginPath()
    ctx.moveTo(pos.x, pos.y)
    setIsDrawing(true)
    hasStrokeRef.current = false
  }

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    if (!isDrawing) return
    const ctx = getCtx()
    if (!ctx) return
    const pos = getPos(e)
    ctx.lineTo(pos.x, pos.y)
    ctx.stroke()
    hasStrokeRef.current = true
  }

  const endDraw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    setIsDrawing(false)
    if (hasStrokeRef.current && onChange && canvasRef.current) {
      setIsEmpty(false)
      hasEverDrawnRef.current = true
      onChange(canvasRef.current.toDataURL('image/png'))
    }
  }

  const clear = useCallback(() => {
    const ctx = getCtx()
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    setIsEmpty(true)
    hasEverDrawnRef.current = false
    onChange?.('')
  }, [getCtx, width, height, onChange])

  useImperativeHandle(ref, () => ({ clear, hasDrawn: () => hasEverDrawnRef.current }), [clear])

  return (
    <div>
      <div
        className="inline-block rounded border border-finance-border"
        style={{ touchAction: 'none' }}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          className="cursor-crosshair"
          style={{
            width: '100%',
            maxWidth: width,
            height: 'auto',
            aspectRatio: `${width}/${height}`,
            touchAction: 'none'
          }}
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
        />
      </div>
      {isEmpty && (
        <p className="mt-1 text-xs text-finance-muted">{t('approval.signDescription')}</p>
      )}
    </div>
  )
})

export default SignaturePad

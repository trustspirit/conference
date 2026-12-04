import { useRef, useEffect, useState, useCallback, useImperativeHandle, forwardRef } from 'react'
import { useTranslation } from 'react-i18next'

export interface SignaturePadRef {
  clear: () => void
  hasDrawn: () => boolean
  /** Stop accepting strokes, e.g. right after the signature was saved. */
  lock: () => void
}

// On touch screens an always-live pad swallows every swipe that starts on it,
// so the page can't scroll past it; it waits for an explicit tap instead.
const isCoarsePointer = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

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
  // A stored signature is shown read-only until the user asks to sign again.
  const [editing, setEditing] = useState(() => !initialData && !isCoarsePointer())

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
    if (!editing) return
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
    if (!isDrawing) return
    e.preventDefault()
    const ctx = getCtx()
    if (!ctx) return
    const pos = getPos(e)
    ctx.lineTo(pos.x, pos.y)
    ctx.stroke()
    hasStrokeRef.current = true
  }

  const endDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return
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
    if (ctx) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.strokeStyle = '#000000'
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
    }
    setIsEmpty(true)
    hasEverDrawnRef.current = false
    // An empty pad is ready to sign, except on touch screens (see isCoarsePointer).
    setEditing(!isCoarsePointer())
    onChange?.('')
  }, [getCtx, width, height, onChange])

  useImperativeHandle(
    ref,
    () => ({
      clear,
      hasDrawn: () => hasEverDrawnRef.current,
      lock: () => {
        setIsDrawing(false)
        setEditing(false)
      }
    }),
    [clear]
  )

  const signAgain = () => {
    clear()
    setEditing(true)
  }
  const hasSignature = !isEmpty

  return (
    <div>
      <div
        className="relative inline-block rounded border border-finance-border"
        style={{ touchAction: editing ? 'none' : 'auto' }}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          aria-label={t('field.signature')}
          className={editing ? 'cursor-crosshair' : undefined}
          style={{
            width: '100%',
            maxWidth: width,
            height: 'auto',
            aspectRatio: `${width}/${height}`,
            touchAction: editing ? 'none' : 'auto'
          }}
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
        />
        {!editing && !hasSignature && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="absolute inset-0 flex items-center justify-center text-sm font-medium text-finance-primary"
          >
            {t('signature.tapToSign')}
          </button>
        )}
      </div>
      {!editing && hasSignature && (
        <div className="mt-1">
          <button
            type="button"
            onClick={signAgain}
            className="text-sm font-medium text-finance-primary underline-offset-2 hover:underline"
          >
            {t('signature.signAgain')}
          </button>
        </div>
      )}
      {editing && isEmpty && (
        <p className="mt-1 text-xs text-finance-muted">{t('approval.signDescription')}</p>
      )}
    </div>
  )
})

export default SignaturePad

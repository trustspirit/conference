import { cn } from '../../../lib/cn'

interface Props {
  label: string
  signature?: string | null
  signatureAlt: string
  name?: string
  centered?: boolean
}

export default function SignatureBlock({ label, signature, signatureAlt, name, centered }: Props) {
  return (
    <div className={centered ? 'text-center' : undefined}>
      <p className="mb-1 text-[10px] text-finance-muted">{label}</p>
      {signature && (
        <img
          src={signature}
          alt={signatureAlt}
          className={cn('mb-1 h-10', centered && 'mx-auto')}
        />
      )}
      <div
        className={cn(
          'w-32 border-t border-finance-border pt-0.5 text-[10px] text-finance-muted sm:w-40',
          centered && 'mx-auto'
        )}
      >
        {name || ' '}
      </div>
    </div>
  )
}

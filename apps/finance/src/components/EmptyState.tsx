interface Props {
  title: string
  description?: string
}

/**
 * Quiet, left-aligned empty state that sits in the same panel as the table it
 * replaces. Pages already carry their primary action in the header, so this
 * deliberately has no icon badge or duplicate call-to-action button.
 */
export default function EmptyState({ title, description }: Props) {
  return (
    <div className="finance-panel-soft rounded-lg px-5 py-8">
      <p className="text-sm font-medium text-finance-text">{title}</p>
      {description && <p className="mt-1 text-sm text-finance-muted">{description}</p>}
    </div>
  )
}

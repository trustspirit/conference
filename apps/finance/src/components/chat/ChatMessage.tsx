import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ChatMessage as ChatMessageType } from '../../types/chat'

interface Props {
  message: ChatMessageType
}

// Tailwind's preflight strips default element styles, so every element the
// assistant may emit needs explicit styling here.
const markdownComponents: Components = {
  h1: ({ children }) => (
    <h3 className="mb-1 mt-3 text-base font-semibold first:mt-0">{children}</h3>
  ),
  h2: ({ children }) => (
    <h3 className="mb-1 mt-3 text-base font-semibold first:mt-0">{children}</h3>
  ),
  h3: ({ children }) => <h4 className="mb-1 mt-3 font-semibold first:mt-0">{children}</h4>,
  h4: ({ children }) => <h4 className="mb-1 mt-3 font-semibold first:mt-0">{children}</h4>,
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 ml-5 list-disc space-y-1 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 ml-5 list-decimal space-y-1 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => <del className="text-finance-muted">{children}</del>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-finance-primary underline underline-offset-2"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-2 pl-3 text-finance-muted last:mb-0">{children}</blockquote>
  ),
  table: ({ children }) => (
    <div className="mb-2 overflow-x-auto last:mb-0">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-finance-border bg-finance-primary-surface px-2 py-1 text-left font-semibold">
      {children}
    </th>
  ),
  td: ({ children }) => <td className="border border-finance-border px-2 py-1">{children}</td>,
  pre: ({ children }) => (
    <pre className="mb-2 overflow-x-auto rounded bg-finance-primary-surface p-2 text-xs last:mb-0">
      {children}
    </pre>
  ),
  code: ({ children }) => (
    <code className="rounded bg-finance-primary-surface px-1 text-xs">{children}</code>
  ),
  hr: () => <hr className="my-3 border-finance-border" />
}

/**
 * Full-width transcript rather than bubbles: the question is a tinted block,
 * the answer runs plain beneath it at the panel's full width.
 */
export default function ChatMessage({ message }: Props) {
  if (message.role === 'user') {
    return (
      <div className="rounded-md bg-finance-primary-surface px-3 py-2 text-sm font-medium text-finance-text">
        <span className="whitespace-pre-wrap break-words">{message.content}</span>
      </div>
    )
  }

  return (
    <div className="break-words text-sm leading-relaxed text-finance-text">
      {/* No images: a model-written ![](url) would make the browser request that URL. */}
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={markdownComponents}
        disallowedElements={['img']}
        unwrapDisallowed
      >
        {message.content}
      </Markdown>
    </div>
  )
}

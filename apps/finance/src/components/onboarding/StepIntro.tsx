/** The one-line reason a guide step asks for something. */
export default function StepIntro({ children }: { children: React.ReactNode }) {
  return <p className="mb-5 text-sm leading-relaxed text-finance-muted">{children}</p>
}


type ModulePageProps = {
  title: string
  description: string
}

export default function ModulePage({
  title,
  description,
}: ModulePageProps) {
  return (
    <section>
      <div className="mb-8">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#246bfd]">
          Redstack MY · Workspace
        </p>
        <h1 className="text-[30px] font-extrabold tracking-[-0.045em] text-[#111a2c] sm:text-[36px]">
          {title}
        </h1>
        <p className="mt-2 text-sm text-[#7a8495]">{description}</p>
      </div>

      <div className="rounded-[20px] border border-[#e1e5eb] bg-white p-8 shadow-[0_8px_30px_rgba(24,39,75,.035)]">
        <h2 className="text-lg font-bold text-[#172033]">
          {title} workspace
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#7a8495]">
          This module is ready for development. Its forms, tables, business
          rules, and database integration will be added next.
        </p>
      </div>
    </section>
  )
}

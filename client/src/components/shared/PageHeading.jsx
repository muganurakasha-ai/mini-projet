export default function PageHeading({ eyebrow, title, description, actions }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><div className="mb-1 text-[9px] font-semibold uppercase tracking-[.2em] text-zinc-400">{eyebrow}</div><h2 className="font-display text-[22px] font-semibold tracking-tight">{title}</h2>{description && <p className="mt-1 text-xs text-zinc-500">{description}</p>}</div>{actions && <div className="flex items-center gap-2">{actions}</div>}</div>
}

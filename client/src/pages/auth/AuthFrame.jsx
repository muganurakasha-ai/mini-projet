import { ArrowUpRight, ShieldCheck, Sparkles, Zap } from 'lucide-react'

export default function AuthFrame({ children, eyebrow = 'CAMPUS PARKING, REIMAGINED' }) {
  return <div className="auth-shell min-h-screen bg-[#f6f6f5] text-zinc-950">
    <div className="grid min-h-screen lg:grid-cols-[1.04fr_.96fr]">
      <section className="relative hidden min-h-screen overflow-hidden bg-zinc-950 px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div className="absolute inset-0 auth-grid opacity-40" />
        <div className="absolute -right-32 top-1/4 h-[480px] w-[480px] rounded-full border border-white/10" />
        <div className="absolute -right-12 top-[31%] h-[320px] w-[320px] rounded-full border border-white/10" />
        <div className="absolute right-12 top-[40%] h-40 w-40 rounded-full border border-white/10" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-zinc-950"><Zap size={20} fill="currentColor" /></div>
          <div><p className="font-display text-lg font-bold tracking-tight">parkwise<span className="text-zinc-500">.</span></p><p className="text-[9px] uppercase tracking-[.24em] text-zinc-500">Campus mobility OS</p></div>
        </div>
        <div className="relative z-10 max-w-xl pb-8">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-3 py-1.5 text-[9px] font-semibold tracking-[.16em] text-zinc-300"><Sparkles size={12} /> {eyebrow}</div>
          <h1 className="font-display text-5xl font-semibold leading-[1.08] tracking-[-.055em] xl:text-6xl">A smarter way to <span className="text-zinc-500">move through</span> campus.</h1>
          <p className="mt-6 max-w-md text-sm leading-7 text-zinc-400">One verified register for parking access, reservations and campus mobility. Every decision recorded. Every bay accounted for.</p>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {[['01','Verify identity'],['02','Reserve a bay'],['03','Keep the record']].map(([n,label])=><div key={n} className="border-t border-white/15 pt-3"><p className="font-mono text-xs text-zinc-500">{n}</p><p className="mt-2 text-[11px] font-medium text-zinc-300">{label}</p></div>)}
          </div>
        </div>
        <div className="relative z-10 flex items-center justify-between text-[9px] text-zinc-600"><span>© 2026 PARKWISE · CPSRR</span><span className="flex items-center gap-1">RULE-CHECKED RECORDS <ArrowUpRight size={10} /></span></div>
      </section>
      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[440px]">
          <div className="mb-9 flex items-center gap-3 lg:hidden"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-950 text-white"><Zap size={18} /></div><div><p className="font-display text-lg font-bold">parkwise.</p><p className="text-[9px] uppercase tracking-[.2em] text-zinc-400">Campus mobility OS</p></div></div>
          {children}
          <p className="mt-10 text-center text-[10px] text-zinc-400">Protected campus access · ParkWise CPSRR · Release 3.0</p>
        </div>
      </section>
    </div>
  </div>
}

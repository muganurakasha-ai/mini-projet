import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'

export default function AppLayout() {
  const [navOpen, setNavOpen] = useState(false)
  return <div className="admin-app min-h-screen text-zinc-950">
    <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />
    <div className="admin-main-shell">
      <Topbar onMenuClick={() => setNavOpen(true)} />
      <main className="admin-main-content mx-auto max-w-[1680px] px-8 py-7"><Outlet /></main>
      <footer className="admin-footer"><span>© 2026 ParkWise Mobility Systems</span><span className="font-mono tracking-wide">CPSRR <i className="mx-2 not-italic text-zinc-300">/</i> RULE-CHECKED RECORDS</span></footer>
    </div>
  </div>
}

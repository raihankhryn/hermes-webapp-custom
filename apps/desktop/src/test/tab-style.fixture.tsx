import '@/styles.css'
import '@/app/redesign/tokens/index.css'
import '@/app/redesign/portal-shell.css'
import '@/app/shell/browser-session-tabs.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PaneTab, PaneTabLabel, PaneTabStrip } from '@/components/ui/pane-tab'
import { RootTooltipProvider } from '@/components/ui/tooltip'

function Strip({ kind }: { kind: string }) {
  const [tabs, setTabs] = useState(['Overview', 'Browser'])
  const [active, setActive] = useState('Overview')
  return <section data-tree-group={kind} data-zone-pane={kind} style={{ minWidth: 0 }}>
    <header data-panel-header="" style={{ height: 48, display: 'flex' }}>
      <PaneTabStrip data-zone-tabstrip={kind}>
        {tabs.map(title => <PaneTab key={title} active={title === active} role="tab" tabIndex={0}
          aria-selected={title === active} onActivate={() => setActive(title)}
          onClick={() => setActive(title)} onClose={() => {
            setTabs(current => current.filter(value => value !== title))
            setActive(tabs.find(value => value !== title) ?? '')
          }}>
          <PaneTabLabel>{title}</PaneTabLabel>
        </PaneTab>)}
      </PaneTabStrip>
    </header>
  </section>
}
function Fixture() {
  return <RootTooltipProvider><main style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
    <Strip kind="workspace" /><Strip kind="preview" />
    <Strip kind="session-tile:fixture" />
    <div><span className="portal-session-tab-title">Untitled chat</span></div>
  </main></RootTooltipProvider>
}
createRoot(document.getElementById('root')!).render(<Fixture />)

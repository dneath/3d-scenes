// Right rail: how it looks. Surface, light, world, lens, and output, as tabs
// so each set of instruments gets the full height.
import { useState } from 'react';
import { useStore } from '../state/store';
import type { SectionKey } from '../state/doc';
import { SECTION_DEFS } from '../state/doc';
import type { ParamValue } from '../state/params';
import { useAssets } from '../state/assets';
import { readImageFile } from '../lib/importers';
import { Section } from './Section';
import { ParamList } from './controls/ParamList';
import { PaletteEditor } from './controls/PaletteEditor';
import { GradientEditor } from './controls/GradientEditor';
import { ExportPanel } from './ExportPanel';
import { toast } from './toast';
import styles from './panels.module.css';

const TABS = [
  ['surface', 'Surface'],
  ['light', 'Light'],
  ['world', 'World'],
  ['lens', 'Lens'],
  ['output', 'Export'],
] as const;
type Tab = (typeof TABS)[number][0];

function readTab(): Tab {
  try {
    const t = localStorage.getItem('seedform.tab') as Tab | null;
    if (t && TABS.some(([k]) => k === t)) return t;
  } catch {
    // ignore
  }
  return 'surface';
}

export function RightRail() {
  const [tab, setTab] = useState<Tab>(readTab);
  const choose = (t: Tab) => {
    setTab(t);
    try {
      localStorage.setItem('seedform.tab', t);
    } catch {
      // ignore
    }
  };
  return (
    <aside className={styles.rail} aria-label="Look">
      <div className={styles.tabs} role="tablist" aria-label="Look settings">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`tab-${k}`}
            aria-selected={tab === k}
            aria-controls={`panel-${k}`}
            className={styles.tab}
            onClick={() => choose(k)}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className={styles.tabPanel}>
        {tab === 'surface' ? <SurfaceTab /> : null}
        {tab === 'light' ? <LightTab /> : null}
        {tab === 'world' ? <WorldTab /> : null}
        {tab === 'lens' ? <LensTab /> : null}
        {tab === 'output' ? <ExportPanel /> : null}
      </div>
    </aside>
  );
}

function Params({ section }: { section: SectionKey }) {
  const values = useStore((s) => s.doc[section]);
  const setParam = useStore((s) => s.setParam);
  return <ParamList defs={SECTION_DEFS[section]} values={values} onChange={(k: string, v: ParamValue) => setParam(section, k, v)} />;
}

const reset = (k: SectionKey) => () => useStore.getState().resetSection(k);

function SurfaceTab() {
  return (
    <>
      <Section title="Palette" lock="palette" onReset={reset('color')}>
        <PaletteEditor />
        <Params section="color" />
      </Section>
      <Section title="Material" lock="material" onReset={reset('material')}>
        <Params section="material" />
      </Section>
      <Section title="Pattern" lock="pattern" onReset={reset('pattern')}>
        <Params section="pattern" />
      </Section>
    </>
  );
}

function LightTab() {
  return (
    <Section title="Lighting" lock="lighting" onReset={reset('lighting')}>
      <Params section="lighting" />
    </Section>
  );
}

function WorldTab() {
  const type = useStore((s) => s.doc.background.type);
  return (
    <>
      <Section title="Backdrop" lock="world" onReset={reset('background')}>
        <Params section="background" />
        {type === 'gradient' || type === 'aurora' ? <GradientEditor label={type === 'aurora' ? 'Colors' : 'Stops'} /> : null}
        {type === 'image' ? <BackdropImage /> : null}
      </Section>
      <Section title="Atmosphere" lock="world" onReset={reset('atmosphere')}>
        <Params section="atmosphere" />
      </Section>
    </>
  );
}

function BackdropImage() {
  const name = useAssets((s) => s.backgroundName);
  const setImage = useAssets((s) => s.setBackgroundImage);
  return (
    <div className={styles.fileRow}>
      <label className={styles.fileButton}>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/avif"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              setImage(await readImageFile(f), f.name);
            } catch (err) {
              toast(err instanceof Error ? err.message : String(err), 'error');
            }
          }}
        />
        {name ? 'Replace image' : 'Choose image'}
      </label>
      <span className={styles.fileName}>{name ?? 'No image yet. Drop one on the canvas or choose a file.'}</span>
    </div>
  );
}

function LensTab() {
  return (
    <>
      <Section title="Camera & frame" onReset={reset('view')}>
        <Params section="view" />
      </Section>
      <Section title="Effects" lock="lens" onReset={reset('effects')}>
        <Params section="effects" />
      </Section>
      <Section title="Color grade" lock="lens" onReset={reset('grade')}>
        <Params section="grade" />
      </Section>
    </>
  );
}

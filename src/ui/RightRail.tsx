// Right rail: how it looks. Surface, light, world, lens, and output, as tabs
// so each set of instruments gets the full height.
import { useRef, useState } from 'react';
import { HandPointingIcon, ImageIcon } from '@phosphor-icons/react';
import { Button, TabsControl } from '../toolcraft/ui';
import { useStore } from '../state/store';
import type { SectionKey } from '../state/doc';
import { SECTION_DEFS } from '../state/doc';
import type { ParamValue } from '../state/params';
import { useAssets } from '../state/assets';
import { readImageFile } from '../lib/importers';
import { Note, Row, Section } from './Section';
import { Rail } from './Rail';
import { ParamList } from './controls/ParamList';
import { ColorList, PaletteEditor } from './controls/PaletteEditor';
import { GradientEditor } from './controls/GradientEditor';
import { ExportPanel } from './ExportPanel';
import { toast } from './toast';
import { useInteractPreview } from '../scene/bridge';

const TABS = [
  { value: 'surface', label: 'Surface' },
  { value: 'light', label: 'Light' },
  { value: 'world', label: 'World' },
  { value: 'lens', label: 'Lens' },
  { value: 'output', label: 'Export' },
] as const;
type Tab = (typeof TABS)[number]['value'];

function readTab(): Tab {
  try {
    const t = localStorage.getItem('seedform.tab') as Tab | null;
    if (t && TABS.some((x) => x.value === t)) return t;
  } catch {
    // Storage can be blocked; the first tab is fine.
  }
  return 'surface';
}

export function RightRail({ className }: { className?: string }) {
  const [tab, setTab] = useState<Tab>(readTab);
  const choose = (t: string) => {
    setTab(t as Tab);
    try {
      localStorage.setItem('seedform.tab', t);
    } catch {
      // Remembering the tab is a convenience only.
    }
  };
  return (
    <Rail
      label="Look"
      className={className}
      header={
        <div className="px-3 pt-3 pb-3 [&_[data-slot=tabs-trigger]]:flex-auto [&_[data-slot=tabs-trigger]]:!px-1">
          <TabsControl ariaLabel="Look settings" options={TABS} value={tab} onValueChange={choose} />
        </div>
      }
    >
      {tab === 'surface' ? <SurfaceTab /> : null}
      {tab === 'light' ? <LightTab /> : null}
      {tab === 'world' ? <WorldTab /> : null}
      {tab === 'lens' ? <LensTab /> : null}
      {tab === 'output' ? <ExportPanel /> : null}
    </Rail>
  );
}

function Params({ section, skip }: { section: SectionKey; skip?: string[] }) {
  const values = useStore((s) => s.doc[section]);
  const setParam = useStore((s) => s.setParam);
  return <ParamList defs={SECTION_DEFS[section]} values={values} skip={skip} section={section} onChange={(k: string, v: ParamValue) => setParam(section, k, v)} />;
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
      <Section
        title="Fuzz"
        lock="pattern"
        onReset={reset('fuzz')}
        description="Grows fibers on the surface: velvet, moss, grass or fur. Shown in the preview and in images; 3D files keep the bare surface."
      >
        <Params section="fuzz" />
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
  const stops = useStore((s) => s.doc.stops);
  const edit = useStore((s) => s.edit);
  return (
    <>
      <Section title="Backdrop" lock="world" onReset={reset('background')}>
        <Params section="background" skip={type === 'gradient' ? ['gradType', 'angle'] : undefined} />
        {type === 'gradient' ? <GradientEditor /> : null}
        {type === 'aurora' ? (
          <ColorList
            label="Colors"
            min={2}
            colors={stops.map((s) => s.color)}
            onChange={(colors) => edit((d) => ({ ...d, stops: colors.map((color, i) => ({ color, pos: colors.length > 1 ? i / (colors.length - 1) : 0 })) }))}
          />
        ) : null}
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
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Row>
        <Button type="button" variant="outline" className="w-full" onClick={() => input.current?.click()}>
          <ImageIcon />
          {name ? 'Replace image' : 'Choose image'}
        </Button>
        <input
          ref={input}
          type="file"
          hidden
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
      </Row>
      <Note>{name ?? 'No image yet. Drop one on the canvas or choose a file.'}</Note>
    </>
  );
}

/** The Interaction controls, the logo's only while a logo is on, and a way to try them in the viewport. */
function InteractionParams() {
  const logoOn = useStore((s) => s.doc.logo.enabled === true);
  const on = useStore((s) => s.doc.interact.enabled === true);
  const previewing = useInteractPreview((s) => s.on);
  const setPreviewing = useInteractPreview((s) => s.setOn);
  return (
    <>
      <Params section="interact" skip={logoOn ? undefined : ['logo', 'logoDrift']} />
      {on ? (
        <Row>
          <Button type="button" variant="outline" size="sm" aria-pressed={previewing} onClick={() => setPreviewing(!previewing)} title="Try it in the viewport (I)">
            <HandPointingIcon /> {previewing ? 'Stop interacting' : 'Try it in the viewport'}
          </Button>
        </Row>
      ) : null}
    </>
  );
}

function LensTab() {
  return (
    <>
      <Section title="Camera & frame" onReset={reset('view')}>
        <Params section="view" />
      </Section>
      <Section
        title="Motion"
        onReset={reset('motion')}
        description="A subtle loop: ripples through the forms, objects floating, wind in grass and particles. Every movement repeats exactly once per loop."
      >
        <Params section="motion" />
      </Section>
      <Section
        title="Interaction"
        onReset={reset('interact')}
        description="How the scene answers visitors in the web embed: it turns to face the pointer, and can follow phone tilt, drags and scrolling. Your logo can move with it."
      >
        <InteractionParams />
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

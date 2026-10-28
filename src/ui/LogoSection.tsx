// The Logo panel: turn your logo on, bring in its SVG, and choose how it
// sits in the scene. The file is stored in the document, so saved looks and
// look files keep it; nothing is uploaded anywhere.
import { useRef, useState } from 'react';
import { ArrowsOutCardinalIcon, ArrowCounterClockwiseIcon, MagnifyingGlassIcon, ShuffleIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { Button } from '../toolcraft/ui';
import { useStore } from '../state/store';
import { MAX_LOGO_BYTES } from '../state/doc';
import { LOGO } from '../state/sections';
import { parseLogo } from '../logo/ingest';
import { SAMPLE_LOGO } from '../logo/sample';
import { Note, Row, Section } from './Section';
import { ParamList } from './controls/ParamList';
import { CLEAR_RATIO, findClearerSeed, measureLegibility, type Legibility } from '../logo/legibility';
import { useInteractPreview, useLogoEdit } from '../scene/bridge';

// Where the logo sits and how it's turned, then how it looks.
const SPLIT = LOGO.findIndex((d) => d.key === 'makeRoom') + 1;
const PLACEMENT = LOGO.slice(0, SPLIT);
const APPEARANCE = LOGO.slice(SPLIT);

export function LogoSection() {
  const values = useStore((s) => s.doc.logo);
  const file = useStore((s) => s.doc.logoFile);
  const setParam = useStore((s) => s.setParam);
  const edit = useStore((s) => s.edit);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const editing = useLogoEdit((s) => s.editing);
  const setEditing = useLogoEdit((s) => s.setEditing);
  const turned = ['angle', 'tilt', 'roll'].some((k) => Number(values[k] ?? 0) !== 0);
  const [legibility, setLegibility] = useState<Legibility | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const seed = useStore((s) => s.doc.seed);
  const [checkedSeed, setCheckedSeed] = useState<number | null>(null);
  const [searched, setSearched] = useState<'moved' | 'stayed' | null>(null);
  // Contrast is measured against your framing, so a running Interact preview stops first.
  const check = async () => {
    useInteractPreview.getState().setOn(false);
    setChecking('check');
    setSearched(null);
    try {
      setLegibility(await measureLegibility());
      setCheckedSeed(useStore.getState().doc.seed);
    } finally {
      setChecking(null);
    }
  };
  const findSeed = async () => {
    useInteractPreview.getState().setOn(false);
    setChecking('find');
    try {
      const best = await findClearerSeed(12, (n) => setChecking(`find:${n}`));
      if (best) {
        setLegibility(best.legibility);
        setCheckedSeed(best.seed);
        setSearched(best.moved ? 'moved' : 'stayed');
      }
    } finally {
      setChecking(null);
    }
  };
  const fresh = legibility && checkedSeed === seed;
  const parsed = parseLogo(file?.text ?? SAMPLE_LOGO);
  const fills = parsed?.layers.length ?? 0;

  const take = async (f: File) => {
    setError(null);
    if (f.size > MAX_LOGO_BYTES) return setError(`That SVG is ${Math.round(f.size / 1000)} KB. Logos up to ${MAX_LOGO_BYTES / 1000} KB work; simplify the file and try again.`);
    const text = await f.text();
    if (!/<svg[\s>]/i.test(text)) return setError('That file isn’t an SVG. Export your logo as SVG and try again.');
    const logo = parseLogo(text);
    if (!logo) return setError('No filled shapes found in that SVG. Check that the logo has fills, not only an image or text.');
    if (logo.strokeOnly)
      return setError('This SVG is drawn with strokes only. Outline the strokes (Outline stroke in Figma, Object → Path → Outline Stroke in Illustrator) and import it again.');
    edit((d) => ({ ...d, logoFile: { name: f.name, text }, logo: { ...d.logo, enabled: true } }));
  };

  return (
    <Section title="Logo" onReset={() => useStore.getState().resetSection('logo')} defaultOpen={values.enabled === true}>
      <ParamList defs={PLACEMENT} values={values} onChange={(k, v) => setParam('logo', k, v)} />
      {values.enabled === true ? (
        <Row>
          <div className="flex gap-1.5">
            <Button type="button" variant="outline" size="sm" aria-pressed={editing} onClick={() => setEditing(!editing)} title="Drag the arrows to move the logo and the rings to turn it (L)">
              <ArrowsOutCardinalIcon /> {editing ? 'Done moving' : 'Move in viewport'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!turned}
              onClick={() => edit((d) => ({ ...d, logo: { ...d.logo, angle: 0, tilt: 0, roll: 0 } }))}
              title="Face the camera again: Turn, Tilt and Roll back to 0"
            >
              <ArrowCounterClockwiseIcon /> Straighten
            </Button>
          </div>
        </Row>
      ) : null}
      <ParamList defs={APPEARANCE} values={values} onChange={(k, v) => setParam('logo', k, v)} />
      <Row>
        <div className="flex gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
            <UploadSimpleIcon /> {file ? 'Replace SVG' : 'Add your logo (SVG)'}
          </Button>
          {file ? (
            <Button type="button" variant="outline" size="sm" onClick={() => edit((d) => ({ ...d, logoFile: null }))}>
              Use sample
            </Button>
          ) : null}
        </div>
        <input
          ref={input}
          type="file"
          hidden
          accept=".svg,image/svg+xml"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) await take(f);
            e.target.value = '';
          }}
        />
      </Row>
      <Note>
        {file ? `${file.name} · ${fills} ${fills === 1 ? 'color' : 'colors'}` : 'Using the sample mark until you add yours.'} It stays put on every seed and look, and saves with the look.
      </Note>
      {error ? <Note tone="error">{error}</Note> : null}
      {values.enabled === true ? (
        <>
          <Row>
            <div className="flex gap-1.5">
              <Button type="button" variant="outline" size="sm" loading={checking === 'check'} disabled={!!checking} onClick={check}>
                <MagnifyingGlassIcon /> Check contrast
              </Button>
              <Button type="button" variant="outline" size="sm" loading={!!checking?.startsWith('find')} disabled={!!checking} onClick={findSeed}>
                <ShuffleIcon /> Find a clearer seed
              </Button>
            </div>
          </Row>
          <Note>
            {checking?.startsWith('find:')
              ? `Trying seed ${checking.slice(5)} of 12…`
              : checking
                ? 'Measuring…'
                : fresh
                ? searched === 'stayed' && legibility.ratio < CLEAR_RATIO
                  ? `No nearby seed reads better; contrast stays near ${legibility.ratio.toFixed(1)}:1. The colors are what's close here: try another face color, the Light treatment, or a darker or lighter backdrop.`
                  : legibility.ratio >= CLEAR_RATIO
                    ? `Contrast ${legibility.ratio.toFixed(1)}:1 against what's behind it. Reads clearly.${searched === 'moved' ? ` Moved to seed ${seed}.` : ''}`
                    : `Contrast ${legibility.ratio.toFixed(1)}:1 against what's behind it, under the 3:1 a graphic needs.${searched === 'moved' ? ` Seed ${seed} was the clearest nearby.` : ''} Try a clearer seed, another face color, or the Light treatment.`
                : 'Measures the logo against what sits right behind it, by the WCAG 3:1 bar for graphics.'}
          </Note>
        </>
      ) : null}
    </Section>
  );
}

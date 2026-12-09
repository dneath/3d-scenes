// Left rail: what is being made. Seed, starting looks, the generator and its
// shape controls, composition, and your own files.
import { useRef, useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, DiceFiveIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { Button, ControlFieldLabel, Input } from '../toolcraft/ui';
import { cn } from '../toolcraft/ui/lib/utils';
import { useStore } from '../state/store';
import { useAssets } from '../state/assets';
import { GENERATORS, GENERATOR_ORDER } from '../generators';
import { LOOKS } from '../state/looks';
import { COMPOSITION } from '../state/sections';
import { intakeFile } from '../lib/intake';
import { ACCEPT_MODELS } from '../lib/importers';
import { Note, Row, Section } from './Section';
import { Rail } from './Rail';
import { ParamList } from './controls/ParamList';
import { GeneratorGlyph } from './icons';
import { MyLooks } from './MyLooks';
import { LogoSection } from './LogoSection';

/** Rows that read as a pressed choice in ember, the app's live-state tone. */
const choiceClass =
  'flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-md border border-transparent px-2 text-left transition-colors hover:bg-[color:color-mix(in_oklab,var(--foreground)_6%,transparent)] aria-pressed:border-[color:color-mix(in_oklab,var(--link)_45%,transparent)] aria-pressed:bg-[color:color-mix(in_oklab,var(--link)_12%,transparent)] aria-checked:border-[color:color-mix(in_oklab,var(--link)_45%,transparent)] aria-checked:bg-[color:color-mix(in_oklab,var(--link)_12%,transparent)] focus-visible:outline-2 focus-visible:outline-[color:var(--ring)]';

export function LeftRail({ className }: { className?: string }) {
  return (
    <Rail label="Scene" header={<SeedBlock />} className={className}>
      <MyLooks />
      <Looks />
      <Generators />
      <ShapeSection />
      <LogoSection />
      <Section title="Composition" onReset={() => useStore.getState().resetSection('composition')} defaultOpen={false}>
        <CompositionParams />
      </Section>
      <ImportSection />
    </Rail>
  );
}

function SeedBlock() {
  const seed = useStore((s) => s.doc.seed);
  const setSeed = useStore((s) => s.setSeed);
  const stepSeed = useStore((s) => s.stepSeed);
  const newSeed = useStore((s) => s.newSeed);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) {
      const n = parseInt(draft, 10);
      if (Number.isFinite(n)) setSeed(n);
    }
    setDraft(null);
  };
  return (
    <div className="flex flex-col gap-2 px-3 pt-3 pb-3">
      <label htmlFor="seed-input" className="w-fit">
        <ControlFieldLabel>Seed</ControlFieldLabel>
      </label>
      <div className="flex items-center gap-1">
        <Button type="button" variant="outline" size="icon" aria-label="Previous seed (←)" title="Previous seed (←)" onClick={() => stepSeed(-1)}>
          <ArrowLeftIcon />
        </Button>
        <Input
          id="seed-input"
          className="h-8 min-w-0 flex-1 text-center font-mono text-[15px] tracking-[0.12em] text-[color:var(--ember)]"
          inputMode="numeric"
          autoComplete="off"
          value={draft ?? String(seed).padStart(6, '0')}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              stepSeed(e.key === 'ArrowUp' ? 1 : -1);
            }
          }}
        />
        <Button type="button" variant="outline" size="icon" aria-label="Next seed (→)" title="Next seed (→)" onClick={() => stepSeed(1)}>
          <ArrowRightIcon />
        </Button>
        <Button type="button" variant="default" className="px-2.5" onClick={newSeed} title="Random seed (Space)">
          <DiceFiveIcon weight="fill" /> New seed
        </Button>
      </div>
      <SeedScale seed={seed} />
    </div>
  );
}

/** Where this seed sits in the 0–999,999 range, drawn on a tick scale. */
function SeedScale({ seed }: { seed: number }) {
  const pct = (seed / 999_999) * 100;
  return (
    <div
      className="relative h-2 [container-type:inline-size] bg-[repeating-linear-gradient(90deg,color-mix(in_oklab,var(--foreground)_22%,transparent)_0_1px,transparent_1px_10%)] [background-position:0_100%] [background-size:100%_4px] bg-no-repeat"
      aria-hidden="true"
    >
      <span className="absolute top-0 left-0 h-2 w-0.5 rounded-full bg-[color:var(--ember)]" style={{ transform: `translateX(${pct}cqw)` }} />
    </div>
  );
}

// Small renders of each starting look (scripts/render-look-previews.cjs): files on the website, inlined in the single-file build.
const PREVIEWS = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../assets/looks/*.webp', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [
    path.split('/').pop()!.replace('.webp', ''),
    url,
  ]),
);

function Looks() {
  const applyLook = useStore((s) => s.applyLook);
  const active = useStore((s) => s.activeLook);
  return (
    <Section title="Starting looks" description="Tuned scenes to start from. Pick one, then change anything.">
      <Row>
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
          {LOOKS.map((l) => (
            <li key={l.id}>
              <button type="button" className={cn(choiceClass, 'py-1')} aria-pressed={active === l.id} onClick={() => applyLook(l.id)}>
                {PREVIEWS[l.id] ? (
                  <img
                    src={PREVIEWS[l.id]}
                    alt=""
                    width={64}
                    height={36}
                    loading="lazy"
                    decoding="async"
                    className="block h-9 w-16 shrink-0 rounded-[3px] bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)] object-cover ring-1 ring-[color:color-mix(in_oklab,var(--foreground)_10%,transparent)]"
                  />
                ) : (
                  <span className="block h-9 w-16 shrink-0 rounded-[3px] bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)]" aria-hidden="true" />
                )}
                <span className="truncate text-xs-plus font-medium text-[color:var(--foreground)]">{l.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </Row>
    </Section>
  );
}

function Generators() {
  const generator = useStore((s) => s.doc.generator);
  const setGenerator = useStore((s) => s.setGenerator);
  return (
    <Section title="Shape">
      <Row>
        <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="Shape generator">
          {GENERATOR_ORDER.map((id, i) => {
            const g = GENERATORS[id];
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={generator === id}
                // An odd one out at the end spans both columns rather than leaving a hole.
                className={cn(choiceClass, 'items-start py-2', i === GENERATOR_ORDER.length - 1 && GENERATOR_ORDER.length % 2 === 1 && 'col-span-2')}
                onClick={() => setGenerator(id)}
                title={i < 10 ? `${g.name} (${(i + 1) % 10})` : g.name}
              >
                <GeneratorGlyph id={id} className="mt-0.5 size-5 shrink-0 text-[color:color-mix(in_oklab,var(--foreground)_80%,transparent)]" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-xs font-medium text-[color:var(--foreground)]">{g.name}</span>
                  <span className="text-2xs leading-tight text-[color:color-mix(in_oklab,var(--foreground)_60%,transparent)]">{g.blurb}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Row>
    </Section>
  );
}

function ShapeSection() {
  const generator = useStore((s) => s.doc.generator);
  const values = useStore((s) => s.doc.shape[s.doc.generator]);
  const setShapeParam = useStore((s) => s.setShapeParam);
  const resetSection = useStore((s) => s.resetSection);
  const g = GENERATORS[generator];
  return (
    <Section title={generator === 'imported' ? 'Extrude & arrange' : `${g.name} controls`} lock="shape" onReset={() => resetSection('shape')}>
      <ParamList defs={g.params} values={values} onChange={setShapeParam} />
    </Section>
  );
}

function CompositionParams() {
  const values = useStore((s) => s.doc.composition);
  const setParam = useStore((s) => s.setParam);
  return <ParamList defs={COMPOSITION} values={values} section="composition" onChange={(k, v) => setParam('composition', k, v)} />;
}

function ImportSection() {
  const source = useAssets((s) => s.source);
  const error = useAssets((s) => s.error);
  const resetSample = useAssets((s) => s.resetSample);
  const input = useRef<HTMLInputElement>(null);
  const generator = useStore((s) => s.doc.generator);
  const setGenerator = useStore((s) => s.setGenerator);
  const sample = source.kind === 'svg' && source.sample;
  return (
    <Section title="Your file">
      <Row>
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-dashed border-[color:color-mix(in_oklab,var(--border)_22%,transparent)] px-3 py-3 text-left transition-colors hover:border-[color:color-mix(in_oklab,var(--link)_60%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_4%,transparent)]"
        >
          <UploadSimpleIcon className="size-5 shrink-0 text-[color:var(--ember)]" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs-plus font-medium">Import SVG or 3D model</span>
            <span className="text-xs text-[color:color-mix(in_oklab,var(--foreground)_62%,transparent)]">SVG · GLB · glTF · OBJ · STL · PLY · FBX, or drop it on the canvas</span>
          </span>
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept={`.svg,${ACCEPT_MODELS},.json`}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) await intakeFile(f);
            e.target.value = '';
          }}
        />
      </Row>
      <Note>
        {source.kind === 'svg' ? (sample ? 'Using the sample bloom SVG.' : `SVG: ${source.name}`) : `Model: ${source.name} · ${source.triangles.toLocaleString()} triangles`}
      </Note>
      {generator !== 'imported' || !sample ? (
        <Row>
          <div className="flex gap-1.5">
            {generator !== 'imported' ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setGenerator('imported')}>
                Show it
              </Button>
            ) : null}
            {!sample ? (
              <Button type="button" variant="outline" size="sm" onClick={resetSample}>
                Back to sample
              </Button>
            ) : null}
          </div>
        </Row>
      ) : null}
      {error ? <Note tone="error">{error}</Note> : null}
      <Note>Files stay in this browser tab. They aren't uploaded or saved with the look.</Note>
    </Section>
  );
}

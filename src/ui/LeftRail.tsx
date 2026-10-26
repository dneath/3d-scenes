// Left rail: what is being made. Seed, starting looks, the generator and its
// shape controls, composition, and your own files.
import { useRef, useState } from 'react';
import { useStore } from '../state/store';
import { useAssets } from '../state/assets';
import { GENERATORS, GENERATOR_ORDER } from '../generators';
import { LOOKS } from '../state/looks';
import { COMPOSITION } from '../state/sections';
import { intakeFile } from '../lib/intake';
import { ACCEPT_MODELS } from '../lib/importers';
import { Section } from './Section';
import { ParamList } from './controls/ParamList';
import { GeneratorGlyph, IconArrowLeft, IconArrowRight, IconDice, IconUpload } from './icons';
import styles from './panels.module.css';

export function LeftRail() {
  return (
    <aside className={styles.rail} aria-label="Scene">
      <SeedBlock />
      <Looks />
      <Generators />
      <ShapeSection />
      <Section title="Composition" onReset={() => useStore.getState().resetSection('composition')} defaultOpen={false}>
        <CompositionParams />
      </Section>
      <ImportSection />
    </aside>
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
    <div className={styles.seed}>
      <label className={styles.seedLabel} htmlFor="seed-input">
        Seed
      </label>
      <div className={styles.seedRow}>
        <button type="button" className={styles.seedStep} onClick={() => stepSeed(-1)} aria-label="Previous seed" title="Previous seed (←)">
          <IconArrowLeft />
        </button>
        <input
          id="seed-input"
          className={styles.seedValue}
          inputMode="numeric"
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
        <button type="button" className={styles.seedStep} onClick={() => stepSeed(1)} aria-label="Next seed" title="Next seed (→)">
          <IconArrowRight />
        </button>
        <button type="button" className={styles.seedDice} onClick={newSeed} title="Random seed (Space)">
          <IconDice /> <span>New seed</span>
        </button>
      </div>
      <SeedScale seed={seed} />
    </div>
  );
}

/** Where this seed sits in the 0–999,999 range, drawn on the console's tick scale. */
function SeedScale({ seed }: { seed: number }) {
  const pct = (seed / 999_999) * 100;
  return (
    <div className={styles.seedScale} aria-hidden="true">
      <span className={styles.seedScaleNeedle} style={{ transform: `translateX(${pct}cqw)` }} />
    </div>
  );
}

function Looks() {
  const applyLook = useStore((s) => s.applyLook);
  const active = useStore((s) => s.activeLook);
  return (
    <Section title="Starting looks" defaultOpen>
      <ul className={styles.looks}>
        {LOOKS.map((l) => (
          <li key={l.id}>
            <button type="button" className={styles.look} aria-pressed={active === l.id} onClick={() => applyLook(l.id)}>
              <span className={styles.lookChips} aria-hidden="true">
                {(l.doc.colors ?? []).slice(0, 5).map((c, i) => (
                  <span key={i} style={{ background: c }} />
                ))}
              </span>
              <span className={styles.lookName}>{l.name}</span>
              <span className={styles.lookAfter}>after {l.after}</span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Generators() {
  const generator = useStore((s) => s.doc.generator);
  const setGenerator = useStore((s) => s.setGenerator);
  return (
    <Section title="Shape">
      <div className={styles.generators} role="radiogroup" aria-label="Shape generator">
        {GENERATOR_ORDER.map((id, i) => {
          const g = GENERATORS[id];
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={generator === id}
              className={styles.generator}
              onClick={() => setGenerator(id)}
              title={`${g.name} (${i + 1})`}
            >
              <GeneratorGlyph id={id} className={styles.generatorGlyph} />
              <span className={styles.generatorName}>{g.name}</span>
              <span className={styles.generatorBlurb}>{g.blurb}</span>
            </button>
          );
        })}
      </div>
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
  return <ParamList defs={COMPOSITION} values={values} onChange={(k, v) => setParam('composition', k, v)} />;
}

function ImportSection() {
  const source = useAssets((s) => s.source);
  const error = useAssets((s) => s.error);
  const resetSample = useAssets((s) => s.resetSample);
  const input = useRef<HTMLInputElement>(null);
  const generator = useStore((s) => s.doc.generator);
  const setGenerator = useStore((s) => s.setGenerator);
  return (
    <Section title="Your file">
      <div className={styles.importBox}>
        <button type="button" className={styles.importButton} onClick={() => input.current?.click()}>
          <IconUpload />
          <span>
            Import SVG or 3D model
            <small>SVG · GLB · glTF · OBJ · STL · PLY · FBX — or drop it on the canvas</small>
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
        <p className={styles.importStatus}>
          {source.kind === 'svg' ? (source.sample ? 'Using the sample bloom SVG.' : `SVG: ${source.name}`) : `Model: ${source.name} · ${source.triangles.toLocaleString()} triangles`}
          {generator !== 'imported' ? (
            <>
              {' '}
              <button type="button" className={styles.inlineLink} onClick={() => setGenerator('imported')}>
                Show it
              </button>
            </>
          ) : null}
          {!(source.kind === 'svg' && source.sample) ? (
            <>
              {' '}
              <button type="button" className={styles.inlineLink} onClick={resetSample}>
                Back to sample
              </button>
            </>
          ) : null}
        </p>
        {error ? (
          <p className={styles.importError} role="alert">
            {error}
          </p>
        ) : null}
        <p className={styles.importNote}>Files stay in this browser tab. They aren't uploaded or saved with the look.</p>
      </div>
    </Section>
  );
}

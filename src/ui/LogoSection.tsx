// The Logo panel: turn your logo on, bring in its SVG, and choose how it
// sits in the scene. The file is stored in the document, so saved looks and
// look files keep it; nothing is uploaded anywhere.
import { useRef, useState } from 'react';
import { UploadSimpleIcon } from '@phosphor-icons/react';
import { Button } from '../toolcraft/ui';
import { useStore } from '../state/store';
import { MAX_LOGO_BYTES } from '../state/doc';
import { LOGO } from '../state/sections';
import { parseLogo } from '../logo/ingest';
import { SAMPLE_LOGO } from '../logo/sample';
import { Note, Row, Section } from './Section';
import { ParamList } from './controls/ParamList';

export function LogoSection() {
  const values = useStore((s) => s.doc.logo);
  const file = useStore((s) => s.doc.logoFile);
  const setParam = useStore((s) => s.setParam);
  const edit = useStore((s) => s.edit);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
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
      <ParamList defs={LOGO} values={values} onChange={(k, v) => setParam('logo', k, v)} />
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
    </Section>
  );
}

// My looks: save the current scene under a name, then reopen, update, rename
// or delete it. Saved in this browser; Export → Look still writes a file.
import { useState } from 'react';
import { ArrowsClockwiseIcon, FloppyDiskIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { toast as sonner } from 'sonner';
import { Button, Input, PanelIconButton } from '../toolcraft/ui';
import { useStore } from '../state/store';
import { useLibrary, type SavedLook } from '../state/library';
import { GENERATORS } from '../generators';
import { LOOKS } from '../state/looks';
import { bridge } from '../scene/bridge';
import { Note, Row, Section } from './Section';
import { toast } from './toast';

const THUMB_W = 240;

function nameFor(generator: keyof typeof GENERATORS, seed: number, activeLook: string | null) {
  const base = LOOKS.find((l) => l.id === activeLook)?.name ?? GENERATORS[generator].name;
  return `${base} ${String(seed).padStart(6, '0')}`;
}

function suggestedName() {
  const { doc, activeLook } = useStore.getState();
  return nameFor(doc.generator, doc.seed, activeLook);
}

export function MyLooks() {
  const looks = useLibrary((s) => s.looks);
  const [name, setName] = useState('');
  // Follows the scene, so the suggestion always names what you'd save.
  const placeholder = useStore((s) => nameFor(s.doc.generator, s.doc.seed, s.activeLook));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const thumb = await bridge.snapshot(THUMB_W);
      const saved = useLibrary.getState().save(name || suggestedName(), useStore.getState().doc, thumb);
      setName('');
      toast(`Saved “${saved.name}” to My looks`);
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="My looks" description="Scenes you save here stay in this browser on this device. To move a look elsewhere, use Export → Look.">
      <Row>
        <form
          className="flex min-w-0 items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Input
            aria-label="Name for the saved look"
            className="h-8 min-w-0 flex-1"
            placeholder={placeholder}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={busy} loading={busy}>
            <FloppyDiskIcon /> Save
          </Button>
        </form>
      </Row>
      {looks.length ? (
        <Row>
          <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Saved looks">
            {looks.map((l, i) => (
              <SavedRow key={l.id} look={l} index={i} />
            ))}
          </ul>
        </Row>
      ) : (
        <Note>Nothing saved yet. Name the current scene and press Save.</Note>
      )}
    </Section>
  );
}

function SavedRow({ look, index }: { look: SavedLook; index: number }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(look.name);
  const library = useLibrary.getState;

  const open = () => {
    useStore.getState().loadDoc(look.doc, look.name);
    useStore.setState({ activeLook: null });
  };
  const run = (fn: () => void) => {
    try {
      fn();
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  return (
    <li className="group flex min-w-0 items-center gap-2 rounded-md px-1 py-1 hover:bg-[color:color-mix(in_oklab,var(--foreground)_5%,transparent)]">
      <button type="button" onClick={open} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left" title={`Open “${look.name}”`}>
        {look.thumb ? (
          <img src={look.thumb} alt="" className="h-9 w-16 shrink-0 rounded-sm object-cover" draggable={false} />
        ) : (
          <span className="block h-9 w-16 shrink-0 rounded-sm bg-[color:var(--muted)]" />
        )}
        {editing ? null : (
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-xs-plus font-medium">{look.name}</span>
            <span className="truncate text-xs text-[color:color-mix(in_oklab,var(--foreground)_60%,transparent)]">
              {GENERATORS[look.doc.generator].name} · {new Date(look.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </span>
          </span>
        )}
      </button>
      {editing ? (
        <Input
          aria-label={`Rename ${look.name}`}
          autoFocus
          className="h-8 min-w-0 flex-1"
          value={draft}
          maxLength={80}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            run(() => library().rename(look.id, draft));
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setDraft(look.name);
              setEditing(false);
            }
          }}
        />
      ) : (
        <span className="flex shrink-0 items-center opacity-70 group-focus-within:opacity-100 group-hover:opacity-100">
          <PanelIconButton
            label={`Update “${look.name}” with the current scene`}
            onClick={() =>
              void bridge.snapshot(THUMB_W).then((thumb) =>
                run(() => {
                  library().replace(look.id, useStore.getState().doc, thumb);
                  toast(`Updated “${look.name}”`);
                }),
              )
            }
          >
            <ArrowsClockwiseIcon />
          </PanelIconButton>
          <PanelIconButton
            label={`Rename “${look.name}”`}
            onClick={() => {
              setDraft(look.name);
              setEditing(true);
            }}
          >
            <PencilSimpleIcon />
          </PanelIconButton>
          <PanelIconButton
            label={`Delete “${look.name}”`}
            onClick={() =>
              run(() => {
                const gone = library().remove(look.id);
                if (gone)
                  sonner(`Deleted “${gone.name}”`, {
                    duration: 6000,
                    action: { label: 'Undo', onClick: () => run(() => library().restore(gone, index)) },
                  });
              })
            }
          >
            <TrashIcon />
          </PanelIconButton>
        </span>
      )}
    </li>
  );
}

// Saving files. In a normal browser tab this is an ordinary download. Inside
// a claude.ai artifact, downloads go through the viewer's save prompt, which
// only accepts some extensions — 3D formats are wrapped in a .zip there.

type Downloads = { save: (req: { filename: string; data: Blob | ArrayBuffer | string }) => Promise<{ status: string }> };
type ClaudeHost = { use: (name: string) => Promise<unknown> };

const ARTIFACT_ALLOWED = ['png', 'jpg', 'jpeg', 'webp', 'json', 'txt', 'md', 'zip', 'svg', 'html', 'csv'];

let downloadsPromise: Promise<Downloads | null> | null = null;

function hostDownloads(): Promise<Downloads | null> {
  const host = (window as unknown as { claude?: ClaudeHost }).claude;
  if (!host?.use) return Promise.resolve(null);
  downloadsPromise ??= host.use('downloads').then((d) => (d as Downloads) ?? null).catch(() => null);
  return downloadsPromise;
}

export function insideArtifact() {
  return !!(window as unknown as { claude?: ClaudeHost }).claude?.use;
}

export async function saveFile(filename: string, data: Blob): Promise<'saved' | 'declined'> {
  const downloads = await hostDownloads();
  if (downloads) {
    let name = filename;
    let payload: Blob = data;
    const ext = filename.split('.').pop()?.toLowerCase() ?? '';
    if (!ARTIFACT_ALLOWED.includes(ext)) {
      const bytes = new Uint8Array(await data.arrayBuffer());
      const { zipSync } = await import('fflate');
      const zipped = zipSync({ [filename]: bytes }, { level: 6 });
      payload = new Blob([zipped as BlobPart], { type: 'application/zip' });
      name = `${filename}.zip`;
    }
    try {
      await downloads.save({ filename: name, data: payload });
      return 'saved';
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'declined') return 'declined';
      throw new Error((err as { message?: string })?.message ?? 'The download was refused.');
    }
  }
  if (insideArtifact()) {
    // A plain download link is inert inside the artifact frame; say so instead of failing silently.
    throw new Error('Saving files isn’t available in this view. Open the artifact in claude.ai, or run Formscape locally (see the README).');
  }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}

// Feature checks that UI needs before it loads the code that uses them.

/** WebCodecs video encoding, for the loop export. */
export function canEncodeVideoHere(): boolean {
  return typeof window !== 'undefined' && 'VideoEncoder' in window;
}

/** True on phones and tablets, where hints about keys, clicks and dragging make no sense. */
export const TOUCH = window.matchMedia('(pointer: coarse)').matches;

export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches;

/** Saves a finished file. Android puts it in Downloads. */
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The download reads from this address, so it has to outlive the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

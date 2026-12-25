/**
 * Copies text to the clipboard with a fallback for browsers without the async
 * Clipboard API (or insecure contexts). Returns true only when the copy
 * actually succeeded, so the UI can show the real result.
 */
export async function copyTextToClipboard(
  text: string,
  env: { clipboard?: Pick<Clipboard, 'writeText'> | null; document?: Document } = {},
): Promise<boolean> {
  const doc = env.document ?? (typeof document !== 'undefined' ? document : undefined);
  let clipboard = env.clipboard;
  if (clipboard === undefined) {
    try {
      clipboard = typeof navigator !== 'undefined' ? (navigator.clipboard ?? null) : null;
    } catch {
      clipboard = null;
    }
  }

  if (clipboard) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // Permission denied or insecure context: try the legacy path below.
    }
  }

  if (!doc) return false;
  let textarea: HTMLTextAreaElement | null = null;
  try {
    textarea = doc.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    (doc.body ?? doc.documentElement).appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    // Typed structurally: the DOM lib still marks execCommand as deprecated.
    const exec = (doc as Document & { execCommand?: (commandId: string) => boolean }).execCommand;
    const succeeded = typeof exec === 'function' ? exec.call(doc, 'copy') : false;
    return succeeded === true;
  } catch {
    return false;
  } finally {
    textarea?.remove();
  }
}

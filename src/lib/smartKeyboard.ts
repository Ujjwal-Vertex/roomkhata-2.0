/**
 * Global smart keyboard defaults for natural-language inputs across Web, Android WebView & iOS.
 * Enables native keyboard autocorrect, spelling check, and typing suggestions on text/search/textarea
 * fields while keeping email, password, URL, UPI ID, Room ID, OTP, and numeric fields strictly exact.
 */

const EXACT_TYPES = new Set([
  'email',
  'password',
  'url',
  'number',
  'tel',
  'date',
  'datetime-local',
  'month',
  'week',
  'time',
  'color',
  'range',
  'file',
  'checkbox',
  'radio',
  'hidden',
  'submit',
  'button',
  'reset',
]);

const EXACT_INPUT_MODES = new Set(['numeric', 'decimal', 'tel', 'email', 'url']);

const EXACT_HINT_RE =
  /(email|e-mail|password|passcode|\botp\b|\bpin\b|\bupi\b|\bvpa\b|https?:|spotify\.com|\burl\b|link|room\s*id|room\s*code|invite\s*code|member\s*code|secret|api\s*key|token|phone|mobile|@example|@okaxis|@ybl|@ibl)/i;

const NAME_HINT_RE =
  /(full\s*name|your\s*name|member\s*name|room\s*name|display\s*name|payee\s*name|person\s*name|friend\s*name)/i;

function isExactField(el: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (el.getAttribute('data-no-autocorrect') === 'true') return true;
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (EXACT_TYPES.has(type)) return true;
    const inputMode = (el.getAttribute('inputmode') || '').toLowerCase();
    if (EXACT_INPUT_MODES.has(inputMode)) return true;
  }

  const hint = [
    el.getAttribute('name') || '',
    el.id || '',
    el.getAttribute('placeholder') || '',
    el.getAttribute('aria-label') || '',
    el.getAttribute('autocomplete') || '',
  ].join(' ');

  return EXACT_HINT_RE.test(hint);
}

function applySmartKeyboardAttrs(el: HTMLInputElement | HTMLTextAreaElement) {
  if (el.getAttribute('data-rk-smart-kbd') === '1') return;

  // Respect explicitly authored JSX attributes if the component already opted out
  const explicitAutoCorrect = el.getAttribute('autocorrect');
  const exact = isExactField(el);

  if (exact) {
    el.setAttribute('autocorrect', 'off');
    el.setAttribute('autocapitalize', 'none');
    el.setAttribute('spellcheck', 'false');
    el.setAttribute('data-rk-smart-kbd', '1');
    return;
  }

  if (explicitAutoCorrect === 'off') {
    el.setAttribute('data-rk-smart-kbd', '1');
    return;
  }

  const hint = [
    el.getAttribute('name') || '',
    el.id || '',
    el.getAttribute('placeholder') || '',
    el.getAttribute('aria-label') || '',
  ].join(' ');

  el.setAttribute('autocorrect', 'on');
  el.setAttribute('spellcheck', 'true');
  el.spellcheck = true;
  if (!el.getAttribute('autocapitalize')) {
    el.setAttribute('autocapitalize', NAME_HINT_RE.test(hint) ? 'words' : 'sentences');
  }
  el.setAttribute('data-rk-smart-kbd', '1');
}

function scanContainer(root: ParentNode) {
  const fields = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  fields.forEach(applySmartKeyboardAttrs);
}

export function initSmartKeyboardDefaults(): () => void {
  if (typeof document === 'undefined') return () => {};

  scanContainer(document);

  // Synchronous capture handler ensures Android/iOS IME receives attributes before opening keyboard
  const handleFocusIn = (e: FocusEvent) => {
    const target = e.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      applySmartKeyboardAttrs(target);
    }
  };

  document.addEventListener('focusin', handleFocusIn, true);

  let rafId: number | null = null;
  const observer = new MutationObserver(() => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      scanContainer(document);
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  return () => {
    document.removeEventListener('focusin', handleFocusIn, true);
    observer.disconnect();
    if (rafId !== null) window.cancelAnimationFrame(rafId);
  };
}

// Judge Demo: a random key kept in this browser stands in for an account, so
// a judge lands in a live notebook with no sign-in or passphrase.
const STORAGE_KEY = 'tutorpen-studio-demo-key';

function randomKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function demoKey(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return saved;
    const fresh = randomKey();
    localStorage.setItem(STORAGE_KEY, fresh);
    return fresh;
  } catch {
    // Private windows without storage still get a notebook for this visit.
    return (memoryKey ??= randomKey());
  }
}

let memoryKey: string | undefined;

export function resetDemo(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    memoryKey = undefined;
  }
}

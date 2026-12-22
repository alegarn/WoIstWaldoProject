/**
 * Replay the once-per-device hide-shape cue from the Home overflow menu.
 * Clears the `hideShapeCueSeen` flag BEFORE navigating (Decision 5:
 * clear-before-navigate) so the fresh HidingPathScreen mount re-reads the
 * flag and plays the cue. The flag clear is best-effort — a storage failure
 * must never block the replay navigation. Dependencies are injected so the
 * App.tsx wiring stays a one-liner.
 */
type ReplayHideShapeCueDeps = {
  setSeen: (value: boolean) => Promise<unknown>;
  navigate: (screenName: string) => void;
};

export async function replayHideShapeCue({ setSeen, navigate }: ReplayHideShapeCueDeps): Promise<void> {
  try {
    await setSeen(false);
  } catch {
    // flag clear is best-effort; replay must still navigate
  }
  navigate('HidingPathScreen');
}

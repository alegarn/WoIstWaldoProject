// HideShapeDemo v3 GREEN contract suite (hide-shape-cue-v3-simple-plan Task 2a).
//
// Pins the simplified 6-beat tutorial contract: a `pointerEvents="none"` root
// (`game.picture.hide-cue`) carrying the `game.picture.hideCueLabel` v3 a11y
// copy; ONE big-text row (`game.picture.hide-cue-title`, fontSize 22 bold,
// numberOfLines 2, adjustsFontSizeToFit) rendered ABOVE the demo box whose
// text swaps per beat (hideCueTitleHide → hideCueTitleTooLoose →
// hideCueTitleBetter → hideCueTitleMoral); exactly TWO drawings, both
// primaryColor, living inside ONE barn-centered content wrapper (background +
// both polylines) with `transform: [{translateX: −(BARN_CENTER.x − 0.5) ·
// CONTENT_ZOOM · demoSide}, {scale: CONTENT_ZOOM}]` so the barn lands at the
// demo-box center on every screen: the loose circle self-traces during B2
// (900–2406ms, 70ms cadence) and fades out (250ms) at the end of B3, the
// tight contour self-traces during B4 (3406–5012ms); v3.1 adds two verdict
// marks INSIDE the content wrapper, placed in the barn wrapper-local basis
// (BARN_CENTER anchors map through the wrapper transform onto the visible
// barn; sizes are spec/CONTENT_ZOOM) — the red ✗ cross pops in (opacity 0→1 +
// scale 0.6→1, 200ms) at the B3 start and fades out (250ms) together with
// the loose stroke at the B3 end (`game.picture.hide-cue-cross`), and the
// green ✓ tick pops at the B5 start (B5 = 750ms hold + 250ms check fade,
// total duration unchanged) and drops at the B6 start
// (`game.picture.hide-cue-check`); the tight contour px mapping adds the
// device-tuned TIGHT_CONTOUR_NUDGE (+0.012/+0.018 normalized,
// screen-independent); NO verdict pills, NO
// captions, NO corridor band, NO guess strokes — those nodes never exist at
// any point of the playback; the demo renders null after ≈7.6s (beats sum
// 7412ms + 200ms fade); the demo box side is clamped to
// `screenHeight − OVERLAY_CHROME_RESERVE_PX` (landscape-safe, big-text title
// stays on-screen); playback never restarts on parent re-renders with new
// prop object identity; clean unmount mid-play; every animation on the JS
// driver (`useNativeDriver: false`).
//
// Timing harness is copied from the repo's only real-Animated precedent
// (__tests__/ModeCue.test.tsx:37-61): manual `Date.now` mock + stepped manual
// clock — TimingAnimation eases on Date.now(), which jest fake timers do NOT
// fake — plus a 16ms rAF shim. This suite's own advance step is 16ms (exactly
// one rAF frame).

import React from 'react';
import { Animated, PixelRatio, StyleSheet } from 'react-native';
import type { TestInstance, TestNode } from 'test-renderer';
import { act, render, type RenderResult } from '@testing-library/react-native';

import HideShapeDemo, {
  OVERLAY_CHROME_RESERVE_PX,
  CONTENT_ZOOM,
  TIGHT_CONTOUR_NUDGE,
  MARK_CHECK,
} from '../components/Picture/HideShapeDemo';
import { BARN_CENTER } from '../utils/shapeDemoData';
import { GlobalStyle } from '../constants/theme';
import i18n from '../i18n';

const IMAGE_DIMS = { width: 320, height: 240 };
const DEFAULT_SCREEN_HEIGHT = 640;
// Closed-loop polylines: 18 resampled points → 17 drawn bars each (the wrap
// segment from last point back to the first is zero-length and filtered).
const LOOSE_BARS = 17;
const TIGHT_BARS = 17;
const ROOT_TEST_ID = 'game.picture.hide-cue';
const TITLE_TEST_ID = 'game.picture.hide-cue-title';
const CROSS_TEST_ID = 'game.picture.hide-cue-cross';
const CHECK_TEST_ID = 'game.picture.hide-cue-check';
const VERDICT_TEST_ID = 'game.picture.hide-cue-verdict';
const CAPTION_TEST_ID = 'game.picture.hide-cue-caption';
const BAND_TEST_ID = 'game.picture.trace-band';
const LABEL = i18n.t('game.picture.hideCueLabel');
const TITLE_HIDE = i18n.t('game.picture.hideCueTitleHide');
const TITLE_TOO_LOOSE = i18n.t('game.picture.hideCueTitleTooLoose');
const TITLE_BETTER = i18n.t('game.picture.hideCueTitleBetter');
const TITLE_MORAL = i18n.t('game.picture.hideCueTitleMoral');
// Explicitly off-center normalized fixture (traced barn element centroid,
// planning/hide-shape-cue-v3-simple-plan Decision): centered placeholder
// data must not satisfy the framing pins vacuously.
const BARN_NORMALIZED_CENTER = BARN_CENTER;
// Beat boundaries (ms) per the plan's beat table — 70ms/16ms segment cadence
// over 17 bars each: B1 text 900; B2 trace 1206 + 300 hold = 2406; B3 text
// 750 + 250 fade = 3406; B4 trace 1206 + 400 hold = 5012; B5 750 + 250 check
// fade = 6012; B6 7412; fade-out 200 → 7612. Assertions use targeted advances
// with slack for ~16ms of frame-quantization drift.
const B1_END_MS = 900;
const B2_END_MS = 2406;
const B3_END_MS = 3406;
const B4_END_MS = 5012;
const B5_END_MS = 6012;
const B6_END_MS = 7412;
const DEMO_END_MS = 7612;
// Self-trace chain span: 17 bars at a 70ms stagger, each easing 16ms.
const TRACE_CHAIN_MS = (LOOSE_BARS - 1) * 70 + 16;
const B2_TRACE_END_MS = B1_END_MS + TRACE_CHAIN_MS;

// --- timing harness ----------------------------------------------------------

let mockClockMs = 0;

function useFakeAnimationTimers() {
  jest.useFakeTimers();
  mockClockMs = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => mockClockMs);
  // RN's jest setup maps requestAnimationFrame to setTimeout(cb, 0); the 16ms
  // frame bounds every timer chain so JS-driven animations progress per frame.
  jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb: (time: number) => void) =>
    setTimeout(() => cb(jest.now()), 16),
  );
}

const advance = async (ms: number) => {
  let elapsed = 0;
  while (elapsed < ms) {
    const step = Math.min(16, ms - elapsed);
    mockClockMs += step;
    await act(async () => {
      jest.advanceTimersByTime(step);
      await Promise.resolve();
    });
    elapsed += step;
  }
};

// --- helpers -----------------------------------------------------------------

type Style = Record<string, any>;

async function renderDemo(
  dims: { width: number; height: number } = IMAGE_DIMS,
  screenHeight: number = DEFAULT_SCREEN_HEIGHT
): Promise<RenderResult> {
  return render(<HideShapeDemo imageDimensionStyle={dims} screenHeight={screenHeight} />);
}

function styleOf(node: TestInstance): Style {
  return StyleSheet.flatten(node.props.style ?? []) ?? {};
}

function findRoot(view: RenderResult): TestInstance | null {
  const matches = view.container.queryAll(
    (node) => node.props.testID === ROOT_TEST_ID
  );
  return matches[0] ?? null;
}

function findLabeledNode(view: RenderResult): TestInstance | null {
  const matches = view.container.queryAll(
    (node) => node.props.accessibilityLabel === LABEL
  );
  return matches[0] ?? null;
}

function findTitles(view: RenderResult): TestInstance[] {
  return view.container.queryAll(
    (node) => node.props.testID === TITLE_TEST_ID
  );
}

function findPills(view: RenderResult): TestInstance[] {
  return view.container.queryAll(
    (node) => node.props.testID === VERDICT_TEST_ID
  );
}

function findCaptions(view: RenderResult): TestInstance[] {
  return view.container.queryAll(
    (node) => node.props.testID === CAPTION_TEST_ID
  );
}

function findBandRoot(view: RenderResult): TestInstance | null {
  const matches = view.container.queryAll(
    (node) => node.props.testID === BAND_TEST_ID
  );
  return matches[0] ?? null;
}

function findMark(view: RenderResult, testID: string): TestInstance[] {
  return view.container.queryAll((node) => node.props.testID === testID);
}

// Pop state of a verdict mark: the scale Animated.Value sits in the wrapper's
// transform as `{scale}` (0.6 → 1).
function markScale(style: Style): number | undefined {
  const transform = style.transform;
  if (!Array.isArray(transform)) {
    return undefined;
  }
  const entry = transform.find(
    (item: Style) => item && typeof item === 'object' && 'scale' in item
  );
  return entry?.scale;
}

function findBarsInside(
  view: RenderResult,
  mark: TestInstance,
  color: string
): TestInstance[] {
  return view.container.queryAll(
    (node) =>
      typeof node.type === 'string' &&
      styleOf(node).backgroundColor === color &&
      isInsideNode(node, mark)
  );
}

function isInsideNode(node: TestInstance, ancestor: TestInstance): boolean {
  let current: TestInstance | null = node.parent;
  while (current) {
    if (current === ancestor) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

// v2 teaching-loop nodes (verdict pill / caption / corridor band) plus the
// guess-stroke colors must never exist in the v3 tree.
function assertNoV2Nodes(view: RenderResult): void {
  expect(findPills(view)).toHaveLength(0);
  expect(findCaptions(view)).toHaveLength(0);
  expect(findBandRoot(view)).toBeNull();
  expect(findStrokeBars(view, GlobalStyle.color.error500)).toHaveLength(0);
  expect(findStrokeBars(view, GlobalStyle.color.info)).toHaveLength(0);
  expect(findStrokeBars(view, GlobalStyle.color.success)).toHaveLength(0);
}

// Self-traced stroke bars are thin rotated bars (4px height); corridor band
// bars are wide and carry only the static band translucency, so a 1–10px
// height window isolates the animated strokes.
function matchesStrokeBarStyle(style: Style, color: string): boolean {
  const stroke = style.height;
  return (
    typeof stroke === 'number' &&
    stroke >= 1 &&
    stroke <= 10 &&
    style.borderRadius === stroke / 2 &&
    style.backgroundColor === color &&
    style.position === 'absolute' &&
    typeof style.width === 'number' &&
    style.width > 0 &&
    typeof style.left === 'number' &&
    typeof style.top === 'number'
  );
}

// Host nodes only: composite Animated nodes duplicate every match.
function findStrokeBars(view: RenderResult, color: string): TestInstance[] {
  return view.container.queryAll(
    (node) =>
      typeof node.type === 'string' &&
      matchesStrokeBarStyle(styleOf(node), color)
  );
}

// v14 test-renderer snapshots Animated styles as plain numbers on host nodes,
// so opacity state is read from the (per-access refreshed) style snapshot.
function visibleCount(nodes: TestInstance[]): number {
  return nodes.filter((node) => (styleOf(node).opacity as number) > 0).length;
}

function visibleStrokeCount(view: RenderResult, color: string): number {
  return visibleCount(findStrokeBars(view, color));
}

function findDemoBox(view: RenderResult, demoSide: number): TestInstance | null {
  const matches = view.container.queryAll(
    (node) =>
      typeof node.type === 'string' &&
      styleOf(node).width === demoSide &&
      styleOf(node).height === demoSide
  );
  return matches[0] ?? null;
}

// The content wrapper is the (only) host node carrying a scale entry in its
// transform — the stroke bars carry rotate-only transforms.
function findContentWrapper(view: RenderResult): TestInstance | null {
  const matches = view.container.queryAll(
    (node) => {
      if (typeof node.type !== 'string') {
        return false;
      }
      const transform = styleOf(node).transform;
      return (
        Array.isArray(transform) &&
        transform.some(
          (entry: Style) => entry && typeof entry === 'object' && 'scale' in entry
        )
      );
    }
  );
  return matches[0] ?? null;
}

function wrapperTranslateX(wrapper: TestInstance): number {
  const transform = styleOf(wrapper).transform;
  const entry = transform.find((item: Style) => 'translateX' in item);
  return entry.translateX;
}

function wrapperScale(wrapper: TestInstance): number {
  const transform = styleOf(wrapper).transform;
  const entry = transform.find((item: Style) => 'scale' in item);
  return entry.scale;
}

// Barn-centered framing: dx = −(BARN_CENTER.x − 0.5) · CONTENT_ZOOM · side
// (≈ −0.1035 · side; barn lands at box center on every screen size).
function expectedWrapperTranslateX(demoSide: number): number {
  return -(BARN_CENTER.x - 0.5) * CONTENT_ZOOM * demoSide;
}

type BBox = { minX: number; maxX: number; minY: number; maxY: number };

// Rotated-bar bounds: the bar rotates around its own center.
function barBox(style: Style): BBox {
  const { left, top, width, height } = style;
  const deg = parseFloat(style.transform?.[0]?.rotate ?? '0') || 0;
  const rad = (deg * Math.PI) / 180;
  const ex = Math.abs((width * Math.cos(rad)) / 2) + Math.abs((height * Math.sin(rad)) / 2);
  const ey = Math.abs((width * Math.sin(rad)) / 2) + Math.abs((height * Math.cos(rad)) / 2);
  const cx = left + width / 2;
  const cy = top + height / 2;
  return { minX: cx - ex, maxX: cx + ex, minY: cy - ey, maxY: cy + ey };
}

function unionBox(boxes: BBox[]): BBox {
  return {
    minX: Math.min(...boxes.map((b) => b.minX)),
    maxX: Math.max(...boxes.map((b) => b.maxX)),
    minY: Math.min(...boxes.map((b) => b.minY)),
    maxY: Math.max(...boxes.map((b) => b.maxY)),
  };
}

// === tests ====================================================================

describe('HideShapeDemo', () => {
  beforeEach(() => {
    useFakeAnimationTimers();
    // The jest env's Dimensions window has no fontScale, so getFontScale()
    // falls back to PixelRatio.get() = 2; pin the fs1 baseline to 1. The fs2
    // matrix row overrides this spy with 2.
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('renders a pointerEvents="none" root labelled via game.picture.hideCueLabel with the big-text title row before the demo box', async () => {
    const view = await renderDemo();

    const root = findRoot(view);
    expect(root).not.toBeNull();
    expect(root!.props.pointerEvents).toBe('none');

    const labeled = findLabeledNode(view);
    expect(labeled).not.toBeNull();
    expect(labeled).toBe(root);
    expect(labeled!.props.pointerEvents).toBe('none');

    const titles = findTitles(view);
    expect(titles).toHaveLength(1);
    expect(titles[0].props.pointerEvents).toBe('none');
    expect(titles[0].props.numberOfLines).toBe(2);
    expect(titles[0].props.adjustsFontSizeToFit).toBe(true);
    expect(titles[0].props.children).toBe(TITLE_HIDE);
    const titleStyle = styleOf(titles[0]);
    expect(titleStyle.fontSize).toBe(22);
    expect(titleStyle.fontWeight).toBe('bold');

    // Column order: the title is a root child rendered BEFORE the demo box.
    const demoBox = findDemoBox(view, 240);
    expect(demoBox).not.toBeNull();
    expect(demoBox!.props.pointerEvents).toBe('none');
    const hostChildren = root!.children.filter(
      (child: TestNode) => typeof child !== 'string' && typeof child.type === 'string'
    ) as unknown as TestInstance[];
    const titleIndex = hostChildren.indexOf(titles[0]);
    const boxIndex = hostChildren.indexOf(demoBox!);
    expect(titleIndex).toBeGreaterThanOrEqual(0);
    expect(boxIndex).toBeGreaterThan(titleIndex);
  });

  it('swaps the big-text content per beat: hide → too loose (through B4) → better → moral', async () => {
    const view = await renderDemo();

    // B1 (0–900): hide instruction, nothing drawn yet.
    await advance(100);
    expect(findTitles(view)[0].props.children).toBe(TITLE_HIDE);
    assertNoV2Nodes(view);

    // B2 tail (100 → 2306): the hide text holds while the loose circle traces.
    await advance(B2_END_MS - 100 - 100);
    expect(findTitles(view)[0].props.children).toBe(TITLE_HIDE);

    // B3 (→ 2906): the too-loose verdict replaces it.
    await advance(2906 - 2306);
    expect(findTitles(view)[0].props.children).toBe(TITLE_TOO_LOOSE);

    // B4 tail (→ 4900): the too-loose text holds while the tight contour traces.
    await advance(4900 - 2906);
    expect(findTitles(view)[0].props.children).toBe(TITLE_TOO_LOOSE);

    // B5 (→ 5300): praise.
    await advance(5300 - 4900);
    expect(findTitles(view)[0].props.children).toBe(TITLE_BETTER);

    // B6 (→ 6100): the moral.
    await advance(6100 - 5300);
    expect(findTitles(view)[0].props.children).toBe(TITLE_MORAL);
    assertNoV2Nodes(view);
  });

  it('pins the barn-centered content wrapper transform: translateX −24.84 and scale 1.25 at the default 240px fixture', async () => {
    const view = await renderDemo();
    const demoSide = 240;
    await advance(B4_END_MS - 300);

    const wrapper = findContentWrapper(view);
    expect(wrapper).not.toBeNull();
    expect(wrapper!.props.pointerEvents).toBe('none');
    expect(CONTENT_ZOOM).toBe(1.25);
    expect(wrapperScale(wrapper!)).toBe(1.25);
    expect(wrapperTranslateX(wrapper!)).toBeCloseTo(-24.84, 6);
    expect(wrapperTranslateX(wrapper!)).toBeCloseTo(expectedWrapperTranslateX(demoSide), 6);

    // Both drawings live INSIDE the wrapper so the translate+scale keep the
    // contours exactly on the painted barn. At the B4 tail the loose stroke
    // has faded, so every visible primaryColor bar is the tight contour.
    const primaryBars = findStrokeBars(view, GlobalStyle.color.primaryColor);
    for (const bar of primaryBars) {
      expect(isInsideNode(bar, wrapper!)).toBe(true);
    }
    expect(visibleCount(primaryBars)).toBe(TIGHT_BARS);
  });

  it.each([
    { name: 'portrait', dims: { width: 240, height: 320 }, screenHeight: 640, expectedSide: 240 },
    {
      name: 'landscape formula fallback (660 − 88 wins)',
      dims: { width: 915, height: 610 },
      screenHeight: 660,
      expectedSide: 572,
    },
    { name: 'square', dims: { width: 320, height: 320 }, screenHeight: 640, expectedSide: 320 },
    // Reserve-bound rows pin the literal: side = min(w, h, screenHeight − 88).
    { name: 'wide landscape clamped to screenHeight minus the overlay chrome reserve', dims: { width: 800, height: 450 }, screenHeight: 360, expectedSide: 272 },
    { name: 'large landscape clamped to screenHeight minus the overlay chrome reserve', dims: { width: 915, height: 610 }, screenHeight: 412, expectedSide: 324 },
    // fs2 row pins the literal: side = 360 − 88 × 2 = 184 (reserve scales with font scale).
    { name: 'wide landscape at font scale 2 clamped to screenHeight minus the scaled overlay chrome reserve', dims: { width: 800, height: 450 }, screenHeight: 360, expectedSide: 184, fontScale: 2 },
  ])(
    'draws the tight contour mapped box-local with the demo side clamped to screenHeight minus the overlay chrome reserve and the wrapper transform scaled per side ($name)',
    async ({
      dims,
      screenHeight,
      expectedSide,
      fontScale,
    }: {
      name: string;
      dims: { width: number; height: number };
      screenHeight: number;
      expectedSide: number;
      fontScale?: number;
    }) => {
      const fontScaleSpy = fontScale
        ? jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(fontScale)
        : null;
      // side = min(dims.width, dims.height, screenHeight − OVERLAY_CHROME_RESERVE_PX);
      // every row pins the literal instead of mirroring the formula.
      const demoSide = expectedSide;
      const view = await renderDemo(dims, screenHeight);
      await advance(B4_END_MS - 250);

      const demoBox = findDemoBox(view, demoSide);
      expect(demoBox).not.toBeNull();
      expect(demoBox!.props.pointerEvents).toBe('none');
      expect(demoSide).toBeLessThanOrEqual(screenHeight - OVERLAY_CHROME_RESERVE_PX);

      // Style-level (pre-transform, box-local) bar center pin: the contour
      // bars keep the norm·side mapping PLUS the device-tuned
      // TIGHT_CONTOUR_NUDGE (+0.012/+0.018 normalized). The bbox-vs-centroid
      // skew is (−0.0028, −0.0109) normalized and side-independent, so both
      // windows sit under the nudge magnitude — the pin fails if either the
      // nudge or the mapping drifts. Only the VISIBLE bars bound the contour
      // (the loose stroke is still in the tree at opacity 0 here).
      const primaryBars = findStrokeBars(view, GlobalStyle.color.primaryColor);
      const visibleBars = primaryBars.filter(
        (bar) => (styleOf(bar).opacity as number) > 0
      );
      expect(visibleCount(primaryBars)).toBe(TIGHT_BARS);
      expect(visibleBars).toHaveLength(TIGHT_BARS);
      const box = unionBox(visibleBars.map((bar) => barBox(styleOf(bar))));
      const extent = Math.max(box.maxX - box.minX, box.maxY - box.minY);
      // Traced barn max normalized dim is 0.301 of the demo side; floor pins
      // the outline near full size, ceiling guards a degenerate contour.
      expect(extent).toBeGreaterThanOrEqual(0.29 * demoSide);
      expect(extent).toBeLessThanOrEqual(0.35 * demoSide);
      const cx = (box.minX + box.maxX) / 2;
      const cy = (box.minY + box.maxY) / 2;
      expect(
        Math.abs(cx - (BARN_NORMALIZED_CENTER.x + TIGHT_CONTOUR_NUDGE.x) * demoSide)
      ).toBeLessThanOrEqual(0.006 * demoSide);
      expect(
        Math.abs(cy - (BARN_NORMALIZED_CENTER.y + TIGHT_CONTOUR_NUDGE.y) * demoSide)
      ).toBeLessThanOrEqual(0.015 * demoSide);

      // Wrapper transform pin: translateX scales with the demo side.
      const wrapper = findContentWrapper(view);
      expect(wrapper).not.toBeNull();
      expect(wrapperScale(wrapper!)).toBe(CONTENT_ZOOM);
      expect(wrapperTranslateX(wrapper!)).toBeCloseTo(expectedWrapperTranslateX(demoSide), 6);
      fontScaleSpy?.mockRestore();
    }
  );

  it('pops the red cross at the B3 start inside the content wrapper, fades it with the loose stroke, and drops it by the B4 start', async () => {
    const view = await renderDemo();

    // B1: no cross.
    await advance(100);
    expect(findMark(view, CROSS_TEST_ID)).toHaveLength(0);

    // 2306: still B2 — no cross.
    await advance(2306 - 100);
    expect(findMark(view, CROSS_TEST_ID)).toHaveLength(0);

    // 2454: 48ms into B3 — the pop (opacity 0→1 + scale 0.6→1, 200ms) is
    // under way, and the mark lives INSIDE the content wrapper so it lands
    // on the barn through the framing transform.
    await advance(2454 - 2306);
    const cross = findMark(view, CROSS_TEST_ID);
    expect(cross).toHaveLength(1);
    expect(cross[0].props.pointerEvents).toBe('none');
    const wrapper = findContentWrapper(view);
    expect(wrapper).not.toBeNull();
    expect(isInsideNode(cross[0], wrapper!)).toBe(true);
    const popStyle = styleOf(cross[0]);
    expect(popStyle.opacity).toBeGreaterThan(0);
    expect(markScale(popStyle)).toBeGreaterThan(0.6);

    // 2900: pop settled at full opacity and scale.
    await advance(2900 - 2454);
    const settledStyle = styleOf(findMark(view, CROSS_TEST_ID)[0]);
    expect(settledStyle.opacity).toBe(1);
    expect(markScale(settledStyle)).toBe(1);

    // 3300: mid-B3-end fade (last 250ms of the beat) — the cross fades
    // together with the loose stroke.
    await advance(3300 - 2900);
    expect(styleOf(findMark(view, CROSS_TEST_ID)[0]).opacity).toBeLessThan(0.95);

    // 3456: the cross is gone (B4 nominal start 3406 + frame-quantization
    // slack — boundaries land on the next 16ms frame tick).
    await advance(3456 - 3300);
    expect(findMark(view, CROSS_TEST_ID)).toHaveLength(0);
  });

  it('pops the green check at the B5 start (750ms hold + 250ms fade, B5 end unchanged) and drops it by the B6 start', async () => {
    const view = await renderDemo();

    // 4900: B4 tail — no check yet.
    await advance(4900);
    expect(findMark(view, CHECK_TEST_ID)).toHaveLength(0);

    // 5060: 48ms into B5 — the pop is under way, inside the content wrapper.
    await advance(5060 - 4900);
    const check = findMark(view, CHECK_TEST_ID);
    expect(check).toHaveLength(1);
    expect(check[0].props.pointerEvents).toBe('none');
    const wrapper = findContentWrapper(view);
    expect(wrapper).not.toBeNull();
    expect(isInsideNode(check[0], wrapper!)).toBe(true);
    const popStyle = styleOf(check[0]);
    expect(popStyle.opacity).toBeGreaterThan(0);
    expect(markScale(popStyle)).toBeGreaterThan(0.6);

    // 5700: pop settled; the 750ms hold ends at 5762 before the 250ms fade.
    await advance(5700 - 5060);
    const settledStyle = styleOf(findMark(view, CHECK_TEST_ID)[0]);
    expect(settledStyle.opacity).toBe(1);
    expect(markScale(settledStyle)).toBe(1);

    // 5900: mid-fade (5762–6012).
    await advance(5900 - 5700);
    expect(styleOf(findMark(view, CHECK_TEST_ID)[0]).opacity).toBeLessThan(0.95);

    // 6080: the check is gone (B6 nominal start 6012 + frame-quantization
    // slack) — B5 end stays at 6012 within one frame tick.
    await advance(6080 - 5900);
    expect(findMark(view, CHECK_TEST_ID)).toHaveLength(0);
  });

  it('draws the verdict marks in theme colors with pinned barn-basis geometry inside the content wrapper', async () => {
    const demoSide = 240;
    const view = await renderDemo();

    // 2900: the cross is fully popped.
    await advance(2900);
    const cross = findMark(view, CROSS_TEST_ID);
    expect(cross).toHaveLength(1);
    const crossBars = findBarsInside(view, cross[0], GlobalStyle.color.danger);
    expect(crossBars).toHaveLength(2);
    for (const bar of crossBars) {
      const style = styleOf(bar);
      expect(style.position).toBe('absolute');
      expect(style.width).toBeCloseTo((0.26 / CONTENT_ZOOM) * demoSide, 6);
      expect(style.height).toBeCloseTo((0.025 / CONTENT_ZOOM) * demoSide, 6);
      expect(style.left + style.width / 2).toBeCloseTo(BARN_CENTER.x * demoSide, 6);
      expect(style.top + style.height / 2).toBeCloseTo(BARN_CENTER.y * demoSide, 6);
    }
    const rotations = crossBars
      .map((bar) => styleOf(bar).transform[0].rotate)
      .sort();
    expect(rotations).toEqual(['-45deg', '45deg']);

    // 5700: the check is fully popped (fade starts at 5762).
    await advance(5700 - 2900);
    const check = findMark(view, CHECK_TEST_ID);
    expect(check).toHaveLength(1);
    expect(isInsideNode(check[0], findContentWrapper(view)!)).toBe(true);
    const checkBars = findBarsInside(view, check[0], GlobalStyle.color.success);
    expect(checkBars).toHaveLength(2);
    const shortArm = checkBars.find((bar) => styleOf(bar).width < (0.14 / CONTENT_ZOOM) * demoSide);
    const longArm = checkBars.find((bar) => styleOf(bar).width >= (0.14 / CONTENT_ZOOM) * demoSide);
    expect(shortArm).toBeDefined();
    expect(longArm).toBeDefined();
    // Wrapper-local pins are barn-basis by design: the wrapper transform
    // (translate + CONTENT_ZOOM scale) maps BARN_CENTER to the VISIBLE barn
    // center (0.5·side, ≈0.693·side) — at the 240px fixture the cross center
    // lands at (120.0, 166.3) — so these pre-transform pins hold
    // post-transform and the marks sit on the painted barn.
    //
    // Tick vertex = BARN_CENTER + vertexOffset (barn basis, the same −0.03 /
    // +0.12 delta the old box-center geometry had from the box center).
    expect(BARN_CENTER.x + MARK_CHECK.vertexOffset.x).toBeCloseTo(0.5528, 6);
    expect(BARN_CENTER.y + MARK_CHECK.vertexOffset.y).toBeCloseTo(0.7743, 6);
    // Arm centers = vertex + half arm along the arm direction (both scaled
    // ÷CONTENT_ZOOM in the factory, so the deltas below are the visible
    // half-lengths/1.25 relative to BARN_CENTER): short −0.06088/+0.0832,
    // long +0.014/+0.04376.
    const shortStyle = styleOf(shortArm!);
    expect(shortStyle.width).toBeCloseTo((0.12 / CONTENT_ZOOM) * demoSide, 6);
    expect(shortStyle.height).toBeCloseTo((0.03 / CONTENT_ZOOM) * demoSide, 6);
    expect(shortStyle.transform[0].rotate).toBe('50deg');
    expect(shortStyle.left + shortStyle.width / 2).toBeCloseTo((BARN_CENTER.x - 0.06088) * demoSide, 6);
    expect(shortStyle.top + shortStyle.height / 2).toBeCloseTo((BARN_CENTER.y + 0.0832) * demoSide, 6);
    const longStyle = styleOf(longArm!);
    expect(longStyle.width).toBeCloseTo((0.22 / CONTENT_ZOOM) * demoSide, 6);
    expect(longStyle.height).toBeCloseTo((0.03 / CONTENT_ZOOM) * demoSide, 6);
    expect(longStyle.transform[0].rotate).toBe('-60deg');
    expect(longStyle.left + longStyle.width / 2).toBeCloseTo((BARN_CENTER.x + 0.014) * demoSide, 6);
    expect(longStyle.top + longStyle.height / 2).toBeCloseTo((BARN_CENTER.y + 0.04376) * demoSide, 6);
  });

  it('draws the loose circle FIRST, self-tracing during B2 only: staggered ~70ms reveal in primaryColor', async () => {
    const view = await renderDemo();

    // B1 is text-only: nothing drawn yet.
    await advance(100);
    expect(findTitles(view)[0].props.children).toBe(TITLE_HIDE);
    expect(visibleStrokeCount(view, GlobalStyle.color.primaryColor)).toBe(0);

    // 100ms into B2: the staggered trace is under way.
    await advance(B1_END_MS + 100 - 100);
    const early = visibleStrokeCount(view, GlobalStyle.color.primaryColor);
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(LOOSE_BARS);

    await advance(B2_TRACE_END_MS - (B1_END_MS + 100));
    expect(visibleStrokeCount(view, GlobalStyle.color.primaryColor)).toBe(LOOSE_BARS);
  });

  it('fades the loose stroke out at the end of B3, then self-traces the tight contour during B4 (also primaryColor)', async () => {
    const view = await renderDemo();

    // 2206: the loose trace completed, the B2 hold is still running.
    await advance(B2_TRACE_END_MS + 100);
    expect(visibleStrokeCount(view, GlobalStyle.color.primaryColor)).toBe(LOOSE_BARS);

    // 3306: mid-B3 fade (last 250ms of the beat) — every loose bar is fading.
    await advance(3306 - (B2_TRACE_END_MS + 100));
    const fadingBars = findStrokeBars(view, GlobalStyle.color.primaryColor);
    expect(visibleCount(fadingBars)).toBe(LOOSE_BARS);
    for (const bar of fadingBars) {
      expect(styleOf(bar).opacity).toBeLessThan(0.95);
    }

    // 3426: B4 start — the loose stroke is gone, the tight contour traces.
    await advance(3426 - 3306);
    expect(visibleStrokeCount(view, GlobalStyle.color.primaryColor)).toBeLessThan(LOOSE_BARS);

    // 4812: the tight trace completed within the B4 hold window.
    await advance(4812 - 3426);
    const tightBars = visibleStrokeCount(view, GlobalStyle.color.primaryColor);
    expect(tightBars).toBe(TIGHT_BARS);
  });

  it('never renders v2 nodes: no verdict pill, no caption, no corridor band, no guess strokes', async () => {
    const view = await renderDemo();

    await advance(100);
    assertNoV2Nodes(view);

    await advance(B2_END_MS - 100);
    assertNoV2Nodes(view);

    await advance(B3_END_MS + 300 - (B2_END_MS - 100));
    assertNoV2Nodes(view);

    await advance(B4_END_MS - (B3_END_MS + 300));
    assertNoV2Nodes(view);

    await advance(B5_END_MS + 500 - B4_END_MS);
    assertNoV2Nodes(view);

    // 7312: just before the fade-out window.
    await advance(B6_END_MS - 100 - (B5_END_MS + 500));
    expect(view.toJSON()).not.toBeNull();
    assertNoV2Nodes(view);

    await advance(DEMO_END_MS - (B6_END_MS - 100));
    expect(view.toJSON()).toBeNull();
  });

  it('renders null after ≈7.6s (full playback: beats 7412ms + 200ms fade-out, null window 7.2–7.8s)', async () => {
    const view = await renderDemo();

    await advance(7200);
    expect(view.toJSON()).not.toBeNull();
    expect(findTitles(view)[0].props.children).toBe(TITLE_MORAL);
    assertNoV2Nodes(view);

    await advance(7800 - 7200);
    expect(view.toJSON()).toBeNull();
    expect(findTitles(view)).toHaveLength(0);
  });

  it('does not restart playback when the parent re-renders mid-play with a new prop object identity', async () => {
    const view = await renderDemo();
    await advance(1200);
    const before = visibleStrokeCount(view, GlobalStyle.color.primaryColor);
    expect(before).toBeGreaterThanOrEqual(2);

    await view.rerender(
      <HideShapeDemo imageDimensionStyle={{ width: 320, height: 240 }} screenHeight={640} />
    );
    await advance(300);

    const after = visibleStrokeCount(view, GlobalStyle.color.primaryColor);
    expect(after).toBeGreaterThan(before);
    expect(findRoot(view)).not.toBeNull();
  });

  it('stops cleanly when unmounted mid-play: no errors or warnings afterwards', async () => {
    const errorSpy = jest.spyOn(console, 'error');
    const view = await renderDemo();
    const { unmount } = view;
    expect(findRoot(view)).not.toBeNull();

    await advance(2500);
    await unmount();
    await advance(600);

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('drives every animation on the JS driver (useNativeDriver: false)', async () => {
    const timingSpy = jest.spyOn(Animated, 'timing');
    await renderDemo();

    await advance(8000);

    expect(timingSpy.mock.calls.length).toBeGreaterThanOrEqual(TIGHT_BARS);
    for (const [, config] of timingSpy.mock.calls) {
      expect((config as Style).useNativeDriver).toBe(false);
    }
  });
});

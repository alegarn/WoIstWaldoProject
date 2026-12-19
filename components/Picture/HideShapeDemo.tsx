import { useEffect, useMemo, useRef, useState } from 'react';
import type { FC } from 'react';
import {
  Animated,
  ImageBackground,
  PixelRatio,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlobalStyle } from '../../constants/theme';
import type { Point } from '../../utils/shapeGeometry';
import type { ViewStyle } from 'react-native';
import {
  BARN_CENTER,
  resamplePolyline,
  TIGHT_CONTOUR_POINTS,
  LOOSE_CIRCLE_POINTS,
} from '../../utils/shapeDemoData';
import { traceSegmentStyle } from './TraceInk';
import type { TraceSegmentStyle } from './TraceInk';

const CONTOUR_SEGMENT_COUNT = 18;
const CIRCLE_SEGMENT_COUNT = 18;
const SEGMENT_STAGGER_MS = 70;
const SEGMENT_DURATION_MS = 16;
const SEGMENT_STEP_MS = SEGMENT_STAGGER_MS - SEGMENT_DURATION_MS;
const DEMO_STROKE_WIDTH = 4;
const LOOSE_FADE_MS = 250;
const OVERLAY_FADE_MS = 200;
const BEAT_1_TEXT_MS = 900;
const BEAT_2_HOLD_MS = 300;
const BEAT_3_TEXT_MS = 750;
const BEAT_4_HOLD_MS = 400;
// B5 = 750ms praise hold + 250ms check fade-out (total unchanged: the B6
// boundary stays at 6012ms and the full playback at 7612ms).
const BEAT_5_TEXT_MS = 750;
const BEAT_6_TEXT_MS = 1400;
const MARK_POP_MS = 200;
const MARK_FADE_MS = 250;
const MARK_SCALE_FROM = 0.6;

// Device-tuned per user report: the precise contour sits left/up of the barn
// on-device, so the tight polyline mapping shifts it right/down. Normalized
// (fraction of the demo side) → identical on every screen size and
// orientation. Applied to the TIGHT mapping only; the loose circle and the
// BARN_CENTER framing math stay untouched.
export const TIGHT_CONTOUR_NUDGE = { x: 0.012, y: 0.018 };

// Verdict marks (red ✗ with the "too loose" verdict, green ✓ with the "that's
// better" verdict), geometry normalized to the demo side so the marks stay on
// the barn on every screen. Both marks are placed in the barn wrapper-local
// basis: the wrapper transform p' = c + CONTENT_ZOOM·(p − c) + (tx, 0) maps
// BARN_CENTER to the visible barn center (0.5·side, ≈0.693·side), so anchors
// relative to BARN_CENTER land on the painted barn (a box-center anchor lands
// up-left of it after the framing transform). Sizes are the VISIBLE spec; the
// style factories divide by CONTENT_ZOOM because the wrapper zoom magnifies
// wrapper-local px 1.25×.
const MARK_CROSS = {
  armLength: 0.26,
  thickness: 0.025,
  center: BARN_CENTER,
  rotations: ['45deg', '-45deg'],
};
// Tick arms radiate from the vertex (BARN_CENTER + vertexOffset, hanging
// slightly below the barn center for visual balance) — short arm up-left,
// long arm up-right, forming a ✓. Arm centers are vertex + half arm along
// the arm direction, expressed as offsets from the vertex (no second-hand
// arm-center literals). Offsets are the VISIBLE spec (half of the visible
// arm length) like the sizes; the factory divides them by CONTENT_ZOOM too,
// so the wrapper-local centers land at vertex + wrapper-local half-length
// and both arms meet at the vertex. Rotations use the RN screen convention
// (clockwise-positive, y-down): +50°/−60° here == the math-convention
// −50°/+60° ✓ arms.
export const MARK_CHECK = {
  vertexOffset: { x: -0.03, y: 0.12 },
  shortArm: { length: 0.12, thickness: 0.03, rotation: '50deg', offset: { x: -0.0386, y: -0.046 } },
  longArm: { length: 0.22, thickness: 0.03, rotation: '-60deg', offset: { x: 0.055, y: -0.0953 } },
};

// Barn-centered framing zoom: the wrapper (background + strokes) scales by
// CONTENT_ZOOM around the demo box, so the shifted background still covers
// the box after the barn moves to its center (right-edge coverage margin
// ≈ 0.021·side, left ≈ 0.229·side at 1.25 — relative, every screen).
export const CONTENT_ZOOM = 1.25;

// Vertical space kept free below the demo box so the overlay chrome (big-text
// title row, up to 2 lines) stays fully on-screen when the height clamp binds
// (landscape / short screens), with slack for the edge-to-edge gesture zone.
// 88px base × fontScale (floor 1): the title scales with the font, so the
// reserve scales with it.
export const OVERLAY_CHROME_RESERVE_PX = 88;

const FARM_BACKGROUND = require('../../assets/tutorial/farm_pict_hide_320.jpg');

const CIRCLE_POINTS = resamplePolyline(LOOSE_CIRCLE_POINTS, CIRCLE_SEGMENT_COUNT);
const CONTOUR_POINTS = resamplePolyline(TIGHT_CONTOUR_POINTS, CONTOUR_SEGMENT_COUNT);

// One big text per beat: B1+B2 share the "hide" instruction, B3+B4 share the
// "too loose" verdict, B5 praises the tight contour, B6 delivers the moral.
const TITLE_KEY_BY_BEAT: Record<number, string> = {
  1: 'game.picture.hideCueTitleHide',
  2: 'game.picture.hideCueTitleHide',
  3: 'game.picture.hideCueTitleTooLoose',
  4: 'game.picture.hideCueTitleTooLoose',
  5: 'game.picture.hideCueTitleBetter',
  6: 'game.picture.hideCueTitleMoral',
};

type AnimatedPolylineProps = {
  points: Point[];
  segmentValues: Animated.Value[];
  fadeValue: Animated.AnimatedNode;
  strokeWidth: number;
  color: string;
};

// Starts independent timings back-to-back on one beat entry: the entry ends
// when the LAST child ends, and any interrupted child fails the whole entry.
// Animated.parallel is avoided on purpose (see the beat-runner comment); this
// bare delegator keeps stop/reset working for the cleanup-from-beats loop
// without wrapping child start callbacks.
function startedTogether(
  animations: Animated.CompositeAnimation[]
): Animated.CompositeAnimation {
  return {
    start: (endCallback?: (result: { finished: boolean }) => void) => {
      // Empty input: nothing to wait for — settle immediately (every beat
      // entry must end or the runner would stall).
      if (animations.length === 0) {
        endCallback?.({ finished: true });
        return;
      }
      let pending = animations.length;
      let settled = false;
      const onChildEnd = (result: { finished: boolean }) => {
        if (settled) {
          return;
        }
        if (!result.finished) {
          settled = true;
          endCallback?.({ finished: false });
          return;
        }
        pending -= 1;
        if (pending === 0) {
          settled = true;
          endCallback?.({ finished: true });
        }
      };
      for (const animation of animations) {
        animation.start(onChildEnd);
      }
    },
    stop: () => {
      for (const animation of animations) {
        animation.stop();
      }
    },
    reset: () => {
      for (const animation of animations) {
        animation.reset();
      }
    },
  };
}

// Cross bar: one arm of the ✗, centered on the barn (barn-basis placement:
// BARN_CENTER maps through the wrapper transform to the visible barn
// center). Lengths divide by CONTENT_ZOOM — the wrapper zoom magnifies
// wrapper-local px 1.25×, so dividing keeps the VISIBLE bar at plan spec
// (≈0.26·side long, ≈0.025·side thick), pill-rounded.
function crossBarStyle(side: number, rotation: string): ViewStyle {
  const armLength = (MARK_CROSS.armLength / CONTENT_ZOOM) * side;
  const thickness = (MARK_CROSS.thickness / CONTENT_ZOOM) * side;
  return {
    position: 'absolute',
    left: MARK_CROSS.center.x * side - armLength / 2,
    top: MARK_CROSS.center.y * side - thickness / 2,
    width: armLength,
    height: thickness,
    borderRadius: thickness / 2,
    backgroundColor: GlobalStyle.color.danger,
    transform: [{ rotate: rotation }],
  };
}

type TickArm = {
  length: number;
  thickness: number;
  rotation: string;
  offset: { x: number; y: number };
};

// One arm of the ✓. Center = BARN_CENTER + vertexOffset + arm offset (all
// wrapper-local barn-basis, see the mark constants); sizes and offsets
// divide by CONTENT_ZOOM so the VISIBLE arms stay at spec and the offsets
// (half of the visible arm length) stay half-lengths in wrapper-local
// basis — arm centers = vertex + wrapper-local half-length, arms meet at
// the vertex. A fixed small radius keeps the tick tips crisp (a
// half-thickness pill would blur the vertex junction).
function tickArmStyle(side: number, arm: TickArm): ViewStyle {
  const length = (arm.length / CONTENT_ZOOM) * side;
  const thickness = (arm.thickness / CONTENT_ZOOM) * side;
  const centerX =
    (BARN_CENTER.x +
      MARK_CHECK.vertexOffset.x +
      arm.offset.x / CONTENT_ZOOM) *
    side;
  const centerY =
    (BARN_CENTER.y +
      MARK_CHECK.vertexOffset.y +
      arm.offset.y / CONTENT_ZOOM) *
    side;
  return {
    position: 'absolute',
    left: centerX - length / 2,
    top: centerY - thickness / 2,
    width: length,
    height: thickness,
    borderRadius: 2,
    backgroundColor: GlobalStyle.color.success,
    transform: [{ rotate: arm.rotation }],
  };
}

const AnimatedPolyline: FC<AnimatedPolylineProps> = ({
  points,
  segmentValues,
  fadeValue,
  strokeWidth,
  color,
}) => {
  const segmentStyles = useMemo(() => {
    const pairs: { style: TraceSegmentStyle; value: Animated.Value }[] = [];
    for (let i = 0; i < points.length; i++) {
      const style = traceSegmentStyle(
        points[i],
        points[(i + 1) % points.length],
        strokeWidth,
        color
      );
      if (style) {
        pairs.push({ style, value: segmentValues[i] });
      }
    }
    return pairs;
  }, [points, segmentValues, strokeWidth, color]);

  return (
    <>
      {segmentStyles.map((pair, index) => (
        <Animated.View
          key={`demo-segment-${index}`}
          pointerEvents="none"
          style={[
            pair.style,
            { opacity: Animated.multiply(pair.value, fadeValue) },
          ]}
        />
      ))}
    </>
  );
};

type HideShapeDemoProps = {
  imageDimensionStyle: { width: number; height: number };
  screenHeight: number;
};

const HideShapeDemo: FC<HideShapeDemoProps> = ({
  imageDimensionStyle,
  screenHeight,
}) => {
  const { t } = useTranslation();
  const [beat, setBeat] = useState(1);
  const [completed, setCompleted] = useState(false);

  const circleValues = useRef<Animated.Value[]>(
    CIRCLE_POINTS.map(() => new Animated.Value(0))
  ).current;
  const contourValues = useRef<Animated.Value[]>(
    CONTOUR_POINTS.map(() => new Animated.Value(0))
  ).current;
  const looseFade = useRef(new Animated.Value(1)).current;
  const overlayFade = useRef(new Animated.Value(1)).current;
  const crossOpacity = useRef(new Animated.Value(0)).current;
  const crossScale = useRef(new Animated.Value(MARK_SCALE_FROM)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(MARK_SCALE_FROM)).current;
  const isMountedRef = useRef(true);

  const fontScale = PixelRatio.getFontScale();
  const demoSide = Math.min(
    imageDimensionStyle.width,
    imageDimensionStyle.height,
    screenHeight - OVERLAY_CHROME_RESERVE_PX * Math.max(1, fontScale)
  );

  // Box-local px mapping: normalized point · demoSide. The tight contour
  // alone carries TIGHT_CONTOUR_NUDGE (device-tuned, right/down shift onto
  // the painted barn); the loose circle stays at its raw normalized mapping.
  const pointsPx = useMemo<Point[][]>(
    () =>
      [
        { points: CIRCLE_POINTS, nudge: { x: 0, y: 0 } },
        { points: CONTOUR_POINTS, nudge: TIGHT_CONTOUR_NUDGE },
      ].map(({ points, nudge }) =>
        points.map((point) => ({
          x: (point.x + nudge.x) * demoSide,
          y: (point.y + nudge.y) * demoSide,
        }))
      ),
    [demoSide]
  );
  const [circlePointsPx, contourPointsPx] = pointsPx;

  // Barn-centered framing: the barn's normalized centroid sits right of the
  // box center (BARN_CENTER.x ≈ 0.583), so the composition reads off-center
  // on every screen. Shifting the whole content left by
  // −(BARN_CENTER.x − 0.5) · CONTENT_ZOOM · demoSide moves the barn onto the
  // box center, and scaling by CONTENT_ZOOM keeps the shifted background
  // covering the box (coverage margins stay positive on every side). Both
  // transforms live on ONE wrapper holding background + strokes, so the
  // contours keep their box-local norm·side mapping EXACTLY on the painted
  // barn — relative math, resolution- and orientation-independent.
  const contentTranslateX = -(BARN_CENTER.x - 0.5) * CONTENT_ZOOM * demoSide;

  useEffect(() => {
    isMountedRef.current = true;
    const revealSegment = (value: Animated.Value, index: number) =>
      Animated.timing(value, {
        toValue: 1,
        duration: SEGMENT_DURATION_MS,
        delay: index === 0 ? 0 : SEGMENT_STEP_MS,
        useNativeDriver: false,
      });
    // Animated.stagger/parallel are avoided on purpose: they are real
    // composite animations that wrap child start callbacks expecting an
    // EndResult, which breaks under suites that mock Animated.timing. A flat
    // sequence with a per-timing delay reproduces the exact stagger schedule
    // (segment i eases at i × SEGMENT_STAGGER_MS), and beats advance through
    // plain delays between the two trace chains.
    const whenFinished = (next: () => void) => (result?: { finished: boolean }) => {
      if (result?.finished && isMountedRef.current) {
        next();
      }
    };
    const beat1Delay = Animated.delay(BEAT_1_TEXT_MS);
    const looseChain = Animated.sequence([
      ...circleValues.map(revealSegment),
      Animated.delay(BEAT_2_HOLD_MS),
    ]);
    const beat3TextDelay = Animated.delay(BEAT_3_TEXT_MS);
    const looseFadeOut = Animated.timing(looseFade, {
      toValue: 0,
      duration: LOOSE_FADE_MS,
      useNativeDriver: false,
    });
    const crossPopIn = startedTogether([
      Animated.timing(crossOpacity, {
        toValue: 1,
        duration: MARK_POP_MS,
        useNativeDriver: false,
      }),
      Animated.timing(crossScale, {
        toValue: 1,
        duration: MARK_POP_MS,
        useNativeDriver: false,
      }),
    ]);
    const crossFadeOut = Animated.timing(crossOpacity, {
      toValue: 0,
      duration: MARK_FADE_MS,
      useNativeDriver: false,
    });
    const tightChain = Animated.sequence([
      ...contourValues.map(revealSegment),
      Animated.delay(BEAT_4_HOLD_MS),
    ]);
    const beat5Delay = Animated.delay(BEAT_5_TEXT_MS);
    const checkPopIn = startedTogether([
      Animated.timing(checkOpacity, {
        toValue: 1,
        duration: MARK_POP_MS,
        useNativeDriver: false,
      }),
      Animated.timing(checkScale, {
        toValue: 1,
        duration: MARK_POP_MS,
        useNativeDriver: false,
      }),
    ]);
    const checkFadeOut = Animated.timing(checkOpacity, {
      toValue: 0,
      duration: MARK_FADE_MS,
      useNativeDriver: false,
    });
    const beat6Delay = Animated.delay(BEAT_6_TEXT_MS);
    const overlayFadeOut = Animated.timing(overlayFade, {
      toValue: 0,
      duration: OVERLAY_FADE_MS,
      useNativeDriver: false,
    });
    const beats: { animation: Animated.CompositeAnimation; after?: () => void }[] = [
      { animation: beat1Delay, after: () => setBeat(2) },
      { animation: looseChain, after: () => setBeat(3) },
      // B3: the too-loose verdict shows while the cross pops in; at the beat
      // end the loose stroke and the cross fade out together.
      { animation: startedTogether([beat3TextDelay, crossPopIn]) },
      { animation: startedTogether([looseFadeOut, crossFadeOut]), after: () => setBeat(4) },
      { animation: tightChain, after: () => setBeat(5) },
      // B5: the praise holds while the check pops in; the last 250ms fade it.
      { animation: startedTogether([beat5Delay, checkPopIn]) },
      { animation: checkFadeOut, after: () => setBeat(6) },
      { animation: beat6Delay },
      { animation: overlayFadeOut, after: () => setCompleted(true) },
    ];
    const startBeat = (index: number) => {
      const current = beats[index];
      const next = beats[index + 1];
      current.animation.start(
        whenFinished(() => {
          current.after?.();
          if (next) {
            startBeat(index + 1);
          }
        })
      );
    };
    startBeat(0);
    return () => {
      isMountedRef.current = false;
      for (const { animation } of beats) {
        animation.stop();
        animation.reset();
      }
    };
  }, [
    circleValues,
    contourValues,
    looseFade,
    overlayFade,
    crossOpacity,
    crossScale,
    checkOpacity,
    checkScale,
  ]);

  if (completed) {
    return null;
  }

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.overlay]}
      testID="game.picture.hide-cue"
      accessibilityLabel={t('game.picture.hideCueLabel')}
      pointerEvents="none"
    >
      <Text
        testID="game.picture.hide-cue-title"
        pointerEvents="none"
        numberOfLines={2}
        adjustsFontSizeToFit
        style={styles.title}
      >
        {t(TITLE_KEY_BY_BEAT[beat])}
      </Text>
      <View
        style={[styles.demoBox, { width: demoSide, height: demoSide }]}
        pointerEvents="none"
      >
        <View
          style={[
            styles.content,
            {
              transform: [
                { translateX: contentTranslateX },
                { scale: CONTENT_ZOOM },
              ],
            },
          ]}
          pointerEvents="none"
        >
          <Animated.View
            pointerEvents="none"
            style={[styles.layer, { opacity: overlayFade }]}
          >
            <ImageBackground
              source={FARM_BACKGROUND}
              style={styles.demoImage}
              imageStyle={styles.demoImage}
              pointerEvents="none"
            />
          </Animated.View>
          <AnimatedPolyline
            points={circlePointsPx}
            segmentValues={circleValues}
            fadeValue={looseFade}
            strokeWidth={DEMO_STROKE_WIDTH}
            color={GlobalStyle.color.primaryColor}
          />
          <AnimatedPolyline
            points={contourPointsPx}
            segmentValues={contourValues}
            fadeValue={overlayFade}
            strokeWidth={DEMO_STROKE_WIDTH}
            color={GlobalStyle.color.primaryColor}
          />
          {beat === 3 && (
            <Animated.View
              testID="game.picture.hide-cue-cross"
              pointerEvents="none"
              style={[
                styles.layer,
                { opacity: crossOpacity, transform: [{ scale: crossScale }] },
              ]}
            >
              {MARK_CROSS.rotations.map((rotation) => (
                <View
                  key={`cross-bar-${rotation}`}
                  pointerEvents="none"
                  style={crossBarStyle(demoSide, rotation)}
                />
              ))}
            </Animated.View>
          )}
          {beat === 5 && (
            <Animated.View
              testID="game.picture.hide-cue-check"
              pointerEvents="none"
              style={[
                styles.layer,
                { opacity: checkOpacity, transform: [{ scale: checkScale }] },
              ]}
            >
              <View
                pointerEvents="none"
                style={tickArmStyle(demoSide, MARK_CHECK.shortArm)}
              />
              <View
                pointerEvents="none"
                style={tickArmStyle(demoSide, MARK_CHECK.longArm)}
              />
            </Animated.View>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  demoBox: {
    pointerEvents: 'none',
    overflow: 'hidden',
  },
  content: {
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  },
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
  demoImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    marginBottom: 8,
    paddingHorizontal: 10,
    color: GlobalStyle.color.onSurface,
    textShadowColor: GlobalStyle.color.scrim,
    textShadowRadius: 4,
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
    maxWidth: '90%',
  },
});

export default HideShapeDemo;

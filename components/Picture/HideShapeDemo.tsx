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
const BEAT_5_TEXT_MS = 1000;
const BEAT_6_TEXT_MS = 1400;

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
  const isMountedRef = useRef(true);

  const fontScale = PixelRatio.getFontScale();
  const demoSide = Math.min(
    imageDimensionStyle.width,
    imageDimensionStyle.height,
    screenHeight - OVERLAY_CHROME_RESERVE_PX * Math.max(1, fontScale)
  );

  const pointsPx = useMemo<Point[][]>(
    () =>
      [CIRCLE_POINTS, CONTOUR_POINTS].map((points) =>
        points.map((point) => ({
          x: point.x * demoSide,
          y: point.y * demoSide,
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
    const tightChain = Animated.sequence([
      ...contourValues.map(revealSegment),
      Animated.delay(BEAT_4_HOLD_MS),
    ]);
    const beat5Delay = Animated.delay(BEAT_5_TEXT_MS);
    const beat6Delay = Animated.delay(BEAT_6_TEXT_MS);
    const overlayFadeOut = Animated.timing(overlayFade, {
      toValue: 0,
      duration: OVERLAY_FADE_MS,
      useNativeDriver: false,
    });
    const beats: { animation: Animated.CompositeAnimation; after?: () => void }[] = [
      { animation: beat1Delay, after: () => setBeat(2) },
      { animation: looseChain, after: () => setBeat(3) },
      { animation: beat3TextDelay },
      { animation: looseFadeOut, after: () => setBeat(4) },
      { animation: tightChain, after: () => setBeat(5) },
      { animation: beat5Delay, after: () => setBeat(6) },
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
  }, [circleValues, contourValues, looseFade, overlayFade]);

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

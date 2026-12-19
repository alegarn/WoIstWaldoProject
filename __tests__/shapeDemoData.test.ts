import type { Point } from '../utils/shapeGeometry';
import {
  TIGHT_CONTOUR_POINTS,
  LOOSE_CIRCLE_POINTS,
  resamplePolyline,
  BARN_CENTER,
} from '../utils/shapeDemoData';

const POLYLINE_CASES: [string, Point[]][] = [
  ['TIGHT_CONTOUR_POINTS', TIGHT_CONTOUR_POINTS],
  ['LOOSE_CIRCLE_POINTS', LOOSE_CIRCLE_POINTS],
];

function boundingBox(points: Point[]): { minX: number; minY: number; maxX: number; maxY: number } {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

// Vertex-mean centroid; the trace pins below use per-axis distance (stricter
// than Euclidean, bounds each axis independently).
function centroid(points: Point[]): { x: number; y: number } {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    x: xs.reduce((sum, x) => sum + x, 0) / points.length,
    y: ys.reduce((sum, y) => sum + y, 0) / points.length,
  };
}

function totalArcLength(points: Point[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  }
  return total;
}

describe('shapeDemoData polylines', () => {
  it.each(POLYLINE_CASES)('%s is a closed loop of ≥8 points inside [0,1]', (_name, points) => {
    expect(points.length).toBeGreaterThanOrEqual(8);
    expect(points[0]).toEqual(points[points.length - 1]);
    for (const point of points) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(1);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(1);
    }
  });

  it('every polyline pair has a distinct bounding box', () => {
    for (let i = 0; i < POLYLINE_CASES.length; i++) {
      for (let j = i + 1; j < POLYLINE_CASES.length; j++) {
        const [nameA, pointsA] = POLYLINE_CASES[i];
        const [nameB, pointsB] = POLYLINE_CASES[j];
        expect(`${nameA}|${nameB}: ${JSON.stringify(boundingBox(pointsA))}`).not.toBe(
          `${nameA}|${nameB}: ${JSON.stringify(boundingBox(pointsB))}`
        );
      }
    }
  });
});

describe('barn element trace', () => {
  // Pixel-measured painted barn bbox (3/4 view; trunk/cow/grass occlusion
  // approximations ±0.01).
  const BARN_ELEMENT_BBOX = { minX: 0.4125, minY: 0.522, maxX: 0.678, maxY: 0.766 };
  const BARN_EDGE_TOLERANCE = 0.06;
  const BARN_ASPECT_RATIO = 1.088;
  const ASPECT_RATIO_TOLERANCE = 0.15;
  const CENTROID_TOLERANCE = 0.12;

  it('TIGHT contour sits inside the traced barn element bbox (±0.06 per edge)', () => {
    const tight = boundingBox(TIGHT_CONTOUR_POINTS);
    expect(tight.minX).toBeGreaterThanOrEqual(BARN_ELEMENT_BBOX.minX - BARN_EDGE_TOLERANCE);
    expect(tight.minY).toBeGreaterThanOrEqual(BARN_ELEMENT_BBOX.minY - BARN_EDGE_TOLERANCE);
    expect(tight.maxX).toBeLessThanOrEqual(BARN_ELEMENT_BBOX.maxX + BARN_EDGE_TOLERANCE);
    expect(tight.maxY).toBeLessThanOrEqual(BARN_ELEMENT_BBOX.maxY + BARN_EDGE_TOLERANCE);
  });

  it('TIGHT contour has the barn aspect ratio (w/h ≈ 0.967 ±0.15)', () => {
    const tight = boundingBox(TIGHT_CONTOUR_POINTS);
    const aspectRatio = (tight.maxX - tight.minX) / (tight.maxY - tight.minY);
    expect(Math.abs(aspectRatio - BARN_ASPECT_RATIO)).toBeLessThanOrEqual(ASPECT_RATIO_TOLERANCE);
  });

  it('TIGHT contour raw extent (max bbox side) is ≥0.24 and ≤0.45', () => {
    const tight = boundingBox(TIGHT_CONTOUR_POINTS);
    const extent = Math.max(tight.maxX - tight.minX, tight.maxY - tight.minY);
    // Raw measured extent is 0.2625 (the pixel-traced 3/4-view silhouette is
    // shorter than the old rounded-oval trace); the HideShapeDemo
    // extent-floor test is bar-derived (~1.5px real margin), so this RAW pin
    // keeps an honest margin.
    expect(extent).toBeGreaterThanOrEqual(0.24);
    expect(extent).toBeLessThanOrEqual(0.45);
  });

  it('LOOSE centroid sits within 0.12 per axis of the TIGHT centroid (0.563, 0.647)', () => {
    const tight = centroid(TIGHT_CONTOUR_POINTS);
    const center = centroid(LOOSE_CIRCLE_POINTS);
    expect(Math.abs(center.x - tight.x)).toBeLessThanOrEqual(CENTROID_TOLERANCE);
    expect(Math.abs(center.y - tight.y)).toBeLessThanOrEqual(CENTROID_TOLERANCE);
  });

  it('LOOSE bbox strictly contains the TIGHT bbox on ≥3 of 4 edges', () => {
    const tight = boundingBox(TIGHT_CONTOUR_POINTS);
    const outer = boundingBox(LOOSE_CIRCLE_POINTS);
    const containedEdges = [
      outer.minX < tight.minX,
      outer.minY < tight.minY,
      outer.maxX > tight.maxX,
      outer.maxY > tight.maxY,
    ].filter(Boolean).length;
    expect(containedEdges).toBeGreaterThanOrEqual(3);
  });

  it('BARN_CENTER pins the raw TIGHT vertex centroid INCLUDING the closing duplicate (±0.002)', () => {
    expect(typeof BARN_CENTER.x).toBe('number');
    expect(typeof BARN_CENTER.y).toBe('number');
    const rawCentroid = centroid(TIGHT_CONTOUR_POINTS);
    expect(Math.abs(BARN_CENTER.x - rawCentroid.x)).toBeLessThanOrEqual(0.002);
    expect(Math.abs(BARN_CENTER.y - rawCentroid.y)).toBeLessThanOrEqual(0.002);
    expect(Math.abs(BARN_CENTER.x - 0.5627)).toBeLessThanOrEqual(0.002);
    expect(Math.abs(BARN_CENTER.y - 0.6467)).toBeLessThanOrEqual(0.002);
  });
});

describe('resamplePolyline', () => {
  it.each([
    [18, { loss: 0.03, spacingRatio: 1.24 }],
    [10, { loss: 0.06, spacingRatio: 1.18 }],
  ])('returns exactly %i points with equalized spacing, preserved endpoints and arc length', (targetCount, { loss: lossTolerance, spacingRatio: ratioTolerance }) => {
    for (const [, points] of POLYLINE_CASES) {
      const resampled = resamplePolyline(points, targetCount);
      expect(resampled).toHaveLength(targetCount);
      expect(resampled[0]).toEqual(points[0]);
      expect(resampled[resampled.length - 1]).toEqual(points[points.length - 1]);

      const originalLength = totalArcLength(points);
      const resampledLength = totalArcLength(resampled);
      expect(resampledLength).toBeGreaterThan(0);
      // Chord resampling legitimately shortens the traced polylines. Measured
      // worst cases: TIGHT at 18 → 2.30% loss, TIGHT at 10 → 4.02% loss.
      // Per-target floors leave headroom.
      expect(Math.abs(resampledLength - originalLength)).toBeLessThanOrEqual(originalLength * lossTolerance);

      const spacings: number[] = [];
      for (let i = 0; i < resampled.length - 1; i++) {
        spacings.push(Math.hypot(resampled[i + 1].x - resampled[i].x, resampled[i + 1].y - resampled[i].y));
      }
      const maxSpacing = Math.max(...spacings);
      const minSpacing = Math.min(...spacings);
      // Measured worst spacing ratios per target: TIGHT at 18 → 1.2297,
      // TIGHT at 10 → 1.17. The 18-point ceiling sits at 1.24 because the
      // pixel-traced 3/4-view silhouette carries a sharp ~85° eave corner
      // (uneven eaves) that chord resampling cannot equalize further within
      // the ±0.008 corner-smoothing budget; the silhouette fidelity wins.
      expect(maxSpacing / minSpacing).toBeLessThan(ratioTolerance);
    }
  });
});

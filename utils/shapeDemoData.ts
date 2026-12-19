// Demo data traces the barn element (red gambrel roof, center-right) of
// assets/tutorial/farm_pict_hide_320.jpg. The v3 hide-cue tutorial pairs a
// loose hiding ring (the "too loose" beat) with the exact barn contour (the
// punchline); BARN_CENTER drives the barn-centered content framing.
import type { Point } from './shapeGeometry';

export const TIGHT_CONTOUR_POINTS: Point[] = [
  { x: 0.549, y: 0.503 },
  { x: 0.561, y: 0.495 },
  { x: 0.574, y: 0.49 },
  { x: 0.586, y: 0.489 },
  { x: 0.597, y: 0.493 },
  { x: 0.654, y: 0.547 },
  { x: 0.69, y: 0.578 },
  { x: 0.708, y: 0.598 },
  { x: 0.718, y: 0.606 },
  { x: 0.724, y: 0.616 },
  { x: 0.722, y: 0.68 },
  { x: 0.722, y: 0.741 },
  { x: 0.718, y: 0.759 },
  { x: 0.708, y: 0.774 },
  { x: 0.693, y: 0.784 },
  { x: 0.675, y: 0.788 },
  { x: 0.63, y: 0.789 },
  { x: 0.575, y: 0.79 },
  { x: 0.52, y: 0.789 },
  { x: 0.483, y: 0.788 },
  { x: 0.465, y: 0.784 },
  { x: 0.45, y: 0.774 },
  { x: 0.44, y: 0.759 },
  { x: 0.436, y: 0.741 },
  { x: 0.436, y: 0.68 },
  { x: 0.436, y: 0.614 },
  { x: 0.433, y: 0.604 },
  { x: 0.507, y: 0.547 },
  { x: 0.525, y: 0.526 },
  { x: 0.549, y: 0.503 },
];

// Vertex-mean centroid of the RAW TIGHT vertex list as written, INCLUDING the
// duplicate closing vertex (no dedup) — ≈ (0.5828, 0.6543). Used by the demo
// to center its composition on the barn regardless of screen size.
export const BARN_CENTER: Point = (() => {
  let sumX = 0;
  let sumY = 0;
  for (const point of TIGHT_CONTOUR_POINTS) {
    sumX += point.x;
    sumY += point.y;
  }
  return { x: sumX / TIGHT_CONTOUR_POINTS.length, y: sumY / TIGHT_CONTOUR_POINTS.length };
})();

export const LOOSE_CIRCLE_POINTS: Point[] = [
  { x: 0.566, y: 0.408 },
  { x: 0.644, y: 0.419 },
  { x: 0.714, y: 0.455 },
  { x: 0.772, y: 0.522 },
  { x: 0.793, y: 0.604 },
  { x: 0.78, y: 0.688 },
  { x: 0.738, y: 0.762 },
  { x: 0.671, y: 0.816 },
  { x: 0.588, y: 0.843 },
  { x: 0.503, y: 0.847 },
  { x: 0.418, y: 0.828 },
  { x: 0.345, y: 0.779 },
  { x: 0.369, y: 0.694 },
  { x: 0.378, y: 0.606 },
  { x: 0.389, y: 0.518 },
  { x: 0.404, y: 0.465 },
  { x: 0.462, y: 0.428 },
  { x: 0.566, y: 0.408 },
];

function cumulativeSegmentLengths(points: Point[]): number[] {
  const cumulative: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cumulative.push(
      cumulative[i - 1] +
        Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
    );
  }
  return cumulative;
}

function pointAtDistance(
  points: Point[],
  cumulative: number[],
  distance: number
): Point {
  let index = 1;
  while (index < cumulative.length - 1 && cumulative[index] < distance) {
    index++;
  }
  const segmentStart = cumulative[index - 1];
  const segmentLength = cumulative[index] - segmentStart;
  if (segmentLength === 0) {
    return { ...points[index] };
  }
  const t = (distance - segmentStart) / segmentLength;
  return {
    x: points[index - 1].x + (points[index].x - points[index - 1].x) * t,
    y: points[index - 1].y + (points[index].y - points[index - 1].y) * t,
  };
}

export function resamplePolyline(
  points: Point[],
  targetCount: number
): Point[] {
  if (points.length < 2 || targetCount < 2) {
    return points.map((point) => ({ ...point }));
  }
  const cumulative = cumulativeSegmentLengths(points);
  const totalLength = cumulative[cumulative.length - 1];
  const resampled: Point[] = [];
  for (let i = 0; i < targetCount; i++) {
    if (i === 0) {
      resampled.push({ ...points[0] });
    } else if (i === targetCount - 1) {
      resampled.push({ ...points[points.length - 1] });
    } else {
      resampled.push(
        pointAtDistance(
          points,
          cumulative,
          (i / (targetCount - 1)) * totalLength
        )
      );
    }
  }
  return resampled;
}

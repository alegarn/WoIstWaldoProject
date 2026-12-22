import { Image as ReactNativeImage } from 'react-native';

import { RANKING as DUMMY_RANKING } from '../data/dummy-data';
import ImageModel from '../models/image';
import { savePreferredLanguage, setAppOpenCount, setGroupsDetailSeen, setGroupsIntroSeen, setGuessPathWalkthroughSeen, setHideShapeCueSeen, setOnboardingCompleted, setQuickTutorialSeen } from './storageDatum';
import { getCategoryAsset } from './categoryAssets';
import { handlePicturePress } from './targetLocation';

const E2E_HIDE_ASSET = require('../assets/tutorial/farm_pict_320.jpg');
const E2E_GUESS_ASSET = require('../assets/tutorial/farm_pict_320.jpg');
const E2E_HIDE_LOCATION = { x: 0.58, y: 0.46 };
const E2E_INCORRECT_HIDE_LOCATION = { x: 0.18, y: 0.18 };
const E2E_APP_OPEN_COUNT_PIN = 99;

export const E2E_SHAPE_POLYGON = [
  { x: 0.5, y: 0.3 },
  { x: 0.7, y: 0.5 },
  { x: 0.5, y: 0.7 },
  { x: 0.3, y: 0.5 },
  { x: 0.5, y: 0.3 },
];
export const E2E_SHAPE_GUESS_HIT = [
  { x: 0.51, y: 0.31 },
  { x: 0.71, y: 0.51 },
  { x: 0.51, y: 0.71 },
  { x: 0.31, y: 0.51 },
  { x: 0.51, y: 0.31 },
];
export const E2E_SHAPE_GUESS_MISS = [
  { x: 0.18, y: 0.06 },
  { x: 0.3, y: 0.18 },
  { x: 0.18, y: 0.3 },
  { x: 0.06, y: 0.18 },
  { x: 0.18, y: 0.06 },
];

const E2E_GUESS_CARD_CATEGORY = { id: 'e2e-cat-nature', key: 'nature', name: 'Nature' };
const E2E_GUESS_CARD_LANGUAGE = 'en';
const E2E_GUESS_CARD_AVERAGE_RATING = 4.5;
const E2E_GUESS_CARD_RATINGS_COUNT = 7;
const E2E_GUESS_CARD_TAGS = [
  { id: 'e2e-tag-outdoors', name: 'Outdoors' },
  { id: 'e2e-tag-scenic', name: 'Scenic' },
];
const E2E_GUESS_CARD_CREATOR_USERNAME = 'e2e_creator';
const E2E_GUESS_CARD_CREATED_AT = '2024-01-01T00:00:00.000Z';
const E2E_GUESS_CARD_FULL_DESCRIPTION =
  'A scenic spot used for deterministic e2e guess flows.';

const E2E_CATEGORIES = [
  {
    id: 'e2e-default-category',
    key: 'all',
    name: 'Recent/All',
    thumbnailUrl: getCategoryAsset('all'),
    count: undefined,
  },
  {
    id: 'e2e-cat-other',
    key: 'other',
    name: 'Other',
    thumbnailUrl: getCategoryAsset('other'),
    count: undefined,
  },
  {
    id: 'e2e-cat-nature',
    key: 'nature',
    name: 'Nature',
    thumbnailUrl: getCategoryAsset('nature'),
    count: undefined,
  },
  {
    id: 'e2e-cat-city',
    key: 'city',
    name: 'City',
    thumbnailUrl: getCategoryAsset('city'),
    count: undefined,
  },
  {
    id: 'e2e-cat-animals',
    key: 'animals',
    name: 'Animals',
    thumbnailUrl: getCategoryAsset('animals'),
    count: undefined,
  },
  {
    id: 'e2e-cat-food',
    key: 'food',
    name: 'Food',
    thumbnailUrl: getCategoryAsset('food'),
    count: undefined,
  },
  {
    id: 'e2e-cat-vehicles',
    key: 'vehicles',
    name: 'Vehicles',
    thumbnailUrl: getCategoryAsset('vehicles'),
    count: undefined,
  },
  {
    id: 'e2e-cat-interiors',
    key: 'interiors',
    name: 'Interiors',
    thumbnailUrl: getCategoryAsset('interiors'),
    count: undefined,
  },
  {
    id: 'e2e-cat-abstract',
    key: 'abstract',
    name: 'Abstract',
    thumbnailUrl: getCategoryAsset('abstract'),
    count: undefined,
  },
];

const E2E_IMAGE_RATING = {
  global_rating: 4,
  quality_rating: 3,
  enigma_rating: 4,
  fun_rating: 3,
  difficulty_rating: 4,
};

const E2E_IMAGE_TAGS = [
  { id: 'e2e-tag-1', name: 'hard', user_id: 'e2e-user', username: 'e2e-user' },
  { id: 'e2e-tag-2', name: 'night', user_id: 'e2e-user', username: 'e2e-user' },
];

const E2E_IMAGE_DETAIL_CATEGORY = {
  id: 'e2e-cat-nature',
  key: 'nature',
  name: 'Nature',
  thumbnailUrl: null,
  sortOrder: 0,
};

const E2E_IMAGE_DETAIL_CREATED_AT = '2026-01-15T10:30:00Z';
const E2E_IMAGE_DETAIL_FULL_DESCRIPTION = 'e2e full description';
const E2E_IMAGE_DETAIL_AVERAGE_RATING = 4;
const E2E_IMAGE_DETAIL_RATINGS_COUNT = 5;

const E2E_RANKING_ME = { user_id: 'e2e-user', username: 'e2e_user', total_score: 50, rank: 3 };

function attachE2EGuessCardMetadata(card, overrides = {}) {
  card.category = overrides.category ?? E2E_GUESS_CARD_CATEGORY;
  card.language = overrides.language ?? E2E_GUESS_CARD_LANGUAGE;
  card.averageRating = overrides.averageRating ?? E2E_GUESS_CARD_AVERAGE_RATING;
  card.ratingsCount = overrides.ratingsCount ?? E2E_GUESS_CARD_RATINGS_COUNT;
  card.tags = overrides.tags ?? E2E_GUESS_CARD_TAGS;
  card.creatorUsername = overrides.creatorUsername ?? E2E_GUESS_CARD_CREATOR_USERNAME;
  card.createdAt = overrides.createdAt ?? E2E_GUESS_CARD_CREATED_AT;
  card.fullDescription = overrides.fullDescription ?? E2E_GUESS_CARD_FULL_DESCRIPTION;

  return card;
}

function resolveLocalAsset(assetSource) {
  const resolvedAsset = ReactNativeImage.resolveAssetSource(assetSource);

  return {
    uri: resolvedAsset?.uri,
    width: resolvedAsset?.width ?? 320,
    height: resolvedAsset?.height ?? 320,
  };
}

export function isE2EMode() {
  return process.env.EXPO_PUBLIC_E2E_MODE === 'true';
}

export async function ensureE2EOnboardingBypass() {
  if (!isE2EMode()) {
    return false;
  }

  await Promise.all([
    savePreferredLanguage('en'),
    setOnboardingCompleted(true),
    setGuessPathWalkthroughSeen(true),
    setHideShapeCueSeen(true),
    setQuickTutorialSeen(true),
    setGroupsIntroSeen(true),
    setGroupsDetailSeen(true),
    setAppOpenCount(E2E_APP_OPEN_COUNT_PIN),
  ]);

  return true;
}

export function buildE2ECategories() {
  return E2E_CATEGORIES.map((category) => ({
    ...category,
    thumbnailUrl: resolveLocalAsset(category.thumbnailUrl)?.uri ?? null,
  }));
}

export function getE2EAdDelayMs() {
  return isE2EMode() ? 0 : 5000;
}

export function getE2EHideLocation() {
  return E2E_HIDE_LOCATION;
}

export function getE2EIncorrectHideLocation() {
  return E2E_INCORRECT_HIDE_LOCATION;
}

export function getE2EShapeOutline(variant) {
  const source = variant === 'hit' ? E2E_SHAPE_GUESS_HIT : E2E_SHAPE_GUESS_MISS;
  return source.map((vertex) => ({ ...vertex }));
}

export function buildE2EPictureSelection({ screenWidth, screenHeight, imageDimensionStyle, relativeLocation }) {
  return handlePicturePress({
    event: {
      nativeEvent: {
        locationX: imageDimensionStyle.width * Number(relativeLocation.x),
        locationY: imageDimensionStyle.height * Number(relativeLocation.y),
      },
    },
    screenHeight,
    screenWidth,
    imageDimensionStyle,
  });
}

export function buildE2EHideRouteParams({ screenWidth, screenHeight, isTutorial }) {
  const asset = resolveLocalAsset(E2E_HIDE_ASSET);
  const isPortrait = asset.height >= asset.width;

  return {
    uri: asset.uri,
    imageWidth: asset.width,
    imageHeight: asset.height,
    screenHeight: isPortrait ? screenWidth : screenHeight,
    screenWidth: isPortrait ? screenHeight : screenWidth,
    isPortrait,
    isTutorial,
  };
}

export function buildE2EGuessCards() {
  const asset = resolveLocalAsset(E2E_GUESS_ASSET);
  const isPortrait = asset.height >= asset.width;
  const hiddenLocation = getE2EHideLocation();

  const card = attachE2EGuessCardMetadata(
    new ImageModel(
      asset.uri,
      'e2e-guess-card',
      'Find the hidden point near the center ring.',
      asset.height,
      asset.width,
      isPortrait,
      hiddenLocation,
      asset.height,
      asset.width,
      1,
    ),
  );
  card.hiddenLocation = hiddenLocation;
  card.mode = 'point';
  card.shape = null;
  return [card];
}

export function buildE2EHiddenGuessPayload({
  uri,
  description,
  imageHeight,
  imageWidth,
  isPortrait,
  hiddenLocation,
  screenHeight,
  screenWidth,
  mode,
  shape,
}) {
  return {
    uri,
    pictureId: 'e2e-hidden-guess-card',
    description,
    imageHeight,
    imageWidth,
    isPortrait,
    hiddenLocation,
    screenHeight,
    screenWidth,
    ...(mode !== undefined ? { mode } : {}),
    ...(shape !== undefined ? { shape } : {}),
  };
}

export function buildE2EGuessCardFromPayload(payload, { listId = 1 } = {}) {
  if (!payload?.uri) {
    return null;
  }

  const card = attachE2EGuessCardMetadata(
    new ImageModel(
      payload.uri,
      payload.pictureId ?? 'e2e-hidden-guess-card',
      payload.description,
      payload.imageHeight,
      payload.imageWidth,
      payload.isPortrait,
      payload.hiddenLocation,
      payload.screenHeight,
      payload.screenWidth,
      listId,
    ),
    {
      category: payload.category ?? null,
      language: payload.language ?? E2E_GUESS_CARD_LANGUAGE,
      averageRating: payload.averageRating ?? E2E_GUESS_CARD_AVERAGE_RATING,
      ratingsCount: payload.ratingsCount ?? E2E_GUESS_CARD_RATINGS_COUNT,
      tags: payload.tags ?? E2E_GUESS_CARD_TAGS,
      creatorUsername: payload.creatorUsername ?? E2E_GUESS_CARD_CREATOR_USERNAME,
      createdAt: payload.createdAt ?? E2E_GUESS_CARD_CREATED_AT,
      fullDescription: payload.fullDescription ?? E2E_GUESS_CARD_FULL_DESCRIPTION,
    },
  );
  card.hiddenLocation = payload.hiddenLocation;
  card.mode = payload.mode ?? 'point';
  card.shape = payload.shape ?? null;
  return card;
}

export function buildE2ERankingRows(count = 10) {
  return DUMMY_RANKING.scoresDatum.slice(0, count).map((row) => ({
    rank: row.rank,
    username: row.name,
    total_score: row.totalScore,
    user_id: row.user_id,
    total_point_guess_score: row.total_point_guess_score,
    total_shape_guess_score: row.total_shape_guess_score,
    total_point_hide_score: row.total_point_hide_score,
    total_shape_hide_score: row.total_shape_hide_score,
    point_score: row.point_score,
    shape_score: row.shape_score,
  }));
}

// Contract v3 shim: bidirectional me-anchored leaderboard. The initial
// envelope carries only the me-window plus per-direction cursors; scroll-up
// pages walk toward rank 1, scroll-down pages continue past the me-block.
// Cursor strings encode the next edge rank so every page is deterministic.
// The down walk terminates at E2E_RANKING_MAX_RANK so deep scrolling cannot
// loop forever against the finite shim dataset.
const E2E_RANKING_CURSOR_ROWS = 6;
const E2E_RANKING_MAX_RANK = 30;
const E2E_RANKING_PERIOD_ME_RANKS = { all: 12, week: 6, day: 2 };
const E2E_RANKING_PERIOD_ME_BLOCKS = {
  all: { first: 10, last: 14 },
  week: { first: 5, last: 7 },
  day: { first: 1, last: 3 },
};
const E2E_RANKING_UP_CURSOR = 'e2e-cursor-up';
const E2E_RANKING_DOWN_CURSOR = 'e2e-cursor-down';

function e2eRankingRowSuffix(rank) {
  return rank > DUMMY_RANKING.scoresDatum.length ? `-${rank}` : '';
}

function e2eRankingUserId(rank) {
  return `e2e-user-${(rank - 1) % DUMMY_RANKING.scoresDatum.length}${e2eRankingRowSuffix(rank)}`;
}

function e2eRankingRowAt(rank) {
  const source = DUMMY_RANKING.scoresDatum[(rank - 1) % DUMMY_RANKING.scoresDatum.length];
  const suffix = e2eRankingRowSuffix(rank);
  return {
    rank,
    username: `${source.name}${suffix}`,
    total_score: source.totalScore,
    user_id: e2eRankingUserId(rank),
    total_point_guess_score: source.total_point_guess_score,
    total_shape_guess_score: source.total_shape_guess_score,
    total_point_hide_score: source.total_point_hide_score,
    total_shape_hide_score: source.total_shape_hide_score,
    point_score: source.point_score,
    shape_score: source.shape_score,
  };
}

function e2eCursorEdgeRank(cursor, fallback) {
  const parsed = Number(String(cursor).split('-').pop());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function buildE2ERankingResponse({ after, direction, limit, scope, page, board, period } = {}) {
  const meBlock = E2E_RANKING_PERIOD_ME_BLOCKS[period] ?? E2E_RANKING_PERIOD_ME_BLOCKS.all;
  const meRank = E2E_RANKING_PERIOD_ME_RANKS[period] ?? E2E_RANKING_PERIOD_ME_RANKS.all;
  const me = { ...E2E_RANKING_ME, rank: meRank };
  const allRows = buildE2ERankingRows(20);
  const withScore = (rows) => rows.map((row) => ({ ...row, score: row.total_score }));
  const rowsForRanks = (from, to) => {
    const rows = [];
    for (let rank = Math.max(1, from); rank <= to; rank++) {
      rows.push(rank <= allRows.length ? allRows[rank - 1] : e2eRankingRowAt(rank));
    }
    return rows;
  };

  if (page) {
    return {
      rows: withScore(allRows.slice(0, 10)),
      nextCursor: null,
      hasMore: false,
      me,
      meta: null,
      pagy: { count: 10, pages: 1, page: 1 },
    };
  }

  if (after && direction === 'up') {
    const endRank = e2eCursorEdgeRank(after, meBlock.first - 1);
    const nextEndRank = endRank - E2E_RANKING_CURSOR_ROWS;
    return {
      rows: withScore(rowsForRanks(endRank - E2E_RANKING_CURSOR_ROWS + 1, endRank)),
      nextCursor: nextEndRank >= 1 ? `${E2E_RANKING_UP_CURSOR}-${nextEndRank}` : null,
      hasMore: nextEndRank >= 1,
      me,
      meta: null,
      pagy: null,
    };
  }

  if (after) {
    const startRank = e2eCursorEdgeRank(after, meBlock.last + 1);
    const endRank = Math.min(startRank + E2E_RANKING_CURSOR_ROWS - 1, E2E_RANKING_MAX_RANK);
    const nextStartRank = endRank + 1;
    const hasMore = nextStartRank <= E2E_RANKING_MAX_RANK;
    return {
      rows: withScore(rowsForRanks(startRank, endRank)),
      nextCursor: hasMore ? `${E2E_RANKING_DOWN_CURSOR}-${nextStartRank}` : null,
      hasMore,
      me,
      meta: null,
      pagy: null,
    };
  }

  return {
    rows: withScore(rowsForRanks(meBlock.first, meBlock.last)),
    me,
    meta: {
      window: meBlock.last - meBlock.first + 1,
      limit: limit ?? 20,
      board: board ?? 'total',
      period: period ?? 'all',
    },
    upCursor: meBlock.first > 1 ? E2E_RANKING_UP_CURSOR : null,
    hasMoreUp: meBlock.first > 1,
    downCursor: E2E_RANKING_DOWN_CURSOR,
    hasMoreDown: true,
  };
}

export function buildE2EUserScores(username) {
  const fallbackRow = DUMMY_RANKING.scoresDatum[0];
  const selectedRow = DUMMY_RANKING.scoresDatum.find((row) => row.name === username) ?? fallbackRow;

  return {
    total: {
      total_score: selectedRow.totalScore,
      total_hide_score: selectedRow.hideScore,
      total_guess_score: selectedRow.guessScore,
      total_point_guess_score: selectedRow.total_point_guess_score,
      total_shape_guess_score: selectedRow.total_shape_guess_score,
      total_point_hide_score: selectedRow.total_point_hide_score,
      total_shape_hide_score: selectedRow.total_shape_hide_score,
      point_score: selectedRow.point_score,
      shape_score: selectedRow.shape_score,
    },
    hide_info: {
      hide_count: selectedRow.hideWaldoCreatedCount,
    },
    guess_info: {
      guess_count: selectedRow.guessTotalCount,
    },
  };
}

export function buildE2EImageRating() {
  return { ...E2E_IMAGE_RATING };
}

export function buildE2EImageTags() {
  return E2E_IMAGE_TAGS.map((tag) => ({ ...tag }));
}

export function buildE2EImageDetail() {
  return {
    category: { ...E2E_IMAGE_DETAIL_CATEGORY },
    language: E2E_GUESS_CARD_LANGUAGE,
    tags: buildE2EImageTags(),
    creatorUsername: 'e2e-creator',
    createdAt: E2E_IMAGE_DETAIL_CREATED_AT,
    fullDescription: E2E_IMAGE_DETAIL_FULL_DESCRIPTION,
    averageRating: E2E_IMAGE_DETAIL_AVERAGE_RATING,
    ratingsCount: E2E_IMAGE_DETAIL_RATINGS_COUNT,
  };
}
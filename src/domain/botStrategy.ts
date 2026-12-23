export type BotPersonality =
  "chaotic" | "deadpan" | "edgy" | "literal" | "wholesome";

export interface BotCardOption {
  id: string;
  text: string;
  /** Rounds a person decided, and wins beyond what luck would give. */
  taste?: { plays: number; surplus: number };
}

export interface BotCandidate {
  id: string;
  cards: BotCardOption[];
}

export interface BotStrategy {
  personality: BotPersonality;
  randomness: number;
  favoriteWords: string[];
  avoidWords: string[];
}

// One win counts for about 1.5. Stays below the 5+ for broken grammar until
// a card has won nearly every time.
const TASTE_WEIGHT = 6;

export const BOT_PERSONALITIES: BotPersonality[] = [
  "chaotic",
  "deadpan",
  "edgy",
  "literal",
  "wholesome",
];

const STRATEGIES: Record<BotPersonality, BotStrategy> = {
  chaotic: {
    personality: "chaotic",
    randomness: 0.9,
    favoriteWords: [
      "surprise",
      "chaos",
      "screaming",
      "disaster",
      "mystery",
      "weird",
      "villain",
    ],
    avoidWords: ["responsible", "careful"],
  },
  deadpan: {
    personality: "deadpan",
    randomness: 0.35,
    favoriteWords: [
      "silence",
      "spreadsheet",
      "meeting",
      "paperwork",
      "explaining",
      "mild",
    ],
    avoidWords: ["screaming", "dramatic"],
  },
  edgy: {
    personality: "edgy",
    randomness: 0.55,
    favoriteWords: [
      "villain",
      "forbidden",
      "crime",
      "curse",
      "regret",
      "origin",
    ],
    avoidWords: ["wholesome", "gentle"],
  },
  literal: {
    personality: "literal",
    randomness: 0.2,
    favoriteWords: ["the", "a", "an", "my", "your", "because"],
    avoidWords: [],
  },
  wholesome: {
    personality: "wholesome",
    randomness: 0.45,
    favoriteWords: [
      "friendship",
      "grandma",
      "therapy",
      "snack",
      "kindness",
      "hug",
    ],
    avoidWords: ["crime", "curse", "forbidden"],
  },
};

export function getBotStrategy(personality: BotPersonality): BotStrategy {
  return STRATEGIES[personality];
}

export function getBotPersonality(seed: string): BotPersonality {
  return BOT_PERSONALITIES[hashString(seed) % BOT_PERSONALITIES.length];
}

export function chooseBotSubmission({
  botId,
  blackCardText,
  hand,
  pick,
  personality,
  roundId,
}: {
  botId: string;
  blackCardText: string;
  hand: BotCardOption[];
  pick: number;
  personality: BotPersonality;
  roundId: string;
}): string[] {
  const choices = chooseCardSet({
    blackCardText,
    cards: hand,
    chooserId: botId,
    personality,
    pick,
    roundId,
  });

  return choices.map((card) => card.id);
}

function chooseCardSet({
  blackCardText,
  cards,
  chooserId,
  personality,
  pick,
  roundId,
}: {
  blackCardText: string;
  cards: BotCardOption[];
  chooserId: string;
  personality: BotPersonality;
  pick: number;
  roundId: string;
}): BotCardOption[] {
  const count = Math.max(1, pick);
  const candidates = getOrderedCardSets(cards, count);
  const scored = candidates.map((cardSet) => ({
    cardSet,
    score: scoreCardSet({
      blackCardText,
      cards: cardSet,
      personality,
      seed: `${roundId}:${chooserId}:${cardSet.map((card) => card.id).join(":")}`,
    }),
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.cardSet ?? [];
}

function scoreCardSet({
  blackCardText,
  cards,
  personality,
  seed,
}: {
  blackCardText: string;
  cards: BotCardOption[];
  personality: BotPersonality;
  seed: string;
}): number {
  const cardScore = cards.reduce(
    (total, card, index) =>
      total +
      scoreCard({
        cardText: card.text,
        blackCardText,
        personality,
        seed: `${seed}:${index}`,
      }) +
      scoreTaste(card),
    0,
  );

  return (
    cardScore +
    scoreFilledPrompt({
      blackCardText,
      cardTexts: cards.map((card) => card.text),
      seed,
    })
  );
}

/** The +2 keeps one lucky round from deciding what a card is worth. */
function scoreTaste({ taste }: BotCardOption): number {
  return taste ? (TASTE_WEIGHT * taste.surplus) / (taste.plays + 2) : 0;
}

export function chooseBotWinner({
  blackCardText,
  candidates,
  judgeId,
  personality,
  roundId,
}: {
  blackCardText: string;
  candidates: BotCandidate[];
  judgeId: string;
  personality: BotPersonality;
  roundId: string;
}): string | null {
  const scored = candidates.map((candidate) => ({
    candidate,
    score: scoreCardSet({
      blackCardText,
      cards: candidate.cards,
      personality,
      seed: `${roundId}:${judgeId}:${candidate.id}`,
    }),
  }));

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.candidate.id ?? null;
}

export function scoreCard({
  cardText,
  blackCardText,
  personality,
  seed,
}: {
  cardText: string;
  blackCardText: string;
  personality: BotPersonality;
  seed: string;
}): number {
  const strategy = getBotStrategy(personality);
  const cardTokens = tokenize(cardText);
  const blackTokens = tokenize(blackCardText);
  const cardTokenSet = new Set(cardTokens);

  const overlap = blackTokens.filter((token) => cardTokenSet.has(token)).length;
  const favorites = countMatches(cardTokens, strategy.favoriteWords);
  const avoids = countMatches(cardTokens, strategy.avoidWords);
  const brevity = Math.max(0, 12 - cardTokens.length) * 0.08;
  const noise = seededFloat(seed) * strategy.randomness;

  return overlap * 1.5 + favorites * 3 - avoids * 2 + brevity + noise;
}

function scoreFilledPrompt({
  blackCardText,
  cardTexts,
  seed,
}: {
  blackCardText: string;
  cardTexts: string[];
  seed: string;
}): number {
  const slots = getSlots(blackCardText, cardTexts.length);
  let score = seededFloat(`${seed}:grammar`) * 0.25;
  let filled = blackCardText;

  for (let index = 0; index < cardTexts.length; index += 1) {
    const slot = slots[index] ?? { before: "", after: "" };
    const text = normalizeCardText(cardTexts[index] ?? "");
    score += scoreSlotFit(slot.before, slot.after, text);
    filled = replaceFirstBlank(filled, text);
  }

  score += scoreFullAnswer(filled);
  return score;
}

function scoreSlotFit(before: string, after: string, cardText: string): number {
  const previous = lastWord(before);
  const next = firstWord(after);
  const first = firstWord(cardText);
  const last = lastWord(cardText);
  let score = 0;

  if (first && !isArticle(first)) score += 0.4;
  if (startsWithArticle(cardText)) score += 0.2;
  if (isDeterminer(previous) && startsWithArticle(cardText)) score -= 5;
  if (isPreposition(previous) && startsWithGerund(cardText)) score += 0.8;
  if (previous === "to" && startsWithGerund(cardText)) score -= 1.5;
  if (isModalVerb(previous) && startsLikeIndependentClause(cardText)) {
    score -= 8;
  }
  if (previous === "a" && startsWithVowelSound(cardText)) score -= 2;
  if (previous === "an" && !startsWithVowelSound(cardText)) score -= 2;
  if (next && endsWithSentencePunctuation(cardText)) score -= 3;
  if (last && next && last === next) score -= 2;

  return score;
}

function scoreFullAnswer(text: string): number {
  let score = 0;
  const normalized = text.replace(/\s+/g, " ").trim();

  if (
    /\b(a|an|the|my|your|his|her|our|their)\s+(a|an|the)\b/i.test(normalized)
  ) {
    score -= 6;
  }
  if (/[.!?]\s+[a-z]/.test(normalized)) score -= 2;
  if (/\b(undefined|null)\b/i.test(normalized)) score -= 10;
  if (/[.!?]\s*[.!?]/.test(normalized)) score -= 3;
  if (/_+/.test(normalized)) score -= 4;
  if (normalized.length > 0) score += 0.5;

  return score;
}

function getOrderedCardSets(
  cards: BotCardOption[],
  count: number,
): BotCardOption[][] {
  if (count === 1) return cards.map((card) => [card]);

  const results: BotCardOption[][] = [];
  const used = new Set<string>();

  function visit(path: BotCardOption[]) {
    if (path.length === count) {
      results.push(path);
      return;
    }

    for (const card of cards) {
      if (used.has(card.id)) continue;
      used.add(card.id);
      visit([...path, card]);
      used.delete(card.id);
    }
  }

  visit([]);
  return results;
}

function getSlots(text: string, count: number) {
  const matches = [
    ...text.matchAll(/_+|<span class=['"]underline['"]><\/span>/gi),
  ];
  if (matches.length === 0) {
    return Array.from({ length: count }, () => ({ before: text, after: "" }));
  }

  return matches.slice(0, count).map((match) => {
    const index = match.index ?? 0;
    return {
      before: text.slice(0, index),
      after: text.slice(index + match[0].length),
    };
  });
}

function replaceFirstBlank(text: string, replacement: string): string {
  if (/_+|<span class=['"]underline['"]><\/span>/i.test(text)) {
    return text.replace(
      /_+|<span class=['"]underline['"]><\/span>/i,
      replacement,
    );
  }
  return `${text} ${replacement}`;
}

function normalizeCardText(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&trade;|&reg;/g, "")
    .trim();
}

function firstWord(text: string): string {
  return tokenize(text)[0] ?? "";
}

function lastWord(text: string): string {
  const tokens = tokenize(text);
  return tokens[tokens.length - 1] ?? "";
}

function startsWithArticle(text: string): boolean {
  return isArticle(firstWord(text));
}

function startsWithGerund(text: string): boolean {
  return firstWord(text).endsWith("ing");
}

function startsWithVowelSound(text: string): boolean {
  return /^[aeiou]/.test(firstWord(text));
}

function endsWithSentencePunctuation(text: string): boolean {
  return /[.!?]["')\]]*$/.test(text.trim());
}

function startsLikeIndependentClause(text: string): boolean {
  return [
    "i",
    "im",
    "i'm",
    "you",
    "youre",
    "you're",
    "he",
    "she",
    "it",
    "we",
    "they",
    "this",
    "that",
    "there",
  ].includes(firstWord(text));
}

function isArticle(word: string): boolean {
  return word === "a" || word === "an" || word === "the";
}

function isModalVerb(word: string): boolean {
  return [
    "would",
    "will",
    "should",
    "could",
    "can",
    "cant",
    "can't",
    "cannot",
    "might",
    "must",
  ].includes(word);
}

function isDeterminer(word: string): boolean {
  return (
    isArticle(word) ||
    word === "my" ||
    word === "your" ||
    word === "his" ||
    word === "her" ||
    word === "our" ||
    word === "their"
  );
}

function isPreposition(word: string): boolean {
  return [
    "about",
    "after",
    "before",
    "by",
    "for",
    "from",
    "in",
    "into",
    "like",
    "of",
    "on",
    "with",
    "without",
  ].includes(word);
}

function countMatches(tokens: string[], words: string[]): number {
  if (words.length === 0) return 0;
  const wanted = new Set(words);
  return tokens.filter((token) => wanted.has(token)).length;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function seededFloat(seed: string): number {
  return (hashString(seed) % 10_000) / 10_000;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

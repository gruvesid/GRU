type Pos3 = { x: number; y: number; z: number };

export type DiagramAssetInput = {
  id: string;
  name: string;
  line_id: string | null;
  current_position?: Pos3 | null;
};

export type DiagramAssetExtraction = {
  asset_id: string;
  asset_name: string;
  matched_text: string | null;
  confidence: number;
  position: Pos3;
  bbox?: [number, number, number, number] | null;
};

function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function tokenize(s: string): string[] {
  return normalizeText(s).split(/\s+/).filter(Boolean);
}

function spread(index: number, count: number, gap: number): number {
  if (count <= 1) return 0;
  const start = -((count - 1) * gap) / 2;
  return Number((start + index * gap).toFixed(3));
}

/**
 * Heuristic extraction v1:
 * - find each asset name in OCR text (exact normalized substring)
 * - assign confidence 0.9 if found, else 0.15 fallback
 * - place matched assets in line lanes with deterministic spacing
 */
export function extractLayoutFromOcrText(
  ocrText: string,
  assets: DiagramAssetInput[]
): {
  confidence_avg: number;
  matches: DiagramAssetExtraction[];
} {
  const normText = normalizeText(ocrText);
  const lineKeys = Array.from(new Set(assets.map((a) => a.line_id || '__unassigned__')));
  const lineIndex = new Map<string, number>();
  lineKeys.forEach((k, i) => lineIndex.set(k, i));

  const groups = new Map<string, DiagramAssetInput[]>();
  for (const a of assets) {
    const key = a.line_id || '__unassigned__';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(a);
  }

  const matches: DiagramAssetExtraction[] = [];
  let total = 0;
  for (const [key, list] of groups.entries()) {
    const lx = spread(lineIndex.get(key) ?? 0, lineKeys.length, 8);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const n = normalizeText(a.name);
      const idx = normText.indexOf(n);
      const found = idx >= 0;
      const conf = found ? 0.9 : 0.15;
      total += conf;
      matches.push({
        asset_id: a.id,
        asset_name: a.name,
        matched_text: found ? a.name : null,
        confidence: conf,
        position: {
          x: lx,
          y: 0,
          z: spread(i, list.length, 3.2),
        },
      });
    }
  }

  return {
    confidence_avg: matches.length ? Number((total / matches.length).toFixed(3)) : 0,
    matches,
  };
}

export type OcrBlockLite = {
  text: string;
  confidence: number;
  bbox: number[][];
};

type CleanOcrBlock = OcrBlockLite & {
  normText: string;
  center: { x: number; y: number } | null;
  conf: number;
  tokens: string[];
  numberTokens: string[];
};

function bboxToCenter(box: number[][]): { x: number; y: number } | null {
  if (!Array.isArray(box) || box.length < 4) return null;
  const xs = box.map((p) => Number(p?.[0] ?? NaN)).filter((n) => Number.isFinite(n));
  const ys = box.map((p) => Number(p?.[1] ?? NaN)).filter((n) => Number.isFinite(n));
  if (!xs.length || !ys.length) return null;
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

function extractNumberTokens(tokens: string[]): string[] {
  return tokens.filter((token) => /\d/.test(token));
}

function tokenOverlapScore(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const bs = new Set(b);
  const hits = a.filter((t) => bs.has(t)).length;
  return hits / Math.max(a.length, b.length);
}

function numberAlignmentScore(assetNumbers: string[], blockNumbers: string[]): number {
  if (!assetNumbers.length && !blockNumbers.length) return 0.85;
  if (!assetNumbers.length || !blockNumbers.length) return 0.35;
  const blockSet = new Set(blockNumbers);
  const hits = assetNumbers.filter((t) => blockSet.has(t)).length;
  return hits / Math.max(assetNumbers.length, blockNumbers.length);
}

function scoreBlockForAsset(assetName: string, block: CleanOcrBlock): number {
  const nameN = normalizeText(assetName);
  if (!nameN || !block.normText) return 0;

  if (block.normText === nameN) {
    return Math.max(0.2, Math.min(0.99, block.conf));
  }

  const nameTokens = tokenize(assetName);
  const assetNumbers = extractNumberTokens(nameTokens);
  const tokenScore = tokenOverlapScore(nameTokens, block.tokens);
  const numberScore = numberAlignmentScore(assetNumbers, block.numberTokens);

  let base = 0;
  if (block.normText.includes(nameN) || nameN.includes(block.normText)) {
    base = 0.9;
  } else {
    base = tokenScore * 0.78 + numberScore * 0.22;
  }

  if (tokenScore < 0.34) base *= 0.45;
  if (assetNumbers.length && numberScore < 0.5) base *= 0.55;

  return Math.max(0, Math.min(0.99, Number((base * Math.max(0.45, Math.min(1, block.conf || 0.5))).toFixed(3))));
}

/**
 * Rich extraction v2:
 * - fuzzy match asset names against OCR blocks
 * - derive xyz from block bbox center when available
 * - fallback to deterministic lane placement
 */
export function extractLayoutFromOcrRich(
  ocrText: string,
  assets: DiagramAssetInput[],
  blocks: OcrBlockLite[],
  dims?: { width?: number | null; height?: number | null }
): { confidence_avg: number; matches: DiagramAssetExtraction[] } {
  const base = extractLayoutFromOcrText(ocrText, assets);
  if (!blocks.length) return base;
  const cleanBlocks = blocks
    .map((b) => ({
      ...b,
      normText: normalizeText(String(b.text || '')).replace(/\s+/g, ' '),
      center: bboxToCenter(b.bbox),
      conf: Number.isFinite(Number(b.confidence)) ? Number(b.confidence) : 0,
      tokens: tokenize(String(b.text || '')),
      numberTokens: extractNumberTokens(tokenize(String(b.text || ''))),
    }))
    .filter((b) => b.normText && b.center);
  if (!cleanBlocks.length) return base;

  const maxXFromBlocks = Math.max(...cleanBlocks.map((b) => Number(b.center!.x)), 1);
  const maxYFromBlocks = Math.max(...cleanBlocks.map((b) => Number(b.center!.y)), 1);
  const width = Number(dims?.width) > 0 ? Number(dims?.width) : maxXFromBlocks;
  const height = Number(dims?.height) > 0 ? Number(dims?.height) : maxYFromBlocks;

  const candidateRows = base.matches
    .map((m, index) => {
      const ranked = cleanBlocks
        .map((block, blockIndex) => ({
          blockIndex,
          block,
          score: scoreBlockForAsset(m.asset_name, block),
        }))
        .sort((a, b) => b.score - a.score);
      return {
        index,
        match: m,
        ranked,
        bestScore: ranked[0]?.score ?? 0,
      };
    })
    .sort((a, b) => b.bestScore - a.bestScore);

  const chosen = new Map<number, { block: CleanOcrBlock; score: number }>();
  const usedBlocks = new Set<number>();
  for (const row of candidateRows) {
    const pick = row.ranked.find((candidate) => candidate.score >= 0.34 && !usedBlocks.has(candidate.blockIndex));
    if (!pick) continue;
    usedBlocks.add(pick.blockIndex);
    chosen.set(row.index, { block: pick.block, score: pick.score });
  }

  let total = 0;
  const matches: DiagramAssetExtraction[] = [];
  for (const [index, m] of base.matches.entries()) {
    const chosenRow = chosen.get(index);
    const block = chosenRow?.block;
    const center = block?.center;
    if (block && center && chosenRow) {
      const { score } = chosenRow;
      const nx = (center.x / Math.max(width, 1)) * 2 - 1; // -1..1
      const ny = (center.y / Math.max(height, 1)) * 2 - 1; // -1..1 top->bottom
      const pos: Pos3 = {
        x: Number((nx * 12).toFixed(3)),
        y: 0,
        z: Number((ny * 8).toFixed(3)),
      };
      const c = Math.max(0.2, Math.min(0.97, Number(score.toFixed(3))));
      total += c;
      const xs = block.bbox.map((p) => Number(p?.[0] ?? 0));
      const ys = block.bbox.map((p) => Number(p?.[1] ?? 0));
      matches.push({
        ...m,
        matched_text: block.text,
        confidence: c,
        position: pos,
        bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
      });
      continue;
    }
    total += m.confidence;
    matches.push({ ...m, matched_text: null, bbox: null });
  }

  return {
    confidence_avg: matches.length ? Number((total / matches.length).toFixed(3)) : 0,
    matches,
  };
}


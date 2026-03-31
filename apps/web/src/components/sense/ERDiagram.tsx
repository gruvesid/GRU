'use client';

interface Column {
  name: string;
  data_type?: string;
  is_primary_key?: number;
  is_foreign_key?: number;
}

interface TableNode {
  id: string;
  name: string;
  displayName?: string;
  recordCount?: number;
  columns: Column[];
}

interface RelationshipEdge {
  id: string;
  fromTableId: string;
  fromColumnName: string;
  toTableId: string;
  toColumnName: string;
  confidence: number;
  source?: string;
}

interface Props {
  tables: TableNode[];
  relationships: RelationshipEdge[];
}

const TABLE_W = 190;
const TABLE_HEADER_H = 36;
const COL_H = 22;
const MAX_COLS_SHOWN = 6;
const GAP_X = 70;
const GAP_Y = 50;
const COLS_PER_ROW = 3;

export function ERDiagram({ tables, relationships }: Props) {
  if (!tables.length) {
    return (
      <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">
        No tables found. Run a sync to discover your schema.
      </div>
    );
  }

  const positioned = tables.map((t, i) => {
    const colsShown = Math.min(t.columns.length, MAX_COLS_SHOWN);
    const tableH = TABLE_HEADER_H + colsShown * COL_H + (t.columns.length > MAX_COLS_SHOWN ? COL_H : 0);
    const col = i % COLS_PER_ROW;
    const row = Math.floor(i / COLS_PER_ROW);
    return {
      ...t,
      x: col * (TABLE_W + GAP_X) + 20,
      y: row * (TABLE_HEADER_H + MAX_COLS_SHOWN * COL_H + COL_H + GAP_Y) + 20,
      h: tableH,
      colsShown,
    };
  });

  const tableMap = new Map(positioned.map((t) => [t.id, t]));
  const rows = Math.ceil(tables.length / COLS_PER_ROW);
  const totalH = rows * (TABLE_HEADER_H + MAX_COLS_SHOWN * COL_H + COL_H + GAP_Y) + 40;
  const totalW = Math.min(tables.length, COLS_PER_ROW) * (TABLE_W + GAP_X) + 40;

  return (
    <div className="overflow-auto rounded-xl border bg-muted/10">
      <svg width={totalW} height={totalH} style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>
        {/* Relationship lines */}
        {relationships.map((rel, i) => {
          const from = tableMap.get(rel.fromTableId);
          const to = tableMap.get(rel.toTableId);
          if (!from || !to) return null;
          if (from.id === to.id) return null; // skip self-referential for clarity

          const x1 = from.x + TABLE_W;
          const y1 = from.y + from.h / 2;
          const x2 = to.x;
          const y2 = to.y + to.h / 2;
          const mx = (x1 + x2) / 2;
          const isHighConf = rel.confidence >= 0.85;

          return (
            <g key={i}>
              <path
                d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                stroke={isHighConf ? '#10b981' : '#f59e0b'}
                strokeWidth={1.5}
                fill="none"
                strokeDasharray={rel.confidence < 0.8 ? '5,4' : undefined}
                opacity={0.75}
              />
              <circle cx={x2} cy={y2} r={3} fill={isHighConf ? '#10b981' : '#f59e0b'} />
              <title>{`${rel.fromColumnName} → ${rel.toColumnName} (confidence: ${Math.round(rel.confidence * 100)}%)`}</title>
            </g>
          );
        })}

        {/* Table nodes */}
        {positioned.map((table) => (
          <g key={table.id} transform={`translate(${table.x}, ${table.y})`}>
            {/* Header background */}
            <rect width={TABLE_W} height={TABLE_HEADER_H} rx={6} fill="#7c3aed" opacity={0.15} stroke="#7c3aed" strokeWidth={1} />
            <rect width={TABLE_W} height={TABLE_HEADER_H} rx={6} fill="none" stroke="#7c3aed" strokeWidth={1.5} opacity={0.5} />
            <text
              x={TABLE_W / 2}
              y={TABLE_HEADER_H / 2 + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#7c3aed"
              fontWeight="600"
              fontSize={11}
            >
              {(table.displayName ?? table.name).slice(0, 24)}
            </text>

            {/* Columns */}
            {table.columns.slice(0, MAX_COLS_SHOWN).map((col, j) => (
              <g key={col.name} transform={`translate(0, ${TABLE_HEADER_H + j * COL_H})`}>
                <rect
                  width={TABLE_W}
                  height={COL_H}
                  fill={col.is_primary_key ? '#fef3c7' : '#f9fafb'}
                  stroke="#e5e7eb"
                  strokeWidth={0.5}
                />
                {col.is_primary_key ? (
                  <text x={6} y={COL_H / 2} dominantBaseline="middle" fill="#d97706" fontSize={9} fontWeight="600">PK</text>
                ) : col.is_foreign_key ? (
                  <text x={6} y={COL_H / 2} dominantBaseline="middle" fill="#3b82f6" fontSize={9} fontWeight="600">FK</text>
                ) : null}
                <text
                  x={col.is_primary_key || col.is_foreign_key ? 24 : 8}
                  y={COL_H / 2}
                  dominantBaseline="middle"
                  fill="#374151"
                  fontSize={10}
                >
                  {col.name.slice(0, 20)}
                </text>
                <text
                  x={TABLE_W - 6}
                  y={COL_H / 2}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fill="#9ca3af"
                  fontSize={9}
                >
                  {(col.data_type ?? '').slice(0, 8)}
                </text>
              </g>
            ))}

            {/* "More columns" indicator */}
            {table.columns.length > MAX_COLS_SHOWN && (
              <g transform={`translate(0, ${TABLE_HEADER_H + MAX_COLS_SHOWN * COL_H})`}>
                <rect width={TABLE_W} height={COL_H} fill="#f3f4f6" stroke="#e5e7eb" strokeWidth={0.5} />
                <text
                  x={TABLE_W / 2}
                  y={COL_H / 2}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#6b7280"
                  fontSize={9}
                >
                  +{table.columns.length - MAX_COLS_SHOWN} more columns
                </text>
              </g>
            )}

            {/* Bottom record count */}
            {table.recordCount != null && (
              <text
                x={TABLE_W / 2}
                y={table.h + 14}
                textAnchor="middle"
                fill="#9ca3af"
                fontSize={9}
              >
                {(table.recordCount ?? 0).toLocaleString()} records
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

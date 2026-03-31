/**
 * Gruveon Sense — CSV Connector.
 * Parses CSV from a Buffer (multipart upload). No external dependencies.
 */
import { DiscoveredColumn, DiscoveredTable, ExtractionResult, SenseConnectorInterface, detectDataType } from '../connector-interface';

// ─── Simple CSV parser (handles quoted fields, commas inside quotes, \r\n) ────
function parseCSV(buffer: Buffer): Record<string, string>[] {
  const text = buffer.toString('utf-8').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = splitCSVLine(lines[0]);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitCSVLine(lines[i]);
    if (values.length === 0) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });
    rows.push(row);
  }
  return rows;
}

function splitCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

// Cast string values to appropriate JS types
function castValue(val: string): unknown {
  if (val === '' || val === 'null' || val === 'NULL') return null;
  if (val === 'true' || val === 'TRUE') return true;
  if (val === 'false' || val === 'FALSE') return false;
  if (/^-?\d+$/.test(val)) return parseInt(val, 10);
  if (/^-?\d+\.\d+$/.test(val)) return parseFloat(val);
  return val;
}

// ─── CSV Connector ────────────────────────────────────────────────────────────
export class CsvConnector implements SenseConnectorInterface {
  async discoverSchema(config: Record<string, unknown>): Promise<DiscoveredTable[]> {
    // For CSV, schema is discovered at upload time — config holds pre-discovered schema
    const schema = config.schema as DiscoveredTable | undefined;
    return schema ? [schema] : [];
  }

  async extractRecords(
    config: Record<string, unknown>,
    tableName: string,
    _options: { limit: number; cursor?: string }
  ): Promise<ExtractionResult> {
    const records = (config.records as Record<string, unknown>[]) ?? [];
    return { tableName, records, totalCount: records.length, hasMore: false };
  }
}

// ─── Process a CSV upload buffer ──────────────────────────────────────────────
export interface CsvUploadResult {
  table: DiscoveredTable;
  records: Record<string, unknown>[];
}

export function processCsvBuffer(buffer: Buffer, filename: string): CsvUploadResult {
  const rawRows = parseCSV(buffer);
  if (rawRows.length === 0) throw new Error('CSV file is empty or has no data rows');

  const headers = Object.keys(rawRows[0]);

  // Cast all values
  const rows: Record<string, unknown>[] = rawRows.map((r) => {
    const out: Record<string, unknown> = {};
    for (const h of headers) out[h] = castValue(r[h] ?? '');
    return out;
  });

  const pkCol = headers.find((h) => /^_?id$/i.test(h) || /^.*_id$/i.test(h));

  const columns: DiscoveredColumn[] = headers.map((col) => {
    const values = rows.slice(0, 100).map((r) => r[col]);
    const nonNull = values.filter((v) => v !== null && v !== '');
    return {
      name: col,
      dataType: detectDataType(nonNull),
      isNullable: values.some((v) => v === null || v === ''),
      isPrimaryKey: col === pkCol,
      sampleValues: nonNull.slice(0, 5),
    };
  });

  const dateColName = columns.find((c) => c.dataType === 'date')?.name;
  const tableName = filename
    .replace(/\.(csv|xlsx?|tsv)$/i, '')
    .replace(/[^a-z0-9_]/gi, '_')
    .toLowerCase();

  return {
    table: {
      name: tableName,
      displayName: filename.replace(/\.(csv|xlsx?|tsv)$/i, ''),
      rowCountEstimate: rows.length,
      primaryKeyCol: pkCol,
      dateCol: dateColName,
      columns,
    },
    records: rows,
  };
}

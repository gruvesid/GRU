/**
 * Gruveon Sense — Connector interface shared types.
 */

export type DataType = 'string' | 'number' | 'boolean' | 'date' | 'json' | 'unknown';

export interface DiscoveredColumn {
  name: string;
  displayName?: string;
  description?: string;
  dataType: DataType;
  isNullable: boolean;
  isPrimaryKey: boolean;
  isForeignKey?: boolean;
  sampleValues: unknown[];
}

export interface DiscoveredTable {
  name: string;
  displayName?: string;
  description?: string;
  rowCountEstimate?: number;
  primaryKeyCol?: string;
  dateCol?: string;
  columns: DiscoveredColumn[];
}

export interface ExtractionResult {
  tableName: string;
  records: Record<string, unknown>[];
  totalCount: number;
  cursor?: string;
  hasMore: boolean;
}

export interface SenseConnectorInterface {
  discoverSchema(config: Record<string, unknown>): Promise<DiscoveredTable[]>;
  extractRecords(
    config: Record<string, unknown>,
    tableName: string,
    options: { limit: number; cursor?: string }
  ): Promise<ExtractionResult>;
}

// Utility: detect data type from sample values
export function detectDataType(values: unknown[]): DataType {
  const sample = values.find((v) => v !== null && v !== undefined && v !== '');
  if (sample === undefined) return 'unknown';
  if (typeof sample === 'number') return 'number';
  if (typeof sample === 'boolean') return 'boolean';
  if (typeof sample === 'object') return 'json';
  if (typeof sample === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(sample)) return 'date';
    if (/^-?\d+(\.\d+)?$/.test(sample.trim())) return 'number';
    if (/^(true|false)$/i.test(sample.trim())) return 'boolean';
    return 'string';
  }
  return 'unknown';
}

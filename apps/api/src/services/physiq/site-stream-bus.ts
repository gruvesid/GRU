import { EventEmitter } from 'node:events';

const bus = new EventEmitter();
bus.setMaxListeners(200);

const channel = (siteId: string) => `physiq_site:${siteId}`;

export type PhysiqStreamPayload =
  | { type: 'connected'; site_id: string }
  | { type: 'ping'; ts: string }
  | {
      type: 'reading';
      site_id: string;
      written: number;
      asset_ids: string[];
    }
  | {
      type: 'anomaly';
      site_id: string;
      asset_id: string;
      anomaly_id?: string;
      severity?: string;
      anomaly_type?: string;
    }
  | {
      type: 'health_changed';
      site_id: string;
      asset_id: string;
      health_score: number;
      risk_bucket: string;
    }
  | {
      type: 'state_changed';
      site_id: string;
      asset_id: string;
      state: string;
    };

export function subscribePhysiqSite(siteId: string, handler: (msg: PhysiqStreamPayload) => void): () => void {
  bus.on(channel(siteId), handler);
  return () => bus.off(channel(siteId), handler);
}

export function publishPhysiqSite(siteId: string, msg: PhysiqStreamPayload): void {
  bus.emit(channel(siteId), msg);
}

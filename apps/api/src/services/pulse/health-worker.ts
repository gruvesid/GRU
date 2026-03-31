/**
 * Pulse Health Worker — compute and persist health scores.
 */
import { getProject } from './projects';
import { computeHealthScore, persistHealthScore, type HealthScore } from './health-engine';
import { cacheDelete, CacheNamespace } from '../cache';
import { emit, EventTypes } from '../events';
import { query } from '../database';
import { getUserById } from '../user';
import { sendNotificationEmail } from '../otp';
import { sendSlackAlert, sendTeamsAlert } from './webhook-notifier';

export interface HealthPayload {
  projectId: string;
  userId: string;
  forceAlert?: boolean;
}

async function getPreviousHealthScore(projectId: string): Promise<HealthScore | null> {
  try {
    const result = await query(
      `SELECT score FROM pulse_health_scores WHERE project_id = ? ORDER BY computed_at DESC LIMIT 1`,
      [projectId]
    );
    const row = result.rows[0] as { score: string } | undefined;
    return (row?.score as HealthScore) ?? null;
  } catch {
    return null;
  }
}

interface SignalSummary {
  escalation: number;
  risk: number;
  appreciation: number;
  recentEscalations: { subtype: string; raw_span: string | null; received_at: string }[];
  recentRisks: { subtype: string; raw_span: string | null; received_at: string }[];
  totalEmails: number;
  unansweredEmails: number;
}

async function fetchSignalSummary(projectId: string): Promise<SignalSummary> {
  try {
    const counts = await query(
      `SELECT signal_type, COUNT(*) as cnt FROM pulse_signals
       WHERE project_id = ? AND created_at > datetime('now', '-7 days')
       GROUP BY signal_type`,
      [projectId]
    );
    const byType: Record<string, number> = {};
    for (const r of counts.rows as { signal_type: string; cnt: number }[]) {
      byType[r.signal_type] = r.cnt;
    }

    const recent = await query(
      `SELECT s.signal_type, s.subtype, s.raw_span, e.received_at
       FROM pulse_signals s
       JOIN pulse_emails e ON s.email_id = e.id
       WHERE s.project_id = ? AND s.signal_type IN ('escalation','risk')
         AND e.received_at > datetime('now', '-7 days')
       ORDER BY e.received_at DESC LIMIT 6`,
      [projectId]
    );
    const rows = recent.rows as { signal_type: string; subtype: string; raw_span: string | null; received_at: string }[];

    const emailStats = await query(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN replied_at IS NULL AND received_at < datetime('now','-24 hours') THEN 1 ELSE 0 END) as unanswered
       FROM pulse_emails WHERE project_id = ? AND received_at > datetime('now', '-7 days')`,
      [projectId]
    );
    const estats = emailStats.rows[0] as { total: number; unanswered: number } | undefined;

    return {
      escalation: byType['escalation'] ?? 0,
      risk: byType['risk'] ?? 0,
      appreciation: byType['appreciation'] ?? 0,
      recentEscalations: rows.filter((r) => r.signal_type === 'escalation').slice(0, 3),
      recentRisks: rows.filter((r) => r.signal_type === 'risk').slice(0, 3),
      totalEmails: estats?.total ?? 0,
      unansweredEmails: estats?.unanswered ?? 0,
    };
  } catch {
    return { escalation: 0, risk: 0, appreciation: 0, recentEscalations: [], recentRisks: [], totalEmails: 0, unansweredEmails: 0 };
  }
}

function formatDate(ts: string) {
  try { return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ts; }
}

async function sendHealthAlert(
  userId: string,
  projectName: string,
  projectId: string,
  newScore: HealthScore,
  previousScore: HealthScore | null,
  scoreNumeric: number,
  factors: Record<string, number>,
  configAlertEmails?: string
): Promise<void> {
  try {
    const [user, signals] = await Promise.all([
      getUserById(userId) as Promise<{ email?: string; name?: string } | null>,
      fetchSignalSummary(projectId),
    ]);
    const ownerEmail = user?.email;

    const extra = configAlertEmails
      ? configAlertEmails.split(',').map((e) => e.trim()).filter(Boolean)
      : [];
    const recipients = Array.from(new Set([...(ownerEmail ? [ownerEmail] : []), ...extra]));
    if (recipients.length === 0) return;

    const isRed = newScore === 'red';
    const prevLabel = previousScore ? previousScore.charAt(0).toUpperCase() + previousScore.slice(1) : 'Unknown';
    const alertColor = isRed ? '#ef4444' : '#f59e0b';
    const alertColorLight = isRed ? '#fef2f2' : '#fffbeb';
    const alertColorDark = isRed ? '#991b1b' : '#92400e';
    const scoreLabel = isRed ? 'At Risk' : 'Needs Attention';
    const scoreBadge = isRed ? 'RED' : 'AMBER';
    const emoji = isRed ? '🔴' : '🟡';
    const appUrl = process.env.APP_URL || 'http://localhost:3001';
    const projectUrl = `${appUrl}/pulse/projects/${projectId}`;
    const dashboardUrl = `${appUrl}/pulse/projects/${projectId}/dashboards`;
    const signalsUrl = `${appUrl}/pulse/projects/${projectId}?tab=signals`;
    const now = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    // ── Factor bars (using correct HealthFactors keys) ──────────────────────
    // All bars show "health" (higher = better). Colours auto from value.
    const healthPct = (raw: number, invert: boolean): number => {
      const v = invert ? 1 - Math.min(1, Math.max(0, raw)) : Math.min(1, Math.max(0, raw));
      return Math.round(v * 100);
    };
    const sentimentPct = (): number => {
      // sentiment is -1..1; map to 0..100 where 100 = very positive
      const norm = (Math.min(1, Math.max(-1, factors.sentiment ?? 0)) + 1) / 2;
      return Math.round(norm * 100);
    };
    const barColor = (pct: number): string =>
      pct >= 65 ? '#22c55e' : pct >= 40 ? '#f59e0b' : '#ef4444';

    const factorRows = [
      { label: 'Escalation control', pct: healthPct(factors.escalation ?? 0, true) },
      { label: 'Sentiment', pct: sentimentPct() },
      { label: 'Delay exposure', pct: healthPct(factors.delay ?? 0, true) },
      { label: 'Budget risk', pct: healthPct(factors.budgetRisk ?? 0, true) },
      { label: 'Appreciation', pct: healthPct(factors.appreciation ?? 0, false) },
    ];

    // Pure-table factor bars — pixel widths (% widths fail in email when parent has no fixed px width)
    // Track width = 600px email - 56px body padding - 32px card padding - 150px label - 52px pct col - 32px cell gaps ≈ 278px
    const TRACK_PX = 278;
    const factorBarsHtml = factorRows.map(({ label, pct: fp }, i) => {
      const col = barColor(fp);
      const isLast = i === factorRows.length - 1;
      const borderBottom = isLast ? '' : 'border-bottom:1px solid #f3f4f6;';
      const filledPx = Math.max(4, Math.round(fp * TRACK_PX / 100));  // min 4px so bar is always visible
      const emptyPx  = TRACK_PX - filledPx;
      return `
        <tr>
          <td style="padding:12px 16px;${borderBottom}width:150px;white-space:nowrap;" valign="middle">
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#374151;">${label}</span>
          </td>
          <td style="padding:12px 8px;${borderBottom}" valign="middle">
            <table border="0" cellpadding="0" cellspacing="0" width="${TRACK_PX}" height="8" style="border-radius:4px;overflow:hidden;">
              <tr>
                <td bgcolor="${col}" width="${filledPx}" height="8" style="background-color:${col};height:8px;font-size:0;line-height:0;border-radius:4px 0 0 4px;">&nbsp;</td>
                ${emptyPx > 0 ? `<td bgcolor="#e5e7eb" width="${emptyPx}" height="8" style="background-color:#e5e7eb;height:8px;font-size:0;line-height:0;">&nbsp;</td>` : ''}
              </tr>
            </table>
          </td>
          <td style="padding:12px 16px;${borderBottom}width:42px;text-align:right;white-space:nowrap;" valign="middle">
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;color:${col};">${fp}%</span>
          </td>
        </tr>`;
    }).join('');

    // ── Recent signal rows ──────────────────────────────────────────────────
    const signalRowsHtml = (
      label: string,
      color: string,
      items: { subtype: string; raw_span: string | null; received_at: string }[]
    ): string => {
      if (!items.length) return '';
      return `
        <tr><td colspan="2" style="padding:10px 0 4px 0;">
          <span style="font-size:11px;font-weight:700;color:${color};text-transform:uppercase;letter-spacing:0.06em;">${label}</span>
        </td></tr>
        ${items.map((s) => `
        <tr style="border-bottom:1px solid #f0f0f0;">
          <td style="padding:6px 10px 6px 0;vertical-align:top;width:120px;">
            <span style="display:inline-block;background:${color}18;color:${color};border-radius:4px;padding:3px 8px;font-size:11px;font-weight:600;white-space:nowrap;">${s.subtype.replace(/_/g, ' ')}</span>
            <div style="font-size:10px;color:#a1a1aa;margin-top:3px;">${formatDate(s.received_at)}</div>
          </td>
          <td style="padding:6px 0;font-size:12px;color:#52525b;font-style:italic;vertical-align:top;">
            ${s.raw_span ? `"${s.raw_span.slice(0, 110)}${s.raw_span.length > 110 ? '…' : ''}"` : '<span style="color:#a1a1aa;">No excerpt available</span>'}
          </td>
        </tr>`).join('')}`;
    };

    const hasSignals = signals.escalation > 0 || signals.risk > 0 ||
      signals.recentEscalations.length > 0 || signals.recentRisks.length > 0;

    // ── Score badge — pure HTML (SVG not supported in Gmail/Outlook) ────────
    const pct = Math.round(scoreNumeric);

    // Colours — dark header, white body (matches approved screenshot style)
    const hdrBg   = '#111827';   // near-black header + footer
    const outerBg = '#f4f4f5';   // light grey outer wrapper

    const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Gruveon Pulse Alert</title></head>
<body style="margin:0;padding:0;background-color:${outerBg};">
<!--[if mso]><center><table width="600"><tr><td><![endif]-->
<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" bgcolor="${outerBg}" style="background-color:${outerBg};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="600" style="max-width:600px;width:100%;">

  <!-- ══ HEADER ══ -->
  <tr>
    <td bgcolor="${hdrBg}" style="background-color:${hdrBg};border-radius:12px 12px 0 0;padding:20px 28px;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <td valign="middle">
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:bold;color:#ffffff;">Gruveon</span>
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;color:#a3e635;text-transform:uppercase;letter-spacing:3px;padding-left:8px;">Pulse</span>
          </td>
          <td align="right" valign="middle">
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;">${now}</span>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- ══ ALERT BANNER (left-border style matching screenshot) ══ -->
  <tr>
    <td bgcolor="#ffffff" style="background-color:#ffffff;padding:20px 28px 0;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <!-- Left amber border -->
          <td bgcolor="${alertColor}" style="background-color:${alertColor};width:4px;border-radius:3px;">&nbsp;</td>
          <td bgcolor="${isRed ? '#fef2f2' : '#fffbeb'}" style="background-color:${isRed ? '#fef2f2' : '#fffbeb'};padding:14px 16px;">
            <p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;color:${alertColor};text-transform:uppercase;letter-spacing:1.5px;">${emoji} Health Alert</p>
            <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#1a1a1a;">Project health is now ${scoreBadge} &mdash; ${scoreLabel}</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- ══ PROJECT NAME + SCORE BADGE ══ -->
  <tr>
    <td bgcolor="#ffffff" style="background-color:#ffffff;padding:20px 28px 0;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <td valign="middle">
            <p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:bold;color:#111827;">${projectName}</p>
            <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#6b7280;">
              Score changed: <strong style="color:#374151;">${prevLabel}</strong>
              &nbsp;&rarr;&nbsp;
              <strong style="color:${alertColor};">${scoreBadge} &mdash; ${scoreLabel}</strong>
            </p>
          </td>
          <!-- Score circle (bgcolor-only, no SVG) -->
          <td align="right" valign="middle" style="padding-left:16px;white-space:nowrap;">
            <table border="0" cellpadding="0" cellspacing="0">
              <tr>
                <td bgcolor="${alertColor}" style="background-color:${alertColor};border-radius:50%;width:56px;height:56px;text-align:center;" width="56" height="56">
                  <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:bold;color:#ffffff;line-height:56px;">${pct}</p>
                </td>
              </tr>
              <tr>
                <td align="center">
                  <p style="margin:3px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#9ca3af;">/ 100</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- ══ SIGNAL STAT CARDS ══ -->
  <tr>
    <td bgcolor="#ffffff" style="background-color:#ffffff;padding:20px 28px 0;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <td width="33%" valign="top" style="padding-right:8px;">
            <table border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr><td bgcolor="#fef2f2" style="background-color:#fef2f2;border-radius:8px;padding:14px 8px;text-align:center;">
                <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:28px;font-weight:bold;color:#ef4444;line-height:1;">${signals.escalation}</p>
                <p style="margin:5px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;color:#991b1b;text-transform:uppercase;letter-spacing:1px;">Escalations</p>
                <p style="margin:2px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#fca5a5;">last 7 days</p>
              </td></tr>
            </table>
          </td>
          <td width="33%" valign="top" style="padding-right:8px;">
            <table border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr><td bgcolor="#fffbeb" style="background-color:#fffbeb;border-radius:8px;padding:14px 8px;text-align:center;">
                <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:28px;font-weight:bold;color:#f59e0b;line-height:1;">${signals.risk}</p>
                <p style="margin:5px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;color:#92400e;text-transform:uppercase;letter-spacing:1px;">Risks</p>
                <p style="margin:2px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#fcd34d;">last 7 days</p>
              </td></tr>
            </table>
          </td>
          <td width="33%" valign="top">
            <table border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr><td bgcolor="#f0fdf4" style="background-color:#f0fdf4;border-radius:8px;padding:14px 8px;text-align:center;">
                <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:28px;font-weight:bold;color:#22c55e;line-height:1;">${signals.appreciation}</p>
                <p style="margin:5px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;color:#166534;text-transform:uppercase;letter-spacing:1px;">Positive</p>
                <p style="margin:2px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#86efac;">signals</p>
              </td></tr>
            </table>
          </td>
        </tr>
        <!-- Email stats row -->
        <tr>
          <td colspan="2" valign="top" style="padding-top:8px;padding-right:8px;">
            <table border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr><td bgcolor="#f8fafc" style="background-color:#f8fafc;border-radius:8px;padding:10px 14px;">
                <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#374151;">&#128231;&nbsp;<strong>${signals.totalEmails}</strong> emails this week</p>
              </td></tr>
            </table>
          </td>
          <td valign="top" style="padding-top:8px;">
            <table border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr><td bgcolor="${signals.unansweredEmails > 0 ? '#fff7ed' : '#f8fafc'}" style="background-color:${signals.unansweredEmails > 0 ? '#fff7ed' : '#f8fafc'};border-radius:8px;padding:10px 14px;text-align:center;">
                <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:${signals.unansweredEmails > 0 ? '#c2410c' : '#6b7280'};">&#8987;&nbsp;<strong>${signals.unansweredEmails}</strong> unanswered</p>
              </td></tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  ${hasSignals ? `
  <!-- ══ RECENT SIGNALS ══ -->
  <tr>
    <td bgcolor="#ffffff" style="background-color:#ffffff;padding:20px 28px 0;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e5e7eb;border-radius:8px;">
        <tr>
          <td bgcolor="#f9fafb" style="background-color:#f9fafb;border-radius:8px 8px 0 0;padding:12px 16px;border-bottom:1px solid #e5e7eb;">
            <table border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr>
                <td><span style="font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;color:#111827;">Recent Signals</span></td>
                <td align="right"><a href="${signalsUrl}" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#6366f1;text-decoration:none;font-weight:bold;">View all &rarr;</a></td>
              </tr>
            </table>
          </td>
        </tr>
        ${signals.recentEscalations.length > 0 ? `
        <tr>
          <td style="padding:10px 16px 4px;">
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;color:#ef4444;text-transform:uppercase;letter-spacing:1.5px;">Escalations</span>
          </td>
        </tr>
        ${signals.recentEscalations.map(s => `
        <tr>
          <td style="padding:4px 16px 4px;">
            <table border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr>
                <td width="110" valign="top">
                  <span style="font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;color:#ef4444;">${s.subtype.replace(/_/g, ' ')}</span>
                  <br/><span style="font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#9ca3af;">${formatDate(s.received_at)}</span>
                </td>
                <td valign="top" style="padding-left:8px;">
                  <span style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#4b5563;font-style:italic;">${s.raw_span ? `&ldquo;${s.raw_span.slice(0, 90)}${s.raw_span.length > 90 ? '&hellip;' : ''}&rdquo;` : '&mdash;'}</span>
                </td>
              </tr>
            </table>
          </td>
        </tr>`).join('')}` : ''}
        ${signals.recentRisks.length > 0 ? `
        <tr>
          <td style="padding:8px 16px 4px;">
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;color:#f59e0b;text-transform:uppercase;letter-spacing:1.5px;">Risks</span>
          </td>
        </tr>
        ${signals.recentRisks.map(s => `
        <tr>
          <td style="padding:4px 16px 4px;">
            <table border="0" cellpadding="0" cellspacing="0" width="100%">
              <tr>
                <td width="110" valign="top">
                  <span style="font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;color:#f59e0b;">${s.subtype.replace(/_/g, ' ')}</span>
                  <br/><span style="font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#9ca3af;">${formatDate(s.received_at)}</span>
                </td>
                <td valign="top" style="padding-left:8px;">
                  <span style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#4b5563;font-style:italic;">${s.raw_span ? `&ldquo;${s.raw_span.slice(0, 90)}${s.raw_span.length > 90 ? '&hellip;' : ''}&rdquo;` : '&mdash;'}</span>
                </td>
              </tr>
            </table>
          </td>
        </tr>`).join('')}` : ''}
        <tr><td style="height:8px;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>` : ''}

  <!-- ══ HEALTH SCORE FACTORS ══ -->
  <tr>
    <td bgcolor="#ffffff" style="background-color:#ffffff;padding:20px 28px 0;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e5e7eb;border-radius:8px;">
        <tr>
          <td bgcolor="#f9fafb" style="background-color:#f9fafb;border-radius:8px 8px 0 0;padding:12px 16px;border-bottom:1px solid #e5e7eb;">
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;color:#111827;">Health Score Factors</span>
            <span style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#9ca3af;padding-left:8px;">Higher % = healthier</span>
          </td>
        </tr>
        ${factorBarsHtml}
      </table>
    </td>
  </tr>

  <!-- ══ CTA BUTTONS ══ -->
  <tr>
    <td bgcolor="#ffffff" style="background-color:#ffffff;padding:24px 28px 28px;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <td style="padding-right:8px;">
            <a href="${projectUrl}" style="display:block;background-color:${alertColor};color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-align:center;text-decoration:none;padding:13px 0;border-radius:8px;">View Project &rarr;</a>
          </td>
          <td style="padding-right:8px;">
            <a href="${dashboardUrl}" style="display:block;background-color:${hdrBg};color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-align:center;text-decoration:none;padding:13px 0;border-radius:8px;">Dashboard</a>
          </td>
          <td>
            <a href="${signalsUrl}" style="display:block;background-color:#ffffff;color:#374151;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-align:center;text-decoration:none;padding:13px 0;border-radius:8px;border:1px solid #d1d5db;">View Signals</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- ══ FOOTER ══ -->
  <tr>
    <td bgcolor="#f9fafb" style="background-color:#f9fafb;border-radius:0 0 12px 12px;border-top:1px solid #e5e7eb;padding:14px 28px;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <td><span style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#9ca3af;">Gruveon Pulse &mdash; AI-powered email relationship health monitoring</span></td>
          <td align="right">
            <a href="${projectUrl}/settings" style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#9ca3af;text-decoration:none;">Manage alerts</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

</table>
</td></tr>
</table>
<!--[if mso]></td></tr></table></center><![endif]-->
</body></html>`;

    const subject = `${emoji} Pulse Alert: "${projectName}" is now ${scoreBadge} · ${Math.round(scoreNumeric)}/100`;
    await Promise.all(recipients.map((r) => sendNotificationEmail(r, subject, html)));
  } catch (e) {
    console.error('[pulse/health-worker] Failed to send health alert email:', (e as Error).message);
  }
}

export async function runHealthComputation(payload: HealthPayload): Promise<ReturnType<typeof computeHealthScore> extends Promise<infer T> ? T : never> {
  const { projectId, userId, forceAlert = false } = payload;
  const project = await getProject(projectId, userId);
  if (!project) {
    throw new Error(`Project not found: ${projectId}`);
  }
  // config is flat: { escalation_amber_threshold, escalation_red_threshold, health_window_days, ... }
  const config = project.config as Record<string, unknown> | undefined;

  // Read previous score BEFORE persisting the new one
  const previousScore = forceAlert ? null : await getPreviousHealthScore(projectId);
  const result = await computeHealthScore(projectId, userId, config as any);
  await persistHealthScore(projectId, userId, result);
  cacheDelete(CacheNamespace.PULSE, `health:${projectId}`).catch(() => {});
  cacheDelete(CacheNamespace.PULSE, `health-full:${projectId}`).catch(() => {});
  emit({
    type: EventTypes.PULSE_HEALTH_CHANGED,
    source_app: 'pulse',
    org_id: project.orgId ?? '',
    user_id: userId,
    payload: { projectId, projectName: project.name, score: result.score, scoreNumeric: result.scoreNumeric, factors: result.factors },
  }).catch(() => {});

  console.log(`[pulse/health] "${project.name}" score: ${previousScore ?? 'none'} → ${result.score} (${result.scoreNumeric.toFixed(1)}) forceAlert=${forceAlert}`);

  // ── Notification trigger logic ────────────────────────────────────────────
  // notificationTrigger controls WHEN to fire (regardless of channel).
  // Per-channel enables (notify_email_enabled etc.) control HOW to fire.
  // forceAlert=true (user clicked Sync button) uses previousScore=null, so
  // transitions are computed as if it's the first run — degradation always fires.
  const notificationTrigger = (config?.notification_trigger as string) ?? 'on_degradation';
  const notifyEmailEnabled = config?.notify_email_enabled !== false;
  const notifySlackEnabled = config?.notify_slack_enabled !== false;
  const notifyTeamsEnabled = config?.notify_teams_enabled !== false;

  const isAmberOrRed = result.score === 'amber' || result.score === 'red';
  // Degradation: score got worse (null = first run, treat as degradation if not green)
  const wentWorse =
    (previousScore === null && isAmberOrRed) ||
    (previousScore === 'green' && isAmberOrRed) ||
    (previousScore === 'amber' && result.score === 'red');
  // Improvement: score got better
  const wentBetter =
    (previousScore === 'red' && (result.score === 'amber' || result.score === 'green')) ||
    (previousScore === 'amber' && result.score === 'green');
  const statusChanged = wentWorse || wentBetter;

  let shouldAlert: boolean;
  switch (notificationTrigger) {
    case 'always':           shouldAlert = isAmberOrRed; break;
    case 'on_status_change': shouldAlert = statusChanged; break;
    case 'on_degradation':   shouldAlert = wentWorse; break;
    case 'on_red_only':      shouldAlert = result.score === 'red'; break;
    case 'never':            shouldAlert = false; break;
    default:                 shouldAlert = wentWorse;
  }

  console.log(`[pulse/health] trigger=${notificationTrigger} wentWorse=${wentWorse} wentBetter=${wentBetter} statusChanged=${statusChanged} shouldAlert=${shouldAlert}`);

  if (shouldAlert) {
    const alertEmails = config?.alert_emails as string | undefined;
    const slackUrl = config?.slack_webhook_url as string | undefined;
    const teamsUrl = config?.teams_webhook_url as string | undefined;
    const orbitWorkflowIds = config?.orbit_workflow_ids as string | undefined;
    const appUrl = process.env.APP_URL || 'http://localhost:3001';

    console.log(`[pulse/health] Sending alert for "${project.name}" (${result.score.toUpperCase()}) email=${notifyEmailEnabled} slack=${notifySlackEnabled} teams=${notifyTeamsEnabled}`);

    if (notifyEmailEnabled) {
      sendHealthAlert(userId, project.name, projectId, result.score, previousScore, result.scoreNumeric, result.factors as Record<string, number>, alertEmails).catch((e) => {
        console.error('[pulse/health] Alert email failed:', (e as Error).message);
      });
    }

    const webhookPayload = {
      projectName: project.name,
      projectId,
      newScore: result.score,
      previousScore,
      scoreNumeric: result.scoreNumeric,
      appUrl,
    };
    if (notifySlackEnabled && slackUrl) {
      sendSlackAlert(slackUrl, webhookPayload).catch((e) => {
        console.error('[pulse/health] Slack alert failed:', (e as Error).message);
      });
    }
    if (notifyTeamsEnabled && teamsUrl) {
      sendTeamsAlert(teamsUrl, webhookPayload).catch((e) => {
        console.error('[pulse/health] Teams alert failed:', (e as Error).message);
      });
    }

    // Trigger Orbit workflows if configured (only on RED)
    if (result.score === 'red' && orbitWorkflowIds) {
      const ids = orbitWorkflowIds.split(',').map((s) => s.trim()).filter(Boolean);
      for (const wfId of ids) {
        fetch(`${process.env.API_URL || 'http://localhost:4001'}/v1/workflows/${wfId}/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Internal-Token': process.env.INTERNAL_TOKEN || '' },
          body: JSON.stringify({
            input: { trigger: 'pulse_red_alert', projectId, projectName: project.name, previousScore, score: result.score, scoreNumeric: result.scoreNumeric },
          }),
        }).catch(() => {});
      }
    }
  } else {
    console.log(`[pulse/health] No alert needed for "${project.name}" (${previousScore} → ${result.score}, no transition)`);
  }

  return result as any;
}

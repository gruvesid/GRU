import { query } from '../database';

export async function tryAnswerPulseAggregate(projectId: string, question: string): Promise<{ answered: boolean; answer?: string; sqlResult?: unknown; sources?: unknown[] }> {
  const qn = question.trim().toLowerCase();
  if (!/\b(how many|count|total|number of|avg|average)\b/.test(qn)) return { answered: false };

  if (/\b(escalation|escalations)\b/.test(qn)) {
    const r = await query(
      `SELECT COUNT(DISTINCT email_id) as value
       FROM pulse_signals
       WHERE project_id = ? AND signal_type = 'escalation' AND COALESCE(closing_only,0) = 0`,
      [projectId]
    );
    const value = Number((r.rows as any[])[0]?.value ?? 0);
    return { answered: true, answer: `There are ${value} escalation email(s) in this project.`, sqlResult: r.rows, sources: [{ source: 'pulse_signals' }] };
  }
  if (/\b(risk|risks)\b/.test(qn)) {
    const r = await query(
      `SELECT COUNT(DISTINCT email_id) as value
       FROM pulse_signals
       WHERE project_id = ? AND signal_type = 'risk' AND COALESCE(closing_only,0) = 0`,
      [projectId]
    );
    const value = Number((r.rows as any[])[0]?.value ?? 0);
    return { answered: true, answer: `There are ${value} risk email(s) in this project.`, sqlResult: r.rows, sources: [{ source: 'pulse_signals' }] };
  }
  if (/\b(appreciation|positive)\b/.test(qn)) {
    const r = await query(
      `SELECT COUNT(DISTINCT email_id) as value
       FROM pulse_signals
       WHERE project_id = ? AND signal_type = 'appreciation' AND COALESCE(closing_only,0) = 0`,
      [projectId]
    );
    const value = Number((r.rows as any[])[0]?.value ?? 0);
    return { answered: true, answer: `There are ${value} appreciation email(s) in this project.`, sqlResult: r.rows, sources: [{ source: 'pulse_signals' }] };
  }
  if (/\b(email|emails)\b/.test(qn)) {
    const r = await query(`SELECT COUNT(*) as value FROM pulse_emails WHERE project_id = ?`, [projectId]);
    const value = Number((r.rows as any[])[0]?.value ?? 0);
    return { answered: true, answer: `There are ${value} email(s) in this project.`, sqlResult: r.rows, sources: [{ source: 'pulse_emails' }] };
  }
  if (/\b(sentiment)\b/.test(qn) && /\b(avg|average)\b/.test(qn)) {
    const r = await query(`SELECT AVG(score) as value FROM pulse_sentiments WHERE project_id = ?`, [projectId]);
    const value = Number((r.rows as any[])[0]?.value ?? 0);
    return { answered: true, answer: `The average sentiment score is ${value.toFixed(3)}.`, sqlResult: r.rows, sources: [{ source: 'pulse_sentiments' }] };
  }

  return { answered: false };
}


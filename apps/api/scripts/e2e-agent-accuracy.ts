import { query } from '../src/services/database';
import { tryAnswerSenseAggregate } from '../src/services/sense/chat-aggregate';
import { tryAnswerPulseAggregate } from '../src/services/pulse/chat-aggregate';

function extractFirstNumber(input: string): number | null {
  const m = input.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

async function runSense(projectId: string) {
  const cases = [
    {
      q: 'How many employees are there?',
      expected: async () => Number(((await query(`SELECT COUNT(*) as n FROM sense_records WHERE table_id=(SELECT id FROM sense_tables WHERE project_id=? AND name='employees' LIMIT 1)`, [projectId])).rows[0] as any)?.n ?? 0),
    },
    {
      q: 'How many departments are there?',
      expected: async () => Number(((await query(`SELECT COUNT(*) as n FROM sense_records WHERE table_id=(SELECT id FROM sense_tables WHERE project_id=? AND name='departments' LIMIT 1)`, [projectId])).rows[0] as any)?.n ?? 0),
    },
    {
      q: 'How many employees works at Pune location?',
      expected: async () => Number(((await query(
        `SELECT COUNT(*) as n
         FROM sense_records
         WHERE table_id=(SELECT id FROM sense_tables WHERE project_id=? AND name='employees' LIMIT 1)
           AND lower(trim(CAST(json_extract(data, '$.city') AS TEXT))) = lower(trim('Pune'))`,
        [projectId]
      )).rows[0] as any)?.n ?? 0),
    },
    {
      q: 'team size of Payroll',
      expected: async () => Number(((await query(
        `SELECT COUNT(DISTINCT r.id) as n
         FROM sense_records r, json_each(json_extract(r.data, '$.groups')) je
         WHERE r.table_id=(SELECT id FROM sense_tables WHERE project_id=? AND name='employees' LIMIT 1)
           AND (
             lower(trim(CAST(json_extract(je.value, '$.title') AS TEXT))) = lower(trim('Payroll'))
             OR lower(trim(CAST(json_extract(je.value, '$.name') AS TEXT))) = lower(trim('Payroll'))
           )`,
        [projectId]
      )).rows[0] as any)?.n ?? 0),
    },
  ];

  const results: any[] = [];
  for (const c of cases) {
    const exp = await c.expected();
    const got = await tryAnswerSenseAggregate(projectId, c.q);
    const predicted = extractFirstNumber(got.answer || '');
    results.push({
      question: c.q,
      expected: exp,
      predicted,
      pass: predicted === exp,
      answer: got.answer || '',
    });
  }
  return results;
}

async function runPulse(projectId: string) {
  const cases = [
    {
      q: 'How many emails are in this project?',
      expected: async () => Number(((await query(`SELECT COUNT(*) as n FROM pulse_emails WHERE project_id = ?`, [projectId])).rows[0] as any)?.n ?? 0),
    },
    {
      q: 'How many escalations are there?',
      expected: async () => Number(((await query(`SELECT COUNT(DISTINCT email_id) as n FROM pulse_signals WHERE project_id = ? AND signal_type = 'escalation' AND COALESCE(closing_only,0)=0`, [projectId])).rows[0] as any)?.n ?? 0),
    },
    {
      q: 'How many risk emails?',
      expected: async () => Number(((await query(`SELECT COUNT(DISTINCT email_id) as n FROM pulse_signals WHERE project_id = ? AND signal_type = 'risk' AND COALESCE(closing_only,0)=0`, [projectId])).rows[0] as any)?.n ?? 0),
    },
    {
      q: 'How many appreciation emails?',
      expected: async () => Number(((await query(`SELECT COUNT(DISTINCT email_id) as n FROM pulse_signals WHERE project_id = ? AND signal_type = 'appreciation' AND COALESCE(closing_only,0)=0`, [projectId])).rows[0] as any)?.n ?? 0),
    },
  ];

  const results: any[] = [];
  for (const c of cases) {
    const exp = await c.expected();
    const got = await tryAnswerPulseAggregate(projectId, c.q);
    const predicted = extractFirstNumber(got.answer || '');
    results.push({
      question: c.q,
      expected: exp,
      predicted,
      pass: predicted === exp,
      answer: got.answer || '',
    });
  }
  return results;
}

async function main() {
  const senseProj = (await query(`SELECT id, name FROM sense_projects ORDER BY created_at DESC LIMIT 1`, [])).rows[0] as any;
  const pulseProj = (await query(`SELECT id, name FROM pulse_projects ORDER BY created_at DESC LIMIT 1`, [])).rows[0] as any;

  if (!senseProj || !pulseProj) {
    console.log(JSON.stringify({ ok: false, error: 'Missing sense or pulse project for evaluation' }, null, 2));
    return;
  }

  const sense = await runSense(String(senseProj.id));
  const pulse = await runPulse(String(pulseProj.id));
  const all = [...sense, ...pulse];
  const passed = all.filter((r) => r.pass).length;
  const total = all.length;

  console.log(JSON.stringify({
    ok: true,
    sense_project: { id: senseProj.id, name: senseProj.name },
    pulse_project: { id: pulseProj.id, name: pulseProj.name },
    totals: { passed, total, accuracy_percent: Number(((passed / Math.max(total, 1)) * 100).toFixed(2)) },
    sense_results: sense,
    pulse_results: pulse,
  }, null, 2));
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: e?.message || String(e) }, null, 2));
  process.exit(1);
});


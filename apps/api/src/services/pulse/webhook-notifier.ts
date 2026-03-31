/**
 * Pulse Webhook Notifier — send Slack and Teams alerts on health transitions.
 */

export interface WebhookAlertPayload {
  projectName: string;
  projectId: string;
  newScore: string;
  previousScore: string | null;
  scoreNumeric: number;
  appUrl: string;
}

/** Send a Slack Block Kit message to the configured webhook URL. */
export async function sendSlackAlert(webhookUrl: string, payload: WebhookAlertPayload): Promise<void> {
  const { projectName, projectId, newScore, previousScore, scoreNumeric, appUrl } = payload;
  const isRed = newScore === 'red';
  const emoji = isRed ? '🔴' : '🟡';
  const scoreLabel = isRed ? 'RED — At Risk' : 'AMBER — Needs Attention';
  const prevLabel = previousScore
    ? previousScore.charAt(0).toUpperCase() + previousScore.slice(1)
    : 'Unknown';
  const projectUrl = `${appUrl}/pulse/projects/${projectId}`;
  const dashboardUrl = `${appUrl}/pulse/projects/${projectId}/dashboards`;

  const body = {
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: `${emoji} Pulse Health Alert`, emoji: true },
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Project*\n${projectName}` },
          { type: 'mrkdwn', text: `*Health Score*\n${Math.round(scoreNumeric)} / 100` },
          { type: 'mrkdwn', text: `*Previous Status*\n${prevLabel}` },
          { type: 'mrkdwn', text: `*Current Status*\n${scoreLabel}` },
        ],
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: isRed
            ? `⚠️ *${projectName}* has reached *RED* status. Immediate action is required.`
            : `⚠️ *${projectName}* has moved to *AMBER* status. Review recommended.`,
        },
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'View Project', emoji: true },
            url: projectUrl,
            style: isRed ? 'danger' : 'primary',
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: 'Dashboard Report', emoji: true },
            url: dashboardUrl,
          },
        ],
      },
      { type: 'divider' },
      {
        type: 'context',
        elements: [{ type: 'mrkdwn', text: 'Gruveon Pulse — AI-powered email relationship health monitoring' }],
      },
    ],
  };

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Slack webhook responded ${res.status}`);
  }
}

/** Send a Microsoft Teams MessageCard to the configured webhook URL. */
export async function sendTeamsAlert(webhookUrl: string, payload: WebhookAlertPayload): Promise<void> {
  const { projectName, projectId, newScore, previousScore, scoreNumeric, appUrl } = payload;
  const isRed = newScore === 'red';
  const emoji = isRed ? '🔴' : '🟡';
  const scoreLabel = isRed ? 'RED — At Risk' : 'AMBER — Needs Attention';
  const themeColor = isRed ? 'EF4444' : 'F59E0B';
  const prevLabel = previousScore
    ? previousScore.charAt(0).toUpperCase() + previousScore.slice(1)
    : 'Unknown';
  const projectUrl = `${appUrl}/pulse/projects/${projectId}`;
  const dashboardUrl = `${appUrl}/pulse/projects/${projectId}/dashboards`;

  const body = {
    '@type': 'MessageCard',
    '@context': 'http://schema.org/extensions',
    themeColor,
    summary: `Pulse Health Alert — ${projectName} is ${scoreLabel}`,
    sections: [
      {
        activityTitle: `${emoji} Pulse Health Alert`,
        activitySubtitle: `Project: **${projectName}**`,
        activityText: isRed
          ? `Health has changed from **${prevLabel}** to **Red** (${Math.round(scoreNumeric)}/100). Immediate attention required.`
          : `Health has changed from **${prevLabel}** to **Amber** (${Math.round(scoreNumeric)}/100). Review recommended.`,
        facts: [
          { name: 'Status', value: scoreLabel },
          { name: 'Health Score', value: `${Math.round(scoreNumeric)} / 100` },
          { name: 'Previous Status', value: prevLabel },
        ],
        markdown: true,
      },
    ],
    potentialAction: [
      {
        '@type': 'OpenUri',
        name: 'View Project →',
        targets: [{ os: 'default', uri: projectUrl }],
      },
      {
        '@type': 'OpenUri',
        name: 'Dashboard Report →',
        targets: [{ os: 'default', uri: dashboardUrl }],
      },
    ],
  };

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Teams webhook responded ${res.status}`);
  }
}

export type ChatPreset = { icon: string; label: string; q: string };
export type ChatQuickChip = { label: string; q: string };

// Matches the "AI Chat" preset categories shown in Pulse.
// Used for Sense Orbit/Keka agent so the UI + question types stay consistent.
export const ORBIT_AGENT_PRESETS: ChatPreset[] = [
  { icon: '🔴', label: 'What is the current health score and why?', q: 'What is the current workforce / employee health score and what are the main reasons for it?' },
  { icon: '⚠️', label: 'Who has been escalating recently?', q: 'Which employees or teams have been escalating recently, and what are they escalating about?' },
  { icon: '💰', label: 'Any budget or delay risks?', q: 'Are there any budget risks or process delays indicated in recent Keka data (tickets, events, feedback, or related records)?' },
  { icon: '📊', label: 'What is the overall sentiment trend?', q: 'What is the overall sentiment / tone trend in this Keka dataset? Is it improving or getting worse?' },
  { icon: '✅', label: 'Any positive feedback recently?', q: 'Has there been any positive feedback or appreciation from employees or teams recently?' },
];

export const ORBIT_AGENT_QUICK_CHIPS: ChatQuickChip[] = [
  { label: 'Health score', q: 'What is the current workforce / employee health score and why?' },
  { label: 'Escalations', q: 'Which employees or teams have been escalating recently and about what?' },
  { label: 'Risks & delays', q: 'Are there any budget risks or process delays in recent Keka data?' },
  { label: 'Sentiment', q: 'What is the overall sentiment / tone trend in this Keka dataset?' },
  { label: 'Top contacts', q: 'Which employees or teams are most active or at risk?' },
];


/**
 * Orbit Agent Embed Widget
 * Add to any website:
 * <script src="https://your-api-domain.com/orbit-embed.js" data-agent-id="xxx" data-api-key="orbit_xxx" data-api-url="https://api.your-domain.com"></script>
 */
(function () {
  const script = document.currentScript;
  if (!script) return;

  const agentId = script.getAttribute('data-agent-id');
  const apiKey = script.getAttribute('data-api-key');
  const apiUrl = (script.getAttribute('data-api-url') || window.ORBIT_API_URL || '').replace(/\/$/, '');

  if (!agentId || !apiKey || !apiUrl) {
    console.warn('[Orbit Embed] Missing data-agent-id, data-api-key, or data-api-url');
    return;
  }

  const chatUrl = apiUrl + '/api/public/orbit/chat';

  let isOpen = false;
  let history = [];

  const styles = `
    .orbit-embed-btn { position: fixed; bottom: 20px; right: 20px; width: 56px; height: 56px; border-radius: 50%; background: #0f766e; color: white; border: none; cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.2); display: flex; align-items: center; justify-content: center; z-index: 999998; transition: transform 0.2s; }
    .orbit-embed-btn:hover { transform: scale(1.05); }
    .orbit-embed-panel { position: fixed; bottom: 86px; right: 20px; width: 380px; max-width: calc(100vw - 40px); height: 480px; background: white; border-radius: 12px; box-shadow: 0 8px 32px rgba(0,0,0,0.15); display: flex; flex-direction: column; z-index: 999999; overflow: hidden; font-family: system-ui, sans-serif; }
    .orbit-embed-panel.hidden { display: none; }
    .orbit-embed-header { padding: 14px 16px; background: #0f766e; color: white; font-weight: 600; font-size: 14px; }
    .orbit-embed-messages { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 12px; }
    .orbit-embed-msg { max-width: 85%; padding: 10px 12px; border-radius: 12px; font-size: 14px; line-height: 1.5; }
    .orbit-embed-msg.user { align-self: flex-end; background: #0f766e; color: white; }
    .orbit-embed-msg.assistant { align-self: flex-start; background: #f1f5f9; color: #1e293b; }
    .orbit-embed-input-wrap { padding: 12px; border-top: 1px solid #e2e8f0; display: flex; gap: 8px; }
    .orbit-embed-input { flex: 1; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; outline: none; }
    .orbit-embed-send { padding: 10px 16px; background: #0f766e; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 500; }
    .orbit-embed-send:disabled { opacity: 0.6; cursor: not-allowed; }
    .orbit-embed-loading { align-self: flex-start; padding: 10px 12px; background: #f1f5f9; border-radius: 12px; font-size: 13px; color: #64748b; }
  `;

  const injectStyles = function () {
    const s = document.createElement('style');
    s.textContent = styles;
    document.head.appendChild(s);
  };

  const btn = document.createElement('button');
  btn.className = 'orbit-embed-btn';
  btn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  btn.setAttribute('aria-label', 'Open chat');

  const panel = document.createElement('div');
  panel.className = 'orbit-embed-panel hidden';
  panel.innerHTML = `
    <div class="orbit-embed-header">Ask me anything</div>
    <div class="orbit-embed-messages"></div>
    <div class="orbit-embed-input-wrap">
      <input type="text" class="orbit-embed-input" placeholder="Type your question…" />
      <button type="button" class="orbit-embed-send">Send</button>
    </div>
  `;

  const messagesEl = panel.querySelector('.orbit-embed-messages');
  const inputEl = panel.querySelector('.orbit-embed-input');
  const sendBtn = panel.querySelector('.orbit-embed-send');

  function addMessage(role, content) {
    const div = document.createElement('div');
    div.className = 'orbit-embed-msg ' + role;
    div.textContent = content;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function setLoading(on) {
    let el = messagesEl.querySelector('.orbit-embed-loading');
    if (on) {
      if (!el) {
        el = document.createElement('div');
        el.className = 'orbit-embed-loading';
        el.textContent = 'Thinking…';
        messagesEl.appendChild(el);
      }
      el.style.display = 'block';
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (el) {
      el.style.display = 'none';
    }
  }

  async function send() {
    const text = inputEl.value.trim();
    if (!text) return;
    inputEl.value = '';
    addMessage('user', text);
    history.push({ role: 'user', content: text });
    sendBtn.disabled = true;
    setLoading(true);

    try {
      const res = await fetch(chatUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
        body: JSON.stringify({ message: text, history: history.slice(-10).map(function (h) { return { role: h.role, content: h.content }; }) })
      });
      const data = await res.json().catch(function () { return {}; });
      setLoading(false);
      if (res.ok && data.answer) {
        addMessage('assistant', data.answer);
        history.push({ role: 'assistant', content: data.answer });
      } else {
        addMessage('assistant', data.error || 'Sorry, something went wrong.');
      }
    } catch (err) {
      setLoading(false);
      addMessage('assistant', 'Unable to connect. Please try again.');
    }
    sendBtn.disabled = false;
  }

  btn.addEventListener('click', function () {
    isOpen = !isOpen;
    panel.classList.toggle('hidden', !isOpen);
    if (isOpen) inputEl.focus();
  });

  sendBtn.addEventListener('click', send);
  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') send();
  });

  injectStyles();
  document.body.appendChild(btn);
  document.body.appendChild(panel);
})();

// AI providers for the flip evaluator. Keys and model names are saved on this device only (localStorage).
// Exposes window.makeAI(): a function ai(prompt, opts) -> {text, sources}, plus ai.json(prompt, opts) and ai.limits().
(function () {
  const PROVIDERS = {
    gemini: { label: 'Gemini', model: 'gemini-flash-latest', web: true, keyUrl: 'https://aistudio.google.com/apikey' },
    claude: { label: 'Claude', model: 'claude-opus-5-5', web: true, keyUrl: 'https://platform.claude.com/settings/keys' },
    openai: { label: 'ChatGPT', model: 'gpt-5', web: true, keyUrl: 'https://platform.openai.com/api-keys' },
    grok: { label: 'Grok', model: 'grok-4', web: false, keyUrl: 'https://console.x.ai' }
  };
  const load = () => { try { return JSON.parse(localStorage.getItem('flipAI') || '{}') } catch (e) { return {} } };
  const save = c => { try { localStorage.setItem('flipAI', JSON.stringify(c)) } catch (e) {} };
  const cfg = () => { const c = load(); c.provider = c.provider || 'gemini'; return c };

  const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob) });
  const fail = (m, code) => { const e = new Error(m); e.code = code; throw e };
  async function post(url, headers, body) {
    let res;
    try { res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }) }
    catch (e) { fail('Could not reach the AI service. Check your internet connection.') }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) fail((j.error && (j.error.message || j.error)) || ('The AI service returned error ' + res.status), res.status === 429 ? 'rate_limited' : 'api');
    return j;
  }

  async function gemini(c, text, imgs, web) {
    const parts = [...imgs.map(d => ({ inline_data: { mime_type: 'image/jpeg', data: d } })), { text }];
    const body = { contents: [{ role: 'user', parts }] };
    if (web) body.tools = [{ google_search: {} }];
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent`, { 'x-goog-api-key': c.key }, body);
    const cand = (j.candidates || [])[0] || {};
    const out = ((cand.content || {}).parts || []).map(p => p.text || '').join('');
    if (!out) fail(cand.finishReason ? 'Gemini stopped: ' + cand.finishReason : 'Gemini returned no answer.');
    const sources = (((cand.groundingMetadata || {}).groundingChunks) || []).map(g => g.web).filter(Boolean).map(w => ({ url: w.uri, title: w.title }));
    return { text: out, sources };
  }

  async function claude(c, text, imgs, web) {
    const messages = [{ role: 'user', content: [...imgs.map(d => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: d } })), { type: 'text', text }] }];
    const headers = { 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'anthropic-beta': 'server-side-fallback-2026-07-01' };
    const body = { model: c.model, max_tokens: 16000, output_config: { effort: 'medium' }, fallbacks: 'default', messages };
    if (web) body.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 6 }];
    let j, sources = [];
    for (let i = 0; i < 4; i++) {
      j = await post('https://api.anthropic.com/v1/messages', headers, body);
      for (const b of j.content || []) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) b.content.forEach(r => r.url && sources.push({ url: r.url, title: r.title }));
      if (j.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: j.content });
    }
    if (j.stop_reason === 'refusal') fail('Claude declined this request. Try rewording the listing notes.');
    const out = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    if (!out) fail('Claude returned no answer.');
    return { text: out, sources };
  }

  async function openai(c, text, imgs, web) {
    const content = [{ type: 'input_text', text }, ...imgs.map(d => ({ type: 'input_image', image_url: 'data:image/jpeg;base64,' + d }))];
    const body = { model: c.model, input: [{ role: 'user', content }] };
    if (web) body.tools = [{ type: 'web_search' }];
    const j = await post('https://api.openai.com/v1/responses', { authorization: 'Bearer ' + c.key }, body);
    let out = '', sources = [];
    for (const o of j.output || []) if (o.type === 'message') for (const p of o.content || []) if (p.type === 'output_text') {
      out += p.text || ''; (p.annotations || []).forEach(a => a.url && sources.push({ url: a.url, title: a.title }));
    }
    out = out || j.output_text || '';
    if (!out) fail('ChatGPT returned no answer.');
    return { text: out, sources };
  }

  async function grok(c, text, imgs) {
    const content = [{ type: 'text', text }, ...imgs.map(d => ({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + d } }))];
    const j = await post('https://api.x.ai/v1/chat/completions', { authorization: 'Bearer ' + c.key }, { model: c.model, messages: [{ role: 'user', content }] });
    const out = (((j.choices || [])[0] || {}).message || {}).content || '';
    if (!out) fail('Grok returned no answer.');
    return { text: out, sources: [] };
  }
  const CALL = { gemini, claude, openai, grok };

  function current() {
    const c = cfg(), id = c.provider, p = PROVIDERS[id];
    return { id, label: p.label, key: (c.keys || {})[id] || '', model: (c.models || {})[id] || p.model, web: p.web };
  }

  window.makeAI = function () {
    async function ai(input, opts = {}) {
      const c = current();
      if (!c.key) fail(`Add your ${c.label} API key in My settings first.`, 'not_granted');
      const text = typeof input === 'string' ? input : input.map(m => m.content).join('\n\n');
      const imgs = await Promise.all((opts.images || []).map(b64));
      const r = await CALL[c.id](c, text, imgs, !!opts.webSearch && c.web);
      if (opts.onText) opts.onText({ text: r.text, delta: r.text });
      return { ...r, truncated: false, by: c.label };
    }
    ai.json = async (input, opts = {}) => {
      const r = await ai(input, opts), m = r.text.match(/\{[\s\S]*\}/);
      if (!m) fail('The AI did not return the expected format. Try again.');
      return JSON.parse(m[0]);
    };
    ai.limits = async () => { const c = current(); return { images: true, webSearch: c.web, ready: !!c.key } };
    ai.current = current;
    return ai;
  };
  window.AIConfig = { PROVIDERS, load: cfg, save };
})();

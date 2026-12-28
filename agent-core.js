/* Acerola — Agent Core v1.5.10
 * Browser-safe orchestration layer. Provider secrets stay server-side.
 */
(function (global) {
  'use strict';

  const VERSION = '1.5.10';
  const MEMORY_KEY = 'acerola-ai-memory-v1';
  const HISTORY_KEY = 'acerola-ai-history-v1';
  const DEFAULT_GATEWAY = 'https://djumpimcwzhjujysznox.supabase.co/functions/v1/acerola-ai-gateway';
  const SUPABASE_URL = 'https://djumpimcwzhjujysznox.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_c34TkPz6oG437WYMSPAKww_T5mFZPy7';

  class MemoryManager {
    constructor(key = MEMORY_KEY, limit = 200) {
      this.key = key;
      this.limit = Math.max(1, Number(limit) || 200);
      this.items = this._load().map(value => String(value)).filter(Boolean).slice(-this.limit);
    }
    _load() { try { const value = global.localStorage?.getItem(this.key); const parsed = value ? JSON.parse(value) : []; return Array.isArray(parsed) ? parsed : []; } catch (_) { return []; } }
    _save() {
      this.items = this.items.slice(-this.limit);
      try { global.localStorage?.setItem(this.key, JSON.stringify(this.items)); return true; }
      catch (error) {
        // A full storage quota must not break chat replies or memory operations.
        try { global.console?.warn?.('Acerola local memory could not be saved.', error); } catch (_) {}
        return false;
      }
    }
    add(text) {
      const value = String(text || '').trim().slice(0, 2000);
      if (!value) return false;
      // Keep memory bounded and avoid filling storage with exact duplicates.
      this.items = this.items.filter(item => item !== value);
      this.items.push(value);
      this.items = this.items.slice(-this.limit);
      this._save();
      return true;
    }
    remove(query) { const q = String(query || '').toLowerCase().trim(); if (!q) return 0; const before = this.items.length; this.items = this.items.filter(item => !item.toLowerCase().includes(q)); this._save(); return before - this.items.length; }
    removeExact(text) {
      const value = String(text || '').trim();
      if (!value) return 0;
      const before = this.items.length;
      this.items = this.items.filter(item => item !== value);
      const removed = before - this.items.length;
      if (removed) this._save();
      return removed;
    }
    replaceExact(oldText, newText) {
      const oldValue = String(oldText || '').trim();
      const newValue = String(newText || '').trim().slice(0, 2000);
      if (!oldValue || !newValue) return 0;
      const updated = this.items.filter(item => item === oldValue).length;
      if (!updated) return 0;
      this.items = this.items.filter(item => item !== oldValue && item !== newValue);
      this.items.push(newValue);
      this.items = this.items.slice(-this.limit);
      this._save();
      return updated;
    }
    clear() { this.items = []; this._save(); }
    recent(limit = 5) {
      const requested = limit == null || limit === '' ? 5 : Number(limit);
      const count = Number.isFinite(requested) ? Math.max(0, Math.floor(requested)) : 5;
      return count === 0 ? [] : this.items.slice(-count).reverse();
    }
    search(query, limit = 8) {
      const normalize = value => String(value || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim();
      const q = normalize(query);
      if (!q) return [];
      const terms = [...new Set(q.split(/\s+/).filter(term => term.length > 1))];
      if (!terms.length) return [];
      const requested = Number(limit);
      const count = Number.isFinite(requested) ? Math.max(0, Math.floor(requested)) : 8;
      if (!count) return [];
      return this.items.map((text, index) => {
        const normalizedText = normalize(text);
        const matched = terms.filter(term => normalizedText.includes(term)).length;
        const phraseBoost = normalizedText.includes(q) ? terms.length + 2 : 0;
        return { text, index, score: matched + phraseBoost + matched / terms.length };
      }).filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score || b.index - a.index)
        .slice(0, count).map(item => item.text);
    }
    all() { return [...this.items]; }
    replace(items) { this.items = Array.isArray(items) ? items.map(String) : []; this._save(); }
  }

  class ConversationManager {
    constructor(key = HISTORY_KEY, limit = 12) { this.key = key; this.limit = limit; this.items = this._load(); }
    _load() { try { const value = global.localStorage?.getItem(this.key); const parsed = value ? JSON.parse(value) : []; return Array.isArray(parsed) ? parsed : []; } catch (_) { return []; } }
    _save() { try { global.localStorage?.setItem(this.key, JSON.stringify(this.items)); } catch (_) {} }
    add(role, content, meta = {}) { const r = role === 'assistant' ? 'assistant' : 'user'; const text = String(content || '').trim(); if (!text) return false; const sources = Array.isArray(meta?.sources) ? meta.sources.slice(0, 10).map(s => ({ url: String(s?.url || ''), title: String(s?.title || '') })).filter(s => /^https?:\/\//i.test(s.url)) : []; const last = this.items[this.items.length - 1]; if (last?.role === r && last?.content === text) { if (sources.length) { last.sources = sources; this._save(); } return true; } this.items.push({ role: r, content: text, sources: sources.map((s, i) => ({ ...s, number: i + 1 })), at: Date.now() }); if (this.items.length > this.limit) this.items = this.items.slice(-this.limit); this._save(); return true; }
    recent(limit = this.limit) {
      const requested = limit == null || limit === '' ? this.limit : Number(limit);
      const count = Number.isFinite(requested) ? Math.max(0, Math.floor(requested)) : this.limit;
      if (count === 0) return [];
      return this.items.slice(-count).map(({ role, content, sources }) => ({ role, content, sources: Array.isArray(sources) ? sources.slice(0, 10).map((s, i) => ({ ...s, number: i + 1 })) : [] }));
    }
    clear() { this.items = []; this._save(); }
    count() { return this.items.length; }
  }

  class ToolRouter {
    constructor() { this.tools = new Map(); }
    register(name, handler, description = '') { if (!name || typeof handler !== 'function') throw new TypeError('Invalid tool'); this.tools.set(name, { handler, description }); return this; }
    has(name) { return this.tools.has(name); }
    list() { return [...this.tools.entries()].map(([name, tool]) => ({ name, description: tool.description })); }
    async execute(name, input = {}) { const tool = this.tools.get(name); if (!tool) throw new Error(`Unknown tool: ${name}`); return tool.handler(input); }
  }

  class ActionEngine {
    constructor(tools) { this.tools = tools; }
    async execute(name, input = {}) { if (!this.tools.has(name)) throw new Error(`Unknown action: ${name}`); return this.tools.execute(name, input); }
    list() { return this.tools.list(); }
  }

  function normalizeGatewayResponse(result) {
    if (!result || typeof result !== 'object') return result;
    let reply = typeof result.reply === 'string' ? result.reply.trim() : '';
    let plan = result.plan || null;
    // Unwrap nested serialized final envelopes before exposing replies to the UI.
    for (let depth = 0; depth < 4 && reply.startsWith('{') && reply.endsWith('}'); depth++) {
      let parsed;
      try { parsed = JSON.parse(reply); } catch (_) { break; }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) break;
      if (!plan && parsed.plan && typeof parsed.plan === 'object') plan = parsed.plan;
      const candidates = [parsed.message, parsed.reply, parsed.content, parsed.output_text, parsed.result?.message, parsed.data?.message];
      const next = candidates.find(value => typeof value === 'string' && value.trim());
      if (typeof next !== 'string' || next.trim() === reply) break;
      reply = next.trim();
    }
    if ((!reply || /^\s*\{/.test(reply)) && typeof plan?.message === 'string' && plan.message.trim()) reply = plan.message.trim();
    return reply !== (typeof result.reply === 'string' ? result.reply.trim() : '')
      ? { ...result, reply, ...(plan ? { plan } : {}) }
      : result;
  }

  class ModelGateway {
    constructor({ endpoint = DEFAULT_GATEWAY, apiKey = SUPABASE_PUBLISHABLE_KEY } = {}) { this.endpoint = endpoint; this.apiKey = apiKey; this.accessToken = ''; }
    setAccessToken(token) { this.accessToken = token || ''; }
    async request(body, signal) {
      const headers = { 'Content-Type': 'application/json', 'apikey': this.apiKey };
      if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;
      let response;
      try {
        response = await fetch(this.endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal });
      } catch (error) {
        throw new Error(`Gateway network error: ${error?.message || 'Unable to reach Acerola backend'}`);
      }
      if (!response.ok) {
        let detail = {};
        try { detail = await response.json(); } catch (_) {}
        const code = detail?.code ? ` [${detail.code}]` : '';
        const requestId = detail?.request_id ? ` (request ${detail.request_id})` : '';
        throw new Error(`${detail?.error || `Gateway returned ${response.status}`}${code}${requestId}`);
      }
      return response.json();
    }
    async complete(payload, signal) {
      const parent = signal;
      let lastError = null;
      // Retry transient network failures and internal timeouts, but never override
      // the user's Stop/Cancel action or retry ordinary auth/quota errors.
      // Bound failure waits while preserving one retry for transient network faults.
      const maxAttempts = 2;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (parent?.aborted) throw new DOMException('Request cancelled.','AbortError');
        const timeout = typeof AbortController === 'function' ? new AbortController() : null;
        let timer = null;
        let onAbort = null;
        try {
          if (timeout) {
            timer = setTimeout(() => timeout.abort(), 60000);
            if (parent) {
              onAbort = () => timeout.abort();
              if (parent.aborted) timeout.abort();
              else parent.addEventListener('abort', onAbort, { once: true });
            }
          }
          const activeSignal = timeout?.signal || parent;
          return normalizeGatewayResponse(await this.request(payload, activeSignal));
        } catch (error) {
          lastError = error;
          if (parent?.aborted) throw new DOMException('Request cancelled.','AbortError');
          const timedOut = Boolean(timeout?.signal?.aborted && !parent?.aborted);
          const message = String(error?.message || '');
          const retryable = timedOut || /gateway network error|failed to fetch|network|timed out|timeout|gateway returned 502|gateway returned 503|gateway returned 504/i.test(message);
          if (!retryable || attempt >= maxAttempts - 1) throw lastError;
          const nextAttempt = attempt + 2;
          global.dispatchEvent?.(new CustomEvent('acerola:gateway-retry', { detail: { attempt: nextAttempt, maxAttempts } }));
          // If Android reports no network, give the connection a moment to recover;
          // still retry on a timer because navigator.onLine can be inaccurate.
          const delay = Math.min(350 * Math.pow(2, attempt), 700);
          await new Promise((resolve, reject) => {
            let done = false;
            const finish = () => { if (done) return; done = true; clearTimeout(timerId); parent?.removeEventListener('abort', abort); resolve(); };
            const abort = () => { if (done) return; done = true; clearTimeout(timerId); parent?.removeEventListener('abort', abort); reject(new DOMException('Request cancelled.','AbortError')); };
            const timerId = setTimeout(finish, delay);
            if (parent) {
              if (parent.aborted) abort();
              else parent.addEventListener('abort', abort, { once: true });
            }
          });
        } finally {
          if (timer) clearTimeout(timer);
          if (parent && onAbort) parent.removeEventListener('abort', onAbort);
        }
      }
      throw lastError || new Error('Gateway request failed');
    }
    async memory(action, payload = {}) { return this.request({ memory_action: action, ...payload }); }
  }

  function extractMemoryRequest(text) {
    const source = String(text || '').trim();
    if (!source) return null;
    const direct = source.match(/^(?:please\s+)?remember\s+(?:that\s+)?(?!about\b|when\b|how\b|what\b)(.+)$/i);
    if (direct) return direct[1].trim().replace(/[.!?]+$/, '');
    const forget = source.match(/^(?:please\s+)?(?:don't|do not)\s+forget\s+(?:that\s+)?(.+)$/i);
    if (forget) return forget[1].trim().replace(/[.!?]+$/, '');
    const save = source.match(/^(?:please\s+)?(?:save|store)\s+(?:this|that)\s*:?[\s]*(.+)$/i);
    if (save) return save[1].trim().replace(/[.!?]+$/, '');
    const trailing = source.match(/^(.+?)\s+(?:and\s+(?:it|you)\s+should\s+)?remember\s+(?:that)?$/i);
    if (trailing) return trailing[1].trim().replace(/[.!?]+$/, '');
    return null;
  }

  // Never retain authentication or payment credentials, even after an explicit save request.
  function isCredentialMemory(value) {
    const text = String(value || '').trim();
    return /(?:^|\b)(?:my\s+)?(?:password|passcode|one[- ]time\s+(?:password|code)|otp|api\s+key|access\s+token|token|secret\s+key|private\s+key|credit\s+card(?:\s+number)?|debit\s+card(?:\s+number)?|cvv|cvc|bank\s+account(?:\s+number)?|security\s+pin)(?:\s*(?:is|:|=)|\s*$)/i.test(text);
  }

  async function safeRemoteMemoryError(error) {
    return error?.message || 'Persistent memory service is unavailable.';
  }

  function calculate(expression) {
    const source = String(expression || '').replace(/,/g, '').trim();
    if (!source || source.length > 200) throw new Error('Invalid calculation');
    const tokens = source.match(/\d*\.?\d+|[()+\-*/%]/g);
    if (!tokens || tokens.join('') !== source.replace(/\s+/g, '')) throw new Error('Only numbers, parentheses, +, -, *, / and % are allowed');
    let i = 0; const peek = () => tokens[i]; const take = () => tokens[i++];
    function primary() { if (peek() === '(') { take(); const value = additive(); if (take() !== ')') throw new Error('Missing closing parenthesis'); return value; } if (peek() === '+' || peek() === '-') { const sign = take() === '-' ? -1 : 1; return sign * primary(); } const value = Number(take()); if (!Number.isFinite(value)) throw new Error('Invalid number'); return value; }
    function multiplicative() { let value = primary(); while (peek() === '*' || peek() === '/' || peek() === '%') { const op = take(); const right = primary(); if ((op === '/' || op === '%') && right === 0) throw new Error('Cannot divide by zero'); value = op === '*' ? value * right : op === '/' ? value / right : value % right; } return value; }
    function additive() { let value = multiplicative(); while (peek() === '+' || peek() === '-') { const op = take(); const right = multiplicative(); value = op === '+' ? value + right : value - right; } return value; }
    const result = additive(); if (i !== tokens.length || !Number.isFinite(result)) throw new Error('Invalid calculation'); return Number(result.toFixed(12));
  }

  class AgentCore {
    constructor(options = {}) {
      this.version = VERSION;
      this.memory = options.memory || new MemoryManager();
      this.conversation = options.conversation || new ConversationManager();
      this.tools = options.tools || new ToolRouter();
      this.actions = new ActionEngine(this.tools);
      this.gateway = options.gateway || new ModelGateway(options.gatewayOptions || {});
      this.auth = null; this.remoteMemory = false;
      this.tools
        .register('memory.recent', ({ limit = 5 }) => this.memory.recent(limit), 'Read recent memories')
        .register('memory.search', ({ query, limit = 8 }) => this.memory.search(query, limit), 'Search saved memories by keywords')
        .register('memory.add', ({ text }) => this.remember(text), 'Store a persistent memory')
        .register('memory.remove', ({ query }) => this.forget(query), 'Remove matching memories')
        .register('memory.clear', () => this.clearMemory(), 'Clear persistent memory')
        .register('conversation.recent', ({ limit = 12 }) => this.conversation.recent(limit), 'Read recent conversation context')
        .register('conversation.clear', () => this.conversation.clear(), 'Clear local conversation context')
        .register('system.time', () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }), 'Get the current local time')
        .register('system.date', () => new Date().toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }), 'Get the current local date')
        .register('system.status', () => ({ version: this.version, memoryCount: this.memory.all().length, conversationTurns: this.conversation.count(), remoteMemory: this.remoteMemory, tools: this.tools.list().length }), 'Get Agent Core status')
        .register('system.capabilities', () => this.tools.list(), 'List available Agent Core capabilities')
        .register('calculator.calculate', ({ expression }) => ({ expression: String(expression || '').trim(), result: calculate(expression) }), 'Safely calculate an arithmetic expression')
        .register('ui.open_module', ({ module }) => this.openModule(module), 'Open a module in the Acerola interface')
        .register('ui.notify', ({ message }) => this.notify(message), 'Show a safe notification in the Acerola interface')
        .register('media.generate_image', async ({ prompt, images = [], size = '1024x1024', quality = 'auto', output_format = 'png' } = {}) => {
          if (!this.gateway.accessToken) throw new Error('Acerola authentication is not ready.');
          const response = await fetch(`${SUPABASE_URL}/functions/v1/acerola-image`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_PUBLISHABLE_KEY, 'Authorization': `Bearer ${this.gateway.accessToken}` },
            body: JSON.stringify({ prompt: String(prompt || '').slice(0, 5000), images: Array.isArray(images) ? images.filter(image => image && typeof image.data === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/i.test(image.data)).slice(0, 4).map(image => ({ name: String(image.name || 'reference').slice(0, 160), mime_type: String(image.mime_type || image.mime || 'image/jpeg'), data: image.data })) : [], size, quality, output_format })
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || !data?.image) throw new Error(data?.error || `Image generation failed (${response.status})`);
          return { image: data.image, size: data.size || size, quality: data.quality || quality, format: data.format || output_format };
        }, 'Generate an actual image from a natural-language description')
    .register('memory.search_and_recall', ({ query, limit = 8 } = {}) => this.memory.search(query, limit), 'Recall relevant saved memories for a natural-language request')
        .register('conversation.recent_context', ({ limit = 12 } = {}) => this.conversation.recent(limit), 'Read recent conversation context before acting');
    }

    async initialize() {
      // Start cloud bootstrap in the background so local features remain responsive
      // even when CDNs or Supabase are slow or unreachable.
      if (!this.initializationPromise) {
        const attempt = this._initializeRemote();
        this.initializationPromise = attempt.finally(() => {
          if (!this.gateway.accessToken) this.initializationPromise = null;
        });
        this.initializationPromise.catch(() => {});
      }
      return { authenticated: !!this.gateway.accessToken, pending: !this.gateway.accessToken };
    }

    async ensureGatewayReady(signal) {
      if (this.gateway.accessToken) return true;
      if (!this.initializationPromise) await this.initialize();
      const pending = this.initializationPromise;
      if (!pending) throw new Error('Gateway network error: Acerola cloud services are not reachable yet.');
      if (signal) {
        await new Promise((resolve, reject) => {
          let settled = false;
          const cleanup = () => signal.removeEventListener('abort', onAbort);
          const onAbort = () => {
            if (settled) return;
            settled = true; cleanup();
            reject(new DOMException('Request cancelled.','AbortError'));
          };
          if (signal.aborted) return onAbort();
          signal.addEventListener('abort', onAbort, { once: true });
          pending.then(value => {
            if (settled) return;
            settled = true; cleanup(); resolve(value);
          }, error => {
            if (settled) return;
            settled = true; cleanup(); reject(error);
          });
        });
      } else {
        await pending;
      }
      if (!this.gateway.accessToken) {
        throw new Error('Gateway network error: Acerola could not connect to its cloud service. Your message is saved and can be retried.');
      }
      return true;
    }

    async _initializeRemote() {
      try {
        // Supabase is loaded through a resilient CDN bootstrap on the static site.
        // On slower/mobile networks that bootstrap can finish after this module is parsed,
        // so never declare Acerola offline just because the client is not ready yet.
        if (!global.supabase?.createClient) {
          // If every CDN already failed or the browser reports no network, fail
          // fast for this attempt; the online handler can bootstrap Supabase again.
          if (global.__acerolaSupabaseUnavailable || global.navigator?.onLine === false) {
            return { authenticated: false, reason: 'Cloud client unavailable; retry when connectivity returns' };
          }
          await new Promise((resolve) => {
            let done = false;
            let timer = null;
            const cleanup = () => {
              global.removeEventListener('acerola:supabase-ready', finish);
              global.removeEventListener('acerola:supabase-unavailable', finish);
              if (timer) clearTimeout(timer);
            };
            const finish = () => {
              if (done) return;
              done = true;
              cleanup();
              resolve();
            };
            global.addEventListener('acerola:supabase-ready', finish, { once: true });
            global.addEventListener('acerola:supabase-unavailable', finish, { once: true });
            // Close the race where Supabase becomes available between the first
            // check above and registration of these event listeners.
            if (global.supabase?.createClient || global.__acerolaSupabaseUnavailable || global.navigator?.onLine === false) {
              finish();
              return;
            }
            timer = setTimeout(finish, 12000);
          });
        }
        if (!global.supabase?.createClient) return { authenticated: false, reason: 'Supabase client unavailable after CDN bootstrap' };
        this.auth = global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
        let { data: { session } } = await this.auth.auth.getSession();
        if (!session) { const result = await this.auth.auth.signInAnonymously(); if (result.error) throw result.error; session = result.data.session; }
        if (!session?.access_token) throw new Error('No Supabase access token');
        this.gateway.setAccessToken(session.access_token);
        // Do not block the first AI turn on a separate memory request. The gateway
        // can fetch server memories for its own context; local memory hydrates in the background.
        this.remoteMemory = true;
        this.gateway.memory('load').then(remote => {
          if (remote?.ok && Array.isArray(remote.memories)) {
            const remoteValues = remote.memories.map(item => String(item?.memory_value || '')).filter(Boolean);
            this.memory.replace([...new Set([...remoteValues, ...this.memory.all()])].slice(-100));
          }
        }).catch(() => { this.remoteMemory = false; });
        return { authenticated: true, anonymous: !!session.user?.is_anonymous, memoryCount: this.memory.all().length };
      } catch (error) { this.remoteMemory = false; return { authenticated: false, reason: error?.message || 'Authentication unavailable' }; }
    }

    async remember(text) {
      const value = String(text || '').trim();
      if (!value) return false;
      if (isCredentialMemory(value)) {
        return { ok: false, persistent: false, local: false, error: 'For security, Acerola cannot store passwords, sign-in codes, API keys, access tokens, private keys, or payment credentials.' };
      }
      const localSaved = this.memory.add(value);
      if (!this.remoteMemory) return { ok: false, persistent: false, local: localSaved, error: 'Persistent memory backend is not connected.' };
      try {
        const result = await this.gateway.memory('add', {
          memory: {
            key: global.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
            value,
            type: 'fact'
          }
        });
        if (!result?.ok) throw new Error(result?.error || 'Persistent memory save failed.');
        return { ok: true, persistent: true, local: localSaved, memory: result.memory || null };
      } catch (error) {
        return { ok: false, persistent: false, local: localSaved, error: await safeRemoteMemoryError(error) };
      }
    }
    async forget(query) { const removed = this.memory.remove(query); if (this.remoteMemory) { try { await this.gateway.memory('remove', { query: String(query || '') }); } catch (_) {} } return removed; }
    async forgetExact(value) {
      const exact = String(value || '').trim();
      if (!exact) return { ok: false, error: 'Choose a saved memory to forget.' };
      let remoteRemoved = 0;
      if (this.remoteMemory) {
        try {
          const result = await this.gateway.memory('remove_exact', { query: exact });
          if (!result?.ok) throw new Error(result?.error || 'Persistent memory removal failed.');
          remoteRemoved = Number(result.removed) || 0;
        } catch (error) {
          return { ok: false, error: await safeRemoteMemoryError(error), localRemoved: 0, remoteRemoved: 0 };
        }
      }
      const localRemoved = this.memory.removeExact(exact);
      return { ok: localRemoved > 0 || remoteRemoved > 0, localRemoved, remoteRemoved, persistent: remoteRemoved > 0 };
    }
    async updateMemoryExact(oldValue, newValue) {
      const previous = String(oldValue || '').trim();
      const next = String(newValue || '').trim().slice(0, 2000);
      if (!previous || !next) return { ok: false, error: 'Enter a non-empty saved fact.' };
      if (isCredentialMemory(next)) return { ok: false, error: 'For security, Acerola cannot store passwords, sign-in codes, API keys, access tokens, private keys, or payment credentials.' };
      if (previous === next) return { ok: true, unchanged: true, localUpdated: 0, remoteUpdated: 0, persistent: this.remoteMemory };
      let remoteUpdated = 0;
      if (this.remoteMemory) {
        try {
          const result = await this.gateway.memory('update_exact', { old_value: previous, new_value: next });
          if (!result?.ok) throw new Error(result?.error || 'Persistent memory update failed.');
          remoteUpdated = Number(result.updated) || 0;
        } catch (error) {
          return { ok: false, error: await safeRemoteMemoryError(error), localUpdated: 0, remoteUpdated: 0 };
        }
      }
      let localUpdated = this.memory.replaceExact(previous, next);
      if (!localUpdated && remoteUpdated > 0) {
        this.memory.add(next);
        localUpdated = 1;
      }
      return { ok: localUpdated > 0 || remoteUpdated > 0, localUpdated, remoteUpdated, persistent: remoteUpdated > 0 };
    }
    async clearMemory() { this.memory.clear(); if (this.remoteMemory) { try { await this.gateway.memory('clear'); } catch (_) {} } }
    recordUser(text) { return this.conversation.add('user', text); }
    recordAssistant(text, sources = []) { return this.conversation.add('assistant', text, { sources }); }
    clearConversation() { this.conversation.clear(); }
    openModule(module) { const allowed = new Set(['chat','research','create','code','analyze','tasks','memory','actions','system','core']); const value = String(module || '').toLowerCase().trim(); if (!allowed.has(value)) throw new Error('Unknown UI module'); global.dispatchEvent(new CustomEvent('acerola:open-module', { detail: { module: value } })); return { module: value, opened: true }; }
    notify(message) { const text = String(message || '').trim(); if (!text || text.length > 300) throw new Error('Invalid notification'); global.dispatchEvent(new CustomEvent('acerola:notify', { detail: { message: text } })); return { notified: true, message: text }; }
    async executePlannedAction(plan, request = {}) {
      if (!plan || plan.type !== 'tool_call') return null;
      const name = String(plan.tool || '').trim();
      if (!name || !this.tools.has(name)) return { ok: false, error: `Action not allowed: ${name || 'missing tool'}` };
      try {
        const args = plan.arguments && typeof plan.arguments === 'object' ? { ...plan.arguments } : {};
        if (name === 'media.generate_image' && Array.isArray(request.attachments) && request.attachments.length) {
          args.images = request.attachments
            .filter(f => String(f?.mime || '').startsWith('image/') && f?.data)
            .slice(0, 4)
            .map(f => ({ name: String(f.name || 'reference'), mime_type: String(f.mime || 'image/jpeg'), data: String(f.data) }));
        }
        const result = await this.actions.execute(name, args);
        return { ok: true, tool: name, arguments: args, result };
      } catch (error) {
        return { ok: false, tool: name, error: error?.message || 'Tool execution failed' };
      }
    }

    async runAgent(payload, options = {}) {
      await this.ensureGatewayReady(options.signal);
      const maxSteps = Math.min(6, Math.max(1, Number(options.maxSteps) || 4));
      let request = { ...payload, agent_mode: true };
      const trace = [];
      // Route explicit image-creation requests straight to the image tool. This
      // avoids a planner choosing unrelated web research for a media-generation task.
      const imageIntent = /\b(?:create|generate|draw|make|render|design|produce)\b[\s\S]{0,100}\b(?:image|picture|photo|portrait|poster|illustration|artwork)\b/i.test(String(request.message || ''));
      if (imageIntent && this.tools.has('media.generate_image')) {
        const action = await this.executePlannedAction({
          type: 'tool_call',
          tool: 'media.generate_image',
          arguments: { prompt: String(request.message || '').slice(0, 5000) }
        }, request);
        if (action?.ok && action.result?.image) {
          return {
            ok: true,
            type: 'media_result',
            media: {
              kind: 'image',
              image: action.result.image,
              size: action.result.size || null,
              quality: action.result.quality || null,
              format: action.result.format || null,
              model: action.result.model || null
            },
            trace: [{ step: 1, type: 'tool_call', tool: 'media.generate_image', result: action }],
            steps: 1,
            final: true
          };
        }
        return {
          ok: false,
          reply: 'I could not generate that image. Please check the connection and try again.',
          error: action?.error || 'Image generation failed.',
          trace: [{ step: 1, type: 'tool_call', tool: 'media.generate_image', result: action }],
          steps: 1,
          final: true
        };
      }
      for (let step = 0; step < maxSteps; step++) {
        const output = await this.gateway.complete(request, options.signal);
        const plan = output?.plan && typeof output.plan === 'object'
          ? output.plan
          : (typeof output?.reply === 'string' ? (() => {
              const s = output.reply.trim();
              if (!s.startsWith('{') || !s.endsWith('}')) return null;
              try { return JSON.parse(s); } catch (_) { return null; }
            })() : null);

        if (plan?.type === 'tool_call') {
          const action = await this.executePlannedAction(plan, request);
          trace.push({ step: step + 1, type: 'tool_call', tool: plan.tool, result: action });

          // Media tools produce results that the chat UI must render directly.
          if (action?.ok && plan.tool === 'media.generate_image' && action.result?.image) {
            return {
              ok: true,
              type: 'media_result',
              media: {
                kind: 'image',
                image: action.result.image,
                size: action.result.size || null,
                quality: action.result.quality || null,
                format: action.result.format || null,
                model: action.result.model || null
              },
              trace,
              steps: step + 1,
              final: true
            };
          }
          if (action?.ok && ['media.generate_audio'].includes(plan.tool) && action.result?.audio) {
            return {
              ok: true,
              type: 'media_result',
              media: {
                kind: 'audio',
                audio: action.result.audio,
                format: action.result.format || 'mp3',
                voice: action.result.voice || null,
                model: action.result.model || null,
                lyrics: action.result.lyrics || ''
              },
              trace,
              steps: step + 1,
              final: true
            };
          }

          request = {
            ...payload,
            agent_mode: true,
            tool_results: trace.map(item => ({
              step: item.step,
              tool: item.tool,
              ok: item.result?.ok !== false,
              result: item.result?.result ?? null,
              error: item.result?.error ?? null
            })),
            previous_reply: output?.reply || plan.message || ''
          };
          continue;
        }

        return { ...output, trace, steps: step + 1, final: true };
      }
      return {
        ok: false,
        reply: 'I reached the maximum number of actions for this request. Please continue with the next step.',
        trace,
        steps: maxSteps,
        final: true
      };
    }

    async process(input, context = {}) {
      const text = String(input || '').trim(); if (!text) return { type: 'empty', text: '' };
      this.recordUser(text);
      // Acerola's creator identity is a configured product fact, not something
      // that needs model inference or an external lookup.
      if (/\b(who(?:'s| is) (?:your )?(?:owner|creator|maker|developer)|who (?:created|built|made) you|who made acerola|who created acerola|who built acerola)\b/i.test(text)) {
        return { type: 'identity', text: 'Michael Chukwudi created and built Acerola.' };
      }
      // Age-appropriate safety guard: do not turn explicit sexual/hookup requests into
      // adult-service searches, dating links, or arrangements. Educational relationship
      // questions can still reach the normal assistant path.
      if (/\b(?:hook\s*up|hookup|find\s+(?:me\s+)?someone\s+(?:to|for)\s+(?:hook\s*up|sex)|get\s+me\s+(?:someone|a\s+(?:girl|guy|person))\s+(?:to|for)\s+(?:hook\s*up|sex)|(?:i\s+)?(?:wanna|want\s+to)\s+(?:fuck|have\s+sex)|(?:fuck|suck)\s+me)\b/i.test(text)) {
        return { type: 'final', text: 'I can’t help arrange sexual encounters or find adult dating services. I can help with friendships, age-appropriate relationship questions, boundaries, consent, or social situations.' };
      }
      const memoryRequest = extractMemoryRequest(text);
      if (memoryRequest) {
        const saved = await this.remember(memoryRequest);
        if (saved?.persistent) return { type: 'memory', action: 'add', text: 'Stored in persistent memory.', persistent: true };
        return { type: 'memory', action: 'add', text: saved?.error || 'I could not save that to persistent memory.', persistent: false, local: !!saved?.local };
      }
      // Personal context is opt-in: ordinary statements are never saved automatically.

      const forget = text.match(/^forget\s+(.+)/i); if (forget) { const removed = await this.forget(forget[1]); return { type: 'memory', action: 'remove', removed, text: removed ? 'Matching memory removed.' : 'No matching memory found.' }; }
      if (/^clear memory$/i.test(text)) { await this.clearMemory(); return { type: 'memory', action: 'clear', text: 'Persistent memory cleared.' }; }
      if (/^clear (?:chat|conversation|conversation history)$/i.test(text)) { this.clearConversation(); return { type: 'action', action: 'conversation.clear', result: 'Conversation context cleared.' }; }
      if (/^(what(?:'s|\s+is)\s+)?the\s+(current\s+)?time\??$/i.test(text) || /^time\??$/i.test(text)) return { type: 'action', action: 'system.time', result: await this.actions.execute('system.time') };
      if (/^(what(?:'s|\s+is)\s+)?(?:today'?s\s+)?date\??$/i.test(text) || /^date\??$/i.test(text)) return { type: 'action', action: 'system.date', result: await this.actions.execute('system.date') };
      const math = text.match(/^(?:calculate|calc|compute)\s+(.+)$/i); if (math) return { type: 'action', action: 'calculator.calculate', result: await this.actions.execute('calculator.calculate', { expression: math[1] }) };
      const moduleMatch = text.match(/^(?:open|show|go to)\s+(chat|memory|actions|system)(?:\s+module)?$/i); if (moduleMatch) return { type: 'action', action: 'ui.open_module', result: await this.actions.execute('ui.open_module', { module: moduleMatch[1] }) };
      const notify = text.match(/^(?:notify|notification)\s*:\s*(.+)$/i); if (notify) return { type: 'action', action: 'ui.notify', result: await this.actions.execute('ui.notify', { message: notify[1] }) };
      if (/^status$/i.test(text)) return { type: 'status', version: this.version, memoryCount: this.memory.all().length, conversationTurns: this.conversation.count(), tools: this.tools.list(), remoteMemory: this.remoteMemory };
      // Let the model choose capabilities from the real tool catalog instead of
      // forcing natural-language requests through brittle keyword/regex routing.
      const conversation = Array.isArray(context.conversation) && context.conversation.length ? context.conversation.slice(-16) : this.conversation.recent(12); return { type: 'model_request', payload: { message: text, memories: this.memory.recent(10), context: { ...context, conversation }, available_tools: this.tools.list(), agent_mode: true } };
    }
  }

  function installMobileRuntime() {
    if (!global.document) return;
    const style = document.createElement('style');
    style.id = 'acerola-agent-runtime-fixes';
    style.textContent = '#app{position:relative}.chat{position:relative}.composer-area{position:absolute!important;left:0;right:0;bottom:0}.messages{min-height:0}.inner{scroll-padding-bottom:20px}@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;}}';
    document.head.appendChild(style);
    const syncViewport = () => {
      const vv = global.visualViewport;
      const height = vv?.height || global.innerHeight || document.documentElement.clientHeight;
      document.documentElement.style.setProperty('--vh', `${Math.max(1, Math.round(height))}px`);
      const composer = document.querySelector('.composer-area');
      const inner = document.querySelector('.inner');
      if (composer && inner) inner.style.paddingBottom = `${Math.max(155, composer.offsetHeight + 24)}px`;
    };
    syncViewport();
    global.visualViewport?.addEventListener('resize', syncViewport, { passive: true });
    global.visualViewport?.addEventListener('scroll', syncViewport, { passive: true });
    global.addEventListener('resize', syncViewport, { passive: true });
    const composer = document.querySelector('.composer-area');
    if (composer && global.ResizeObserver) new ResizeObserver(syncViewport).observe(composer);
  }


  global.AcerolaAI = { VERSION, MemoryManager, ConversationManager, ToolRouter, ActionEngine, ModelGateway, AgentCore };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installMobileRuntime, { once: true });
  } else {
    installMobileRuntime();
  }
})(window);

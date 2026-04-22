import { useState, useRef, useEffect } from 'react';
import axios from 'axios';

const QUICK_PROMPTS = [
  { icon: '🍩', label: 'Build a donut...', full: 'Build a donut with pink icing and sprinkles' },
  { icon: '🚀', label: 'Build a sci-fi...', full: 'Build a sci-fi spaceship with glowing engines' },
  { icon: '🏔️', label: 'Create a mountain...', full: 'Create a mountain landscape with snow peaks' },
  { icon: '🍎', label: 'Create a shiny...', full: 'Create a shiny red apple with a stem' },
  { icon: '💎', label: 'Make a glowing...', full: 'Make a glowing crystal gem' },
  { icon: '🟦', label: 'Make a neon...', full: 'Make a neon glowing cube' },
  { icon: '💡', label: 'Set up studio...', full: 'Set up studio lighting' },
  { icon: '🗑️', label: 'Clear the scene...', full: 'Clear the scene' },
];

export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [status, setStatus]     = useState({ groq: false, blender: false });
  const bottomRef               = useRef(null);
  const textareaRef             = useRef(null);

  useEffect(() => {
    checkHealth();
    const t = setInterval(checkHealth, 8000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function checkHealth() {
    try {
      const { data } = await axios.get('/api/health');
      setStatus({ groq: data.groq, blender: data.blender });
    } catch {
      setStatus({ groq: false, blender: false });
    }
  }

  async function send(text) {
    const t = (text || input).trim();
    if (!t || loading) return;
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    setLoading(true);

    // Add user message + loading AI message
    setMessages(prev => [
      ...prev,
      { role: 'user', text: t },
      { role: 'ai', loading: true }
    ]);

    try {
      // 1. Get code from Groq
      const { data } = await axios.post('/api/chat', {
        messages: [{ role: 'user', content: t }]
      });

      if (data.error) throw new Error(data.error);

      // Update AI message with response
      setMessages(prev => {
        const u = [...prev];
        u[u.length - 1] = { role: 'ai', text: data.text, code: data.code, blenderStatus: data.code ? 'pending' : 'none' };
        return u;
      });

      // 2. Send code to Blender
      if (data.code) {
        try {
          await axios.post('/api/blender', { code: data.code });
          setMessages(prev => {
            const u = [...prev];
            u[u.length - 1].blenderStatus = 'done';
            return u;
          });
          checkHealth();
        } catch (e) {
          setMessages(prev => {
            const u = [...prev];
            u[u.length - 1].blenderStatus = 'error';
            u[u.length - 1].blenderError = e.response?.data?.error || e.message;
            return u;
          });
        }
      }
    } catch (e) {
      setMessages(prev => {
        const u = [...prev];
        u[u.length - 1] = {
          role: 'ai',
          text: e.response?.data?.error || e.message,
          error: true,
          blenderStatus: 'none'
        };
        return u;
      });
    }

    setLoading(false);
  }

  function onKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  }

  function grow(e) {
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 130) + 'px';
  }

  return (
    <div style={S.app}>
      {/* Sidebar */}
      <aside style={S.sidebar}>
        {/* Logo */}
        <div style={S.logoWrap}>
          <div style={S.logoIcon}>🧊</div>
          <span style={S.logoText}>BlenderMind</span>
        </div>

        <div style={S.sideLabel}>QUICK PROMPTS</div>

        {QUICK_PROMPTS.map(p => (
          <button key={p.label} style={S.sideBtn} onClick={() => send(p.full)}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.06)'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
            <span style={S.sideBtnIcon}>{p.icon}</span>
            <span style={S.sideBtnLabel}>{p.label}</span>
          </button>
        ))}
      </aside>

      {/* Main */}
      <div style={S.main}>
        {/* Header */}
        <header style={S.header}>
          <div style={{ flex: 1 }} />
          <div style={S.pills}>
            <StatusPill label="Groq AI" ok={status.groq} />
            <StatusPill label="Blender" ok={status.blender} />
          </div>
        </header>

        {/* Messages */}
        <div style={S.messages}>
          {messages.length === 0 && <Welcome />}
          {messages.map((m, i) => (
            <MessageRow key={i} msg={m} />
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div style={S.inputArea}>
          <div style={S.inputBox}>
            <textarea
              ref={textareaRef}
              style={S.textarea}
              rows={1}
              value={input}
              placeholder="Describe what to build in Blender..."
              onChange={e => setInput(e.target.value)}
              onKeyDown={onKey}
              onInput={grow}
              disabled={loading}
            />
            <button
              style={{ ...S.sendBtn, opacity: loading || !input.trim() ? 0.4 : 1 }}
              onClick={() => send()}
              disabled={loading || !input.trim()}
            >
              {loading ? <LoadingRing /> : <SendIcon />}
            </button>
          </div>
          <div style={S.hint}>
            <Kbd>Enter</Kbd> send · <Kbd>Shift+Enter</Kbd> newline
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageRow({ msg }) {
  if (msg.role === 'user') {
    return (
      <div style={S.userRow}>
        <div style={S.userBubble}>{msg.text}</div>
        <div style={S.userPromptLabel}>
          <span style={S.userAvatar}>◈</span>
        </div>
      </div>
    );
  }

  return (
    <div style={S.aiRow}>
      <div style={S.aiAvatar}>✦</div>
      <div style={S.aiBubble}>
        {msg.loading ? (
          <Dots />
        ) : msg.error ? (
          <span style={{ color: '#f87171', fontSize: '0.85rem' }}>{msg.text}</span>
        ) : (
          <AiMessage msg={msg} />
        )}
      </div>
    </div>
  );
}

function AiMessage({ msg }) {
  const ok      = msg.blenderStatus === 'done';
  const err     = msg.blenderStatus === 'error';
  const pending = msg.blenderStatus === 'pending';

  return (
    <div>
      {msg.text && <p style={{ lineHeight: 1.65, marginBottom: msg.code ? 12 : 0 }}>{msg.text}</p>}
      {msg.code && (
        <div style={S.statusCard}>
          <div style={S.statusIcon}>
            {ok && <span style={{ color: '#4ade80', fontSize: 18 }}>✅</span>}
            {err && <span style={{ color: '#f87171', fontSize: 18 }}>❌</span>}
            {pending && <LoadingRing size={18} color="#a78bfa" />}
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.88rem', color: ok ? '#4ade80' : err ? '#f87171' : '#a78bfa' }}>
              {ok ? 'Built in Blender!' : err ? 'Blender not reached' : 'Sending to Blender…'}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'rgba(232,232,240,0.4)', fontFamily: 'monospace', marginTop: 2 }}>
              {ok ? 'Check your Blender viewport!' : err ? msg.blenderError : 'Executing code…'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Welcome() {
  return (
    <div style={S.welcome}>
      <div style={{ fontSize: 56, marginBottom: 16, animation: 'float 4s ease-in-out infinite' }}>🧊</div>
      <h1 style={S.welcomeTitle}>What do you want to build?</h1>
      <p style={S.welcomeSub}>Describe anything in plain English — Groq AI writes the Blender Python code and it runs live in Blender.</p>
      <style>{`@keyframes float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-10px)} }`}</style>
    </div>
  );
}

function StatusPill({ label, ok }) {
  return (
    <div style={{ ...S.pill, borderColor: ok ? 'rgba(74,222,128,0.3)' : 'rgba(248,113,113,0.2)' }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: ok ? '#4ade80' : '#f87171', display: 'inline-block', boxShadow: ok ? '0 0 6px #4ade80' : 'none', animation: ok ? 'pulse 2s ease-in-out infinite' : 'none' }} />
      {label}
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.5}}`}</style>
    </div>
  );
}

function Dots() {
  return (
    <div style={{ display: 'flex', gap: 5, alignItems: 'center', padding: '3px 0' }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: '#7c6ff7', display: 'inline-block', animation: `dot 1.2s ${i * 0.2}s ease-in-out infinite` }} />
      ))}
      <style>{`@keyframes dot{0%,60%,100%{transform:translateY(0);opacity:.4}30%{transform:translateY(-5px);opacity:1}}`}</style>
    </div>
  );
}

function LoadingRing({ size = 16, color = 'white' }) {
  return (
    <span style={{ width: size, height: size, border: `2px solid rgba(255,255,255,0.2)`, borderTopColor: color, borderRadius: '50%', display: 'inline-block', animation: 'spin .7s linear infinite' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </span>
  );
}

function SendIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M2 8L14 8M14 8L9 3M14 8L9 13" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Kbd({ children }) {
  return <kbd style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 4, padding: '1px 6px', fontSize: '0.65rem' }}>{children}</kbd>;
}

// ── Styles ───────────────────────────────────────────────────────
const S = {
  app:         { display: 'flex', height: '100vh', overflow: 'hidden' },
  sidebar:     { width: 200, flexShrink: 0, background: 'var(--sidebar)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', padding: '20px 12px', gap: 2, overflowY: 'auto' },
  logoWrap:    { display: 'flex', alignItems: 'center', gap: 9, marginBottom: 24, padding: '0 6px' },
  logoIcon:    { fontSize: 22 },
  logoText:    { fontWeight: 600, fontSize: '1rem', color: 'var(--text)' },
  sideLabel:   { fontSize: '0.6rem', letterSpacing: '0.12em', color: 'var(--subtle)', padding: '4px 8px 8px', fontWeight: 500 },
  sideBtn:     { display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 8, border: 'none', background: 'transparent', color: 'var(--muted)', fontSize: '0.8rem', textAlign: 'left', width: '100%', transition: 'background 0.15s' },
  sideBtnIcon: { fontSize: '0.95rem', flexShrink: 0 },
  sideBtnLabel:{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },

  main:        { flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg)' },
  header:      { display: 'flex', alignItems: 'center', padding: '12px 24px', borderBottom: '1px solid var(--border)', flexShrink: 0, height: 56 },
  pills:       { display: 'flex', gap: 8 },
  pill:        { display: 'flex', alignItems: 'center', gap: 6, padding: '4px 12px', borderRadius: 100, border: '1px solid', background: 'rgba(255,255,255,0.03)', fontSize: '0.72rem', color: 'var(--muted)', fontWeight: 500 },

  messages:    { flex: 1, overflowY: 'auto', padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: 20 },

  welcome:     { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', textAlign: 'center', gap: 14, padding: 40 },
  welcomeTitle:{ fontSize: '1.6rem', fontWeight: 600, color: 'var(--text)', letterSpacing: '-0.02em' },
  welcomeSub:  { fontSize: '0.85rem', color: 'var(--muted)', maxWidth: 380, lineHeight: 1.65 },

  userRow:     { display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-start', gap: 10, animation: 'msgIn .2s ease both' },
  userBubble:  { background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '16px 16px 4px 16px', padding: '10px 16px', fontSize: '0.875rem', lineHeight: 1.6, maxWidth: 560, color: 'var(--text)' },
  userAvatar:  { fontSize: 16, color: 'var(--subtle)' },
  userPromptLabel: { marginTop: 6 },

  aiRow:       { display: 'flex', alignItems: 'flex-start', gap: 12, animation: 'msgIn .2s ease both' },
  aiAvatar:    { width: 30, height: 30, borderRadius: 9, background: 'rgba(124,111,247,0.15)', border: '1px solid rgba(124,111,247,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, flexShrink: 0, marginTop: 2, color: '#a78bfa' },
  aiBubble:    { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '4px 16px 16px 16px', padding: '12px 16px', fontSize: '0.875rem', lineHeight: 1.65, maxWidth: 600 },

  statusCard:  { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)' },
  statusIcon:  { width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },

  inputArea:   { padding: '12px 32px 20px', borderTop: '1px solid var(--border)', flexShrink: 0 },
  inputBox:    { display: 'flex', alignItems: 'flex-end', gap: 10, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '10px 12px', transition: 'border-color .2s' },
  textarea:    { flex: 1, background: 'transparent', border: 'none', outline: 'none', fontSize: '0.9rem', color: 'var(--text)', resize: 'none', minHeight: 24, maxHeight: 130, lineHeight: 1.55, fontFamily: 'Inter, sans-serif' },
  sendBtn:     { width: 36, height: 36, borderRadius: 9, border: 'none', background: 'var(--accent)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all .15s', boxShadow: '0 2px 12px rgba(124,111,247,0.35)' },
  hint:        { marginTop: 7, textAlign: 'center', fontSize: '0.65rem', color: 'var(--subtle)' },
};

// global animation
const style = document.createElement('style');
style.textContent = `@keyframes msgIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }`;
document.head.appendChild(style);

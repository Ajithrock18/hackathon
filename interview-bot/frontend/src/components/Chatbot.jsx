import React, { useState, useRef } from 'react';

export default function Chatbot() {
  const [messages, setMessages] = useState([
    { id: 1, role: 'bot', text: 'Hello — minimal chat ready.' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  const postMessage = async (text) => {
    const userMsg = { id: Date.now(), role: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    try {
      const resp = await fetch('/api/converse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userInput: text })
      });
      const j = await resp.json().catch(() => ({}));
      const reply = j?.text || j?.message || 'No reply';
      setMessages(prev => [...prev, { id: Date.now()+1, role: 'bot', text: reply }]);
      // Only use the Anam SDK speak helper. If unavailable or it fails, show a clear bot message.
      if (window.__anamSpeak) {
        try {
          const r = await window.__anamSpeak(reply);
          if (!(r && r.ok)) {
            // Speak attempted but failed
            setMessages(prev => [...prev, { id: Date.now()+3, role: 'bot', text: 'Error: Anam speak failed to play audio.' }]);
          }
        } catch (e) {
          console.warn('anam speak failed', e);
          setMessages(prev => [...prev, { id: Date.now()+3, role: 'bot', text: 'Error: Anam speak threw an exception.' }]);
        }
      } else {
        // No Anam client available
        setMessages(prev => [...prev, { id: Date.now()+3, role: 'bot', text: 'Error: Anam SDK not initialized. Check ANAM_API_KEY and backend /api/anam/session.' }]);
      }
    } catch (e) {
      console.error('Converse failed', e);
      setMessages(prev => [...prev, { id: Date.now()+2, role: 'bot', text: 'Error: failed to get reply.' }]);
    } finally {
      setLoading(false);
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    postMessage(input.trim());
  };

  return (
    <div className="bg-white/5 rounded-lg p-4 h-full flex flex-col" style={{ minHeight: 400 }}>
      <div className="font-semibold mb-2">Chat</div>
      <div className="flex-1 overflow-auto mb-3 p-2" style={{ maxHeight: '60vh' }}>
        {messages.map(m => (
          <div key={m.id} className={`mb-2 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
            <div className={`inline-block px-3 py-2 rounded ${m.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-white'}`}>
              {m.text}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form onSubmit={handleSubmit} className="mt-auto flex gap-2">
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your message..." className="flex-1 px-3 py-2 rounded bg-transparent border border-gray-700" />
        <button disabled={loading || !input.trim()} className="px-4 py-2 bg-green-600 text-white rounded">Send</button>
      </form>
    </div>
  );
}

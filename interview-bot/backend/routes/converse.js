const express = require('express');
const router = express.Router();
const openai = require('../services/openaiClient');
const sessionStore = require('../services/sessionStore');
const eleven = require('../services/elevenlabsClient');

// --- Helpers ---
function capitalize(name) {
  if (!name) return name;
  return name.trim().charAt(0).toUpperCase() + name.trim().slice(1);
}

function extractName(input) {
  if (!input) return null;
  const raw = String(input).trim();
  const s = raw.replace(/\s+/g, ' ').trim();

  // If user used a comma (e.g. "I am at Beyond, Ravi"), prefer the last segment
  if (s.includes(',')) {
    const parts = s.split(',').map(p => p.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last && /^[A-Za-z\-']{2,30}$/.test(last) && !/^(human|person|someone|people)$/i.test(last)) return capitalize(last);
  }

  const m = s.match(/(?:my name is|name is|i am|i'm|im|call me)\s+([A-Za-z\-']{2,30})/i);
  if (m && m[1]) {
    const candidate = m[1].trim().replace(/[.,!?;:]$/g, '');
    const blacklist = /^(human|person|someone|people|user|candidate|app|you|me|i|they|we|us|yourself)$/i;
    const roleLike = /(engineer|developer|scientist|manager|designer|product|data|devops|qa)/i;
    if (!blacklist.test(candidate) && !roleLike.test(candidate)) return capitalize(candidate);
  }

  // fallback: one to three words not matching negative phrases or workplace tokens
  const negative = /(no idea|dont know|don't know|not sure|idk)/i;
  if (!negative.test(s) && /^[A-Za-z\-']+(\s+[A-Za-z\-']+){0,2}$/.test(s)) {
    const tokens = s.split(/\s+/);
    const cap = tokens.find(t => /^[A-Z][a-z'-]{1,29}$/.test(t));
    const blacklist = /^(human|person|someone|people|user|candidate|preparing|preparing for|data|engineer|scientist|manager|developer|you|me|i|they|we|us)$/i;
    const workplaceBlacklist = /^(work|working|company|at|beyond|here|there|consultant|inc|llc)$/i;
    if (cap && !blacklist.test(cap) && !workplaceBlacklist.test(cap)) return capitalize(cap);
    const first = tokens[0];
    if (/^[A-Za-z\-']{2,30}$/.test(first) && !blacklist.test(first) && !workplaceBlacklist.test(first)) return capitalize(first);
  }

  return null;
}

function extractRole(input) {
  if (!input) return null;
  const s = String(input).trim().toLowerCase();
  if (s.match(/data scient|data scientist/)) return 'data scientist';
  if (s.match(/software eng|software engineer|swe/)) return 'software engineer';
  if (s.match(/product man|product manager/)) return 'product manager';
  const m = s.match(/prepar(?:ing|e)d? for (?:a |an |the )?([A-Za-z\s]+)/i);
  if (m && m[1]) return m[1].trim();
  return null;
}

const SYSTEM_PROMPT = `You are Alex, a friendly, professional virtual interview coach.
- Ask the candidate for their name and role once at the start.
- Ask exactly five role-specific questions, one at a time, unless the candidate ends early.
- After each answer, provide concise actionable feedback and a numeric score (1-10).
- If the candidate says "I don't know" or is silent, provide a helpful sample answer and short teaching bullets.
- At the interview end, return a final summary listing per-question scores, strengths, three improvements, and a short motivational closing line.`;

// --- POST /api/converse ---
router.post('/', async (req, res) => {
  const { userInput, tts, useAnam } = req.body || {};
  if (!userInput) return res.status(400).json({ error: 'userInput required' });

  const sessionId = sessionStore.create(req.body.sessionId);

  // Extract & persist name/role if detected
  const maybeName = extractName(userInput);
  const maybeRole = extractRole(userInput);
  if (maybeName) sessionStore.setName(sessionId, maybeName);
  if (maybeRole) sessionStore.setRole(sessionId, maybeRole);

  const name = sessionStore.getName(sessionId) || 'Candidate';
  const role = sessionStore.getRole(sessionId) || 'unspecified';

  // Build messages with system prompt + recent history
  const history = sessionStore.getHistory(sessionId) || [];
  // Always use the canonical system prompt (no Anam-specific template additions)
  const systemContent = `${SYSTEM_PROMPT}\nCandidate name: ${name}\nRole: ${role}`;
  const messages = [ { role: 'system', content: systemContent } ];
  history.slice(-6).forEach(h => {
    if (h.question) messages.push({ role: 'assistant', content: h.question });
    if (h.answer) messages.push({ role: 'user', content: h.answer });
    if (h.evaluation?.feedback) messages.push({ role: 'assistant', content: `Feedback: ${h.evaluation.feedback}` });
  });
  messages.push({ role: 'user', content: userInput });

  try {
    const completion = await openai.chatCompletion({
      model: 'gpt-4o-mini',
      messages,
      session: { name, role },
      temperature: 0.5,
      max_tokens: 500
    });

    const botResponse = completion.choices[0].message.content.trim();

    // Attempt to parse structured JSON from bot response
    let parsedEval = null;
    try {
      const jsonMatch = botResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) parsedEval = JSON.parse(jsonMatch[0]);
    } catch {}

    // Detect next question (if included in response)
    const questionMatch = botResponse.match(/\*\*Question\s*\d+\*\*[:\s-]*([\s\S]+)/i);
    const nextQuestionText = questionMatch ? questionMatch[1].trim() : null;

    // Persist minimal history for answer turns
    const isAnswerTurn = /^(i|i'm|i am|my|yes|no|i don't|i do not)/i.test(userInput) || userInput.length < 400;
    if (isAnswerTurn) {
      const evaluation = parsedEval?.feedback ? parsedEval : null;
      sessionStore.appendHistory(sessionId, { question: nextQuestionText || null, answer: userInput, evaluation });
    }

    // Generate TTS audio if requested
    let audioBase64 = null;
    if (tts) {
      try {
        const buf = await eleven.textToSpeechBuffer(botResponse, false);
        audioBase64 = buf?.toString('base64') || null;
      } catch (e) {
        console.warn('TTS generation failed', e?.message || e);
        audioBase64 = null;
      }
    }

    res.json({
      sessionId,
      text: botResponse,
      question: nextQuestionText,
      audio: audioBase64,
      name,
      role
    });
  } catch (err) {
    console.error('Converse error', err);
    res.status(500).json({ error: 'Conversation generation failed' });
  }
});

// --- POST /api/converse/reset ---
router.post('/reset', (req, res) => {
  const { sessionId } = req.body;
  if (!sessionId) return res.status(400).json({ error: 'sessionId required to reset' });
  sessionStore.resetInterview(sessionId);
  res.json({ message: 'Conversation reset', sessionId });
});

module.exports = router;

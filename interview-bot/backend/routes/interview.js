const express = require('express');
const router = express.Router();
const sessionStore = require('../services/sessionStore');
const openai = require('../services/openaiClient');

// --- Helper Functions ---
function capitalize(name) {
  if (!name) return name;
  return name.trim().charAt(0).toUpperCase() + name.trim().slice(1);
}

function extractName(input) {
  if (!input) return null;
  const raw = input.trim();
  const s = raw.replace(/\s+/g, ' ').trim();

  // If user used a comma (e.g. "I am human, Ravi"), prefer the last segment
  if (s.includes(',')) {
    const parts = s.split(',').map(p => p.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last && /^[A-Za-z\-']{2,30}$/.test(last) && !/^(human|person|someone|people)$/i.test(last)) return capitalize(last);
  }

  // explicit patterns: "my name is X", "i am X", "i'm X", "name is X"
  const m = s.match(/(?:my name is|name is|i am|i'm|im|call me)\s+([A-Za-z\-']{2,30})(?:\b|\s|\.|\,)/i);
  if (m && m[1]) {
    let candidate = m[1].trim();
    candidate = candidate.replace(/[.,!?;:]$/g, '');
    const blacklist = /^(human|person|someone|people|user|candidate|app|you|me|i|they|we|us|yourself)$/i;
    const roleLike = /(engineer|developer|scientist|manager|designer|product|data|devops|qa)/i;
    if (!blacklist.test(candidate) && !roleLike.test(candidate)) return capitalize(candidate);
  }

  // fallback: if input is one to three words and not a negative phrase, accept a plausible name
  const negative = /(no idea|dont know|don't know|i have no idea|not sure|idk|i'm not sure|i am not sure)/i;
  if (!negative.test(s) && /^[A-Za-z\-']+(\s+[A-Za-z\-']+){0,2}$/.test(s)) {
    const tokens = s.split(/\s+/);
    // prefer capitalized token or the first token if it looks like a name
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
  let s = input.trim().replace(/\b\d+(st|nd|rd|th)?\b/gi, '').replace(/\s+/g, ' ').toLowerCase();

  // Direct match
  const direct = /(software engineer|product manager|data scientist|backend engineer|frontend engineer|devops|designer|qa)/i;
  const m = s.match(direct);
  if (m) return m[0];

  // Fuzzy match
  if (s.includes('data scient') || s.includes('datascient')) return 'data scientist';
  if (s.includes('product man') || s.includes('prod manager')) return 'product manager';
  if (s.includes('software eng') || s.includes('swe') || s.includes('software developer')) return 'software engineer';

  // Pattern: "preparing for X"
  const m2 = s.match(/prepar(?:ing|e)d? for (?:a |an |the )?([A-Za-z\s]+)/i);
  if (m2 && m2[1]) {
    const candidate = m2[1].trim().toLowerCase();
    const pick = candidate.match(direct);
    return pick ? pick[0] : candidate;
  }

  return null;
}

// --- POST /start ---
router.post('/start', (req, res) => {
  const { input } = req.body || {};
  const sessionId = sessionStore.create(req.body.sessionId);

  const name = extractName(input) || sessionStore.getName(sessionId);
  const role = extractRole(input) || sessionStore.getRole(sessionId);

  if (name) sessionStore.setName(sessionId, name);
  if (role) sessionStore.setRole(sessionId, role);

  // Logic for determining next question
  let question = '';
  if (name && role) {
    question = `Excellent, ${name}. You're preparing for the ${role} role. Let's begin the mock interview.` +
      ` First, please give a concise professional introduction (about 60–90 seconds) covering your background, most relevant experience, and why you're a good fit for the ${role} role.`;
  } else if (name && !role) {
    question = `Nice to meet you, ${name}! What role are you preparing for today? For example, software engineer, product manager, or data scientist.`;
  } else if (!name && role) {
    const asks = sessionStore.incrementNameAsk(sessionId);
    if (asks >= 2) {
      sessionStore.setName(sessionId, 'Candidate');
      question = `Alright — I'll call you Candidate. You're preparing for ${role}. Let's begin the mock interview.` +
        ` First, please give a concise professional introduction (about 60–90 seconds).`;
    } else {
      question = `I didn't catch a name there — could you tell me your first name? You're preparing for ${role}, by the way.`;
    }
  } else {
    question = `Hello! I'm Lana AI, your virtual interview prep agent. What's your name?`;
  }

  res.json({ sessionId, name: sessionStore.getName(sessionId) || null, role: sessionStore.getRole(sessionId) || null, question });
});

// --- POST /end ---
router.post('/end', async (req, res) => {
  try {
    const sessionId = req.body.sessionId;
    const name = sessionStore.getName(sessionId) || 'Candidate';
    const role = sessionStore.getRole(sessionId) || 'unspecified';
    const totalScore = sessionStore.getScore(sessionId) || 0;
    const history = sessionStore.getHistory(sessionId) || [];

    const summaryPrompt = `You are Lana AI. Given the following interview interactions and scores, produce a concise final summary with an overall percentage score (out of 5 questions), a list of strengths, 3 areas for improvement, and a short motivational closing sentence. Interactions:\n${JSON.stringify(history, null, 2)}`;

    const completion = await openai.chatCompletion({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: summaryPrompt }],
      session: { name, role }
    });

    const finalSummary = completion.choices[0].message.content.trim();
    res.json({ sessionId, name, role, totalScore, finalSummary });
  } catch (err) {
    console.error('Failed to finalize interview', err);
    res.status(500).json({ error: 'Failed to finalize interview' });
  }
});

module.exports = router;

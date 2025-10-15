const express = require('express');
const router = express.Router();
const openai = require('../services/openaiClient');
const sessionStore = require('../services/sessionStore');

router.post('/', async (req, res) => {
  const role = req.query.role || req.body.role || 'Data Scientist';

  try {
    const sessionId = req.body.sessionId;
    if (!sessionId) return res.status(400).json({ error: 'sessionId required' });

    const sessionName = sessionStore.getName(sessionId) || 'Candidate';
    const qIndex = sessionStore.getQuestionIndex(sessionId) || 0;
    const history = sessionStore.getHistory(sessionId) || [];

    // End interview after 5 questions
    if (qIndex >= 5) return res.json({ question: null, finished: true });

    // Build history snippet for context
    const historySnippet = history
      .slice(-3)
      .map(h => `Q: ${h.question}\nA: ${h.answer}\nEval: ${JSON.stringify(h.evaluation)}`)
      .join('\n---\n');

    const prompt = `You are an expert interviewer for the ${role} role. The candidate's name is ${sessionName}.
Use recent interactions to adapt the next question.
Recent interactions:
${historySnippet}

Now generate a single concise, role-appropriate question that progresses the interview (do not repeat previous questions). 
Keep it clear and slightly challenging. Return ONLY the question.`;

    const completion = await openai.chatCompletion({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      session: { name: sessionName, role }
    });

    const question = completion.choices[0].message.content.trim();

    // Persist question index
    sessionStore.incrementQuestionIndex(sessionId);

    res.json({
      question,
      finished: false,
      questionIndex: qIndex + 1
    });
  } catch (err) {
    console.error('Question generation error:', err);
    res.status(500).json({ error: 'Failed to generate question' });
  }
});

module.exports = router;

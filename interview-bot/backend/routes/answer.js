const express = require('express');
const router = express.Router();
const openai = require('../services/openaiClient');
const sessionStore = require('../services/sessionStore');

// Helper to detect "I don't know" phrases
const dontKnowPattern = /\b(i don'?t know|dont know|no idea|idk|not sure|i have no idea)\b/i;

// Generate TTS placeholder function (replace with actual ElevenLabs API call)
async function generateTTS(text) {
  // TODO: integrate ElevenLabs API here
  return null; // return base64 string of audio
}

router.post('/', async (req, res) => {
  const { answer, question, role } = req.body;
  try {
    const sessionId = req.body.sessionId;
    const name = sessionStore.getName(sessionId);
    const roleFromStore = sessionStore.getRole(sessionId) || role;

    let evaluation = {};
    let sampleAnswer = null;
    let audioBase64 = null;

    // Handle "I don't know" responses
    if (dontKnowPattern.test(String(answer || ''))) {
      const samplePrompt = `You are Lana AI, an interview coach.
Question: "${question}"
Candidate answer: "${answer || ''}" indicating they don't know.
Return JSON with keys:
- sampleAnswer (2-4 sentences, first-person)
- teaching (array of 3 short bullets)
- feedback (concise professional sentence)
- score (1 or 2)`;

      const sampleResp = await openai.chatCompletion({
  // Using 'gpt-4o-mini' here for evaluation — swap to another model in env or code if you need different behavior
  model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: samplePrompt }],
        session: { name, role: roleFromStore },
      });

      try {
        evaluation = JSON.parse(sampleResp.choices[0].message.content.trim());
      } catch {
        evaluation = {
          sampleAnswer: 'Briefly explain the main idea and an example.',
          teaching: ['Explain the core idea.', 'Give one example.', 'Suggest next steps.'],
          feedback: 'You indicated you did not know this; practice core concepts.',
          score: 1,
        };
      }

      // Persist
      sessionStore.addScore(sessionId, evaluation.score || 1);
      sessionStore.appendHistory(sessionId, { question, answer, evaluation });

      audioBase64 = await generateTTS(evaluation.feedback);

      return res.json({
        ...evaluation,
        clarificationNeeded: true,
        nextQuestion: null,
        summary: null,
        interviewComplete: false,
        audio: audioBase64,
      });
    }

    // Standard evaluation
    const evalPrompt = `You are a professional interviewer.
Question: "${question}"
Candidate answer: "${answer || ''}"
Role: "${roleFromStore || 'unspecified'}"
Respond ONLY with valid JSON:
{
  "score": number (1-5),
  "feedback": string,
  "paraphrase": string,
  "teaching": [string],
  "clarificationNeeded": boolean,
  "nextQuestion": string|null,
  "summary": string|null
}`;

    const evalCompletion = await openai.chatCompletion({
  // Using 'gpt-4o-mini' here for evaluation — swap if you have a different preferred model
  model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: evalPrompt }],
      session: { name, role: roleFromStore },
      temperature: 0.2,
      max_tokens: 350,
    });

    try {
      evaluation = JSON.parse(evalCompletion.choices[0].message.content.trim());
    } catch {
      evaluation = {
        score: 1,
        feedback: 'The candidate did not provide a substantive answer.',
        paraphrase: '',
        teaching: ['Explain the core concept briefly.'],
        clarificationNeeded: true,
        nextQuestion: null,
        summary: null,
      };
    }

    // Persist
    sessionStore.addScore(sessionId, evaluation.score || 0);
    sessionStore.appendHistory(sessionId, { question, answer, evaluation });

    // Generate sample answer if score is low or clarification needed
    if ((evaluation.score || 0) <= 2 || evaluation.clarificationNeeded) {
      const samplePrompt = `Provide a concise (2-3 sentence) model answer to the question: "${question}" tailored for a ${roleFromStore} candidate, written in first person.`;
      try {
        const sampleCompletion = await openai.chatCompletion({
          // Using 'gpt-4o-mini' here for evaluation — swap if necessary
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: samplePrompt }],
          session: { name, role: roleFromStore },
        });
        sampleAnswer = sampleCompletion.choices[0].message.content.trim();
      } catch {}
    }

    // Generate TTS for feedback
    audioBase64 = await generateTTS(evaluation.feedback);

    // Check if interview should end
    const qIndex = sessionStore.getQuestionIndex(sessionId) || 0;
    if (qIndex >= 5) {
      const history = sessionStore.getHistory(sessionId) || [];
      const summaryPrompt = `You are Lana AI. Based on the interview history and scores, produce a concise final summary with overall score, strengths, areas for improvement, and motivational closing. Interactions:\n${JSON.stringify(history, null, 2)}`;
      const summaryCompletion = await openai.chatCompletion({
  // Using 'gpt-4o-mini' here for evaluation — swap if necessary
  model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: summaryPrompt }],
        session: { name, role: roleFromStore },
      });
      const finalSummary = summaryCompletion.choices[0].message.content.trim();

      return res.json({
        ...evaluation,
        interviewComplete: true,
        totalScore: sessionStore.getScore(sessionId),
        finalSummary,
        sampleAnswer,
        audio: audioBase64,
      });
    }

    // Otherwise continue
    res.json({
      ...evaluation,
      interviewComplete: false,
      sampleAnswer,
      audio: audioBase64,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'OpenAI evaluation failed' });
  }
});

module.exports = router;

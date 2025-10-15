const express = require('express');
const router = express.Router();
const openai = require('../services/openaiClient');
const elevenlabs = require('../services/elevenlabsClient');

router.post('/', async (req, res) => {
  const { answer, role, tts } = req.body;
  if (!answer) return res.status(400).json({ error: 'answer required' });

  try {
    const prompt = `You are an interviewer. For the role of ${role || 'Data Scientist'}, evaluate the candidate answer below:
Answer: """${answer}"""
Rate it on a scale of 1-10, provide concise feedback, and list 1-3 actionable improvement points.
Return strictly as JSON with keys: score (number), feedback (string), improvements (array of strings).`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are an interviewer providing numeric scores and actionable feedback.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.0,
      max_tokens: 250
    });

    const reply = completion.choices[0].message.content.trim();

    // Parse JSON safely
    let parsed = null;
    try {
      parsed = JSON.parse(reply);
    } catch {
      // Fallback: simple heuristic parsing
      const scoreMatch = reply.match(/Score[:\s]*([0-9]{1,2})/i);
      const score = scoreMatch ? Number(scoreMatch[1]) : null;
      parsed = { score, feedback: reply, improvements: [] };
    }

    // Optionally generate TTS audio if requested
    let audioBase64 = null;
    if (tts) {
      try {
        const buf = await elevenlabs.textToSpeechBuffer(reply, false);
        audioBase64 = buf?.toString('base64') || null;
      } catch (e) {
        console.warn('TTS generation failed', e?.message || e);
        audioBase64 = null;
      }
    }

    res.json({
      ...parsed,
      audio: audioBase64
    });
  } catch (err) {
    console.error('Evaluation error', err);
    res.status(500).json({ error: 'Evaluation failed' });
  }
});

module.exports = router;

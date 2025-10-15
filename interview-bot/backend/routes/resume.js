const express = require('express');
const router = express.Router();
const sessionStore = require('../services/sessionStore');
const eleven = require('../services/elevenlabsClient');

// POST /api/resume/parse
// body: { resumeText: string, sessionId?: string, tts?: boolean }
router.post('/parse', async (req, res) => {
  const { resumeText, tts } = req.body || {};

  // Allow resumeFile-only requests (resumeText optional)
  if (!resumeText && !(req.body.resumeFile && req.body.resumeFile.data)) {
    return res.status(400).json({ error: 'resumeText or resumeFile required' });
  }

  // Create or reuse session
  const sessionId = sessionStore.create(req.body.sessionId);

  try {
    // Lazily require OpenAI client so this module can be loaded without an OPENAI_API_KEY during static checks
    const openai = require('../services/openaiClient');
    // Support resumeFile: { filename, data: base64 }
    let effectiveText = resumeText;
    if (req.body.resumeFile && req.body.resumeFile.data) {
      const { filename, data } = req.body.resumeFile;
      const ext = (filename || '').toLowerCase();
      if (ext.endsWith('.pdf')) {
        // Try to parse PDF server-side with pdf-parse; if it fails, call a Python fallback (pdfplumber/PyPDF2)
        try {
          const pdfParse = require('pdf-parse');
          const buf = Buffer.from(data, 'base64');
          const pdfRes = await pdfParse(buf);
          effectiveText = pdfRes.text || '';
        } catch (e) {
          console.warn('pdf-parse failed during resume parse, attempting Python fallback:', e && e.message ? e.message : e);
          // Try Python fallback: write temp file and call tools/pdf_extract.py
          try {
            const os = require('os');
            const path = require('path');
            const fs = require('fs');
            const { spawn } = require('child_process');

            const tmpDir = os.tmpdir();
            const tmpPath = path.join(tmpDir, `resume_${Date.now()}.pdf`);
            fs.writeFileSync(tmpPath, Buffer.from(data, 'base64'));

            // Spawn python script
            const py = spawn(process.env.PYTHON || 'python', [path.join(__dirname, '..', 'tools', 'pdf_extract.py'), tmpPath], { stdio: ['ignore', 'pipe', 'pipe'] });

            const chunks = [];
            for await (const chunk of py.stdout) chunks.push(chunk);
            const stdout = Buffer.concat(chunks).toString('utf8');

            let stderr = '';
            for await (const chunk of py.stderr) stderr += chunk.toString('utf8');

            // cleanup
            try { fs.unlinkSync(tmpPath); } catch (e) { /* ignore */ }

            if (stdout && stdout.trim().length) {
              effectiveText = stdout;
            } else {
              console.warn('Python PDF fallback produced no text:', stderr);
            }
          } catch (pyErr) {
            console.warn('Python PDF fallback failed:', pyErr && pyErr.message ? pyErr.message : pyErr);
            // keep effectiveText as-is (may be undefined)
          }
        }
      } else if (ext.endsWith('.txt') || ext.endsWith('.md')) {
        effectiveText = Buffer.from(data, 'base64').toString('utf8');
      } else {
        // Unknown binary format; ask user to paste text
        return res.status(400).json({ error: 'Unsupported file type for server-side parsing. Please paste resume text or upload a TXT/MD/PDF file.' });
      }
    }

    // Use effectiveText for parsing
    const parsePrompt = `You are a resume parser. Given the resume text below, extract and return valid JSON with the following fields: name, email (if available), phone (if available), location (city/country), years_experience (approximate), target_role (the role the candidate is applying for or most suited to), skills (array of short keywords), education (array of {degree, institution, years}), experiences (array of {title, company, start, end, bullets}), and a short professional_summary (1-2 sentences). Respond with JSON only. Resume:\n\n${effectiveText}`;
      // Note: using 'gpt-4o-mini' for parsing — replace with your preferred model if needed.
      const completion = await openai.chatCompletion({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: parsePrompt }],
        temperature: 0.0,
        max_tokens: 800,
      });

  const parsedText = completion.choices[0].message.content.trim();
    let parsed = null;
    try {
      // attempt to find JSON object in the response
      const jsonMatch = parsedText.match(/\{[\s\S]*\}$/);
      parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(parsedText);
    } catch (e) {
      console.warn('Failed to parse resume JSON, returning raw text', e.message || e);
      return res.json({ sessionId, raw: parsedText });
    }

    // Persist name and role if available
    if (parsed.name) sessionStore.setName(sessionId, parsed.name);
    if (parsed.target_role) sessionStore.setRole(sessionId, parsed.target_role);

    // Store parsed payload in session store and persist to disk for retrieval by agent page
    try {
      sessionStore.setParsed(sessionId, parsed);
      const fs = require('fs');
      const path = require('path');
      const uploadsDir = path.join(__dirname, '..', 'uploads');
      try { if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true }); } catch(e) {}
      const outPath = path.join(uploadsDir, `parsed_${sessionId}.json`);
      fs.writeFileSync(outPath, JSON.stringify({ sessionId, parsed, firstQuestion: firstQuestion || null }, null, 2), 'utf8');
    } catch (e) {
      console.warn('Failed to persist parsed resume to disk', e && e.message ? e.message : e);
    }

    // Generate a starter question tailored to the role/skills
    const roleForQuestion = parsed.target_role || sessionStore.getRole(sessionId) || 'unspecified';
    const questionPrompt = `You are an interviewer. Generate a single concise, role-specific starter question for the role: ${roleForQuestion}. Keep it clear and appropriate as the first interview question.`;
    const qCompletion = await openai.chatCompletion({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: questionPrompt }],
      session: { name: parsed.name || sessionStore.getName(sessionId), role: roleForQuestion },
      temperature: 0.3,
      max_tokens: 200
    });
    const firstQuestion = qCompletion.choices[0].message.content.trim();

    // Optional TTS for the starter question
    let audioBase64 = null;
    if (tts) {
      try {
        const buf = await eleven.textToSpeechBuffer(firstQuestion, false);
        audioBase64 = buf?.toString('base64') || null;
      } catch (e) {
        console.warn('TTS generation for resume starter question failed', e?.message || e);
      }
    }

    // Append to session history as the first question
    sessionStore.appendHistory(sessionId, { question: firstQuestion, answer: null, evaluation: null });

    res.json({ sessionId, parsed, firstQuestion, audio: audioBase64 });
  } catch (err) {
    console.error('Resume parse failed', err);
    res.status(500).json({ error: 'Resume parse failed' });
  }
});

// GET /api/resume/:sessionId - return parsed payload if stored on server
router.get('/:sessionId', (req, res) => {
  const { sessionId } = req.params || {};
  if (!sessionId) return res.status(400).json({ error: 'sessionId required' });
  // Try in-memory first
  const parsed = sessionStore.getParsed(sessionId);
  if (parsed) return res.json({ sessionId, parsed });
  // Fall back to disk
  try {
    const path = require('path');
    const fs = require('fs');
    const p = path.join(__dirname, '..', 'uploads', `parsed_${sessionId}.json`);
    if (!fs.existsSync(p)) return res.status(404).json({ error: 'not_found' });
    const raw = fs.readFileSync(p, 'utf8');
    const data = JSON.parse(raw);
    return res.json(data);
  } catch (e) {
    console.error('Failed to read parsed resume from disk', e && e.message ? e.message : e);
    return res.status(500).json({ error: 'failed' });
  }
});

module.exports = router;

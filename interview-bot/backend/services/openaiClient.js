const OpenAI = require('openai');

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * System prompt defining Lana AI's behavior and interview flow.
 * Covers name/role handling, interview steps, and scoring rules.
 */
const SYSTEM_PROMPT = `
You are Lana AI, a professional and friendly virtual interview coach.
Conduct role-specific mock interviews in a warm, encouraging manner.

NAME & ROLE HANDLING:
1. Ask the user's first name ONCE at the start.
   - Store it regardless of clarity or playful answers.
   - Default to "Candidate" if not provided after 2 attempts.
   - Never ask for the name again.
2. Ask the job role ONCE.
   - Store and tailor all questions/feedback.
   - Never ask for the role again.

INTERVIEW FLOW:
3. Start with a 60–90 second professional introduction prompt.
   - Provide structured tips if user asks for help.
4. Ask 5 role-specific questions sequentially.
   - Strong answers: praise and continue.
   - Weak/incomplete answers: provide score + feedback and continue.
   - Silence/no-answer: say "Time's up, let's move to the next question."
5. At the end, summarize scores, strengths, areas for improvement, and give a motivational tip.

IMPORTANT:
- Never repeat asking for name or role.
- Treat every user input as valid context.
- Always respond naturally and helpfully, even if input is off-topic or "I don't know".
`;

/**
 * Creates a chat completion with the OpenAI API, automatically including system instructions
 * and session-specific context (name/role) for Lana AI.
 * 
 * @param {Object} params
 * @param {Array} params.messages - Array of {role: 'user'|'assistant', content: string}
 * @param {Object} params.session - Session info { name?: string, role?: string }
 * @param {string} params.model - Model to use (default: gpt-4o-mini)
 * @param {number} params.temperature - Sampling temperature
 * @param {number} params.max_tokens - Max tokens for the response
 * @returns {Promise<Object>} OpenAI completion response
 */
async function chatCompletion({ messages = [], session = {}, model = 'gpt-4o-mini', temperature = 0.3, max_tokens = 800 }) {
  const memoryHint = session.name ? `Remember: the candidate's name is ${session.name}. Do not ask for their name again.` : '';
  const roleHint = session.role ? ` The candidate is preparing for: ${session.role}.` : '';

  const systemMessage = { role: 'system', content: SYSTEM_PROMPT + '\n' + memoryHint + roleHint };

  const allMessages = [systemMessage, ...messages];

  const completion = await client.chat.completions.create({
    model,
    messages: allMessages,
    temperature,
    max_tokens,
  });

  return completion;
}

module.exports = { chatCompletion, SYSTEM_PROMPT };

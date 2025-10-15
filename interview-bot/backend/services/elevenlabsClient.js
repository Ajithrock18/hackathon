const axios = require('axios');

// ElevenLabs API key and default voice (Rachel, female)
const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY;
const DEFAULT_VOICE = process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
const RACHEL_VOICE = '21m00Tcm4TlvDq8ikWAM'; // Rachel (female)

/**
 * Internal helper to call ElevenLabs API
 * @param {string} url 
 * @param {object} body 
 * @param {object} headers 
 */
async function _callEleven(url, body, headers) {
  return axios.post(url, body, { responseType: 'arraybuffer', headers, timeout: 30000 });
}

/**
 * Convert text to speech using ElevenLabs TTS
 * @param {string} text 
 * @param {boolean} forceFemale - optionally force Rachel voice
 * @returns {Buffer} - audio buffer
 */
async function textToSpeechBuffer(text, forceFemale = false) {
  if (!ELEVEN_KEY) throw new Error('ElevenLabs API key not configured');

  const voiceId = forceFemale ? RACHEL_VOICE : DEFAULT_VOICE;

  // Debug info (partial key to avoid exposing secrets)
  console.debug(`[elevenlabsClient] Using voiceId=${voiceId} keyPrefix=${ELEVEN_KEY.slice(0, 8)}`);

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;
  const body = {
    text,
    model_id: 'eleven_monolingual_v1',
    voice_settings: {
      stability: 0.71,
      similarity_boost: 0.5,
      style: 0.0,
      use_speaker_boost: true,
    },
  };

  const headers = { 
    'xi-api-key': ELEVEN_KEY, 
    'Content-Type': 'application/json', 
    Accept: 'audio/mpeg' 
  };

  try {
    const resp = await _callEleven(url, body, headers);
    return Buffer.from(resp.data);
  } catch (err) {
    const status = err.response ? err.response.status : 'no-response';
    console.warn('ElevenLabs TTS failed:', status, err.message);
    throw err;
  }
}

/**
 * Verify ElevenLabs API key
 * @returns {object} - { ok: boolean, method?: string, status?: number, detail?: any }
 */
async function verifyApiKey() {
  if (!ELEVEN_KEY) return { ok: false, error: 'no_key' };

  const url = 'https://api.elevenlabs.io/v1/voices';
  try {
    await axios.get(url, { headers: { 'xi-api-key': ELEVEN_KEY } });
    return { ok: true, method: 'xi-api-key' };
  } catch (err) {
    const status = err.response ? err.response.status : 'no-response';
    return { ok: false, status, detail: err.response ? err.response.data : err.message };
  }
}

module.exports = { textToSpeechBuffer, verifyApiKey };

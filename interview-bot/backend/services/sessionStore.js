const crypto = require('crypto');

const sessions = new Map();

/**
 * Ensure a session exists for a given ID; create if missing.
 * @param {string} id
 * @returns {Object|null} Session object
 */
function ensureSession(id) {
  if (!id) return null;
  if (!sessions.has(id)) {
    sessions.set(id, {
      name: null,
      role: null,
      // parsed resume payload (if any)
      parsed: null,
      nameAskCount: 0,
      roleAskCount: 0,
      questionIndex: 0,
      score: 0,
      history: [],
      created: Date.now(),
    });
  }
  return sessions.get(id);
}

module.exports = {
  /** Create a new session or reuse existing ID */
  create(sessionId) {
    const id = sessionId || crypto.randomBytes(8).toString('hex');
    ensureSession(id);
    return id;
  },

  /** Name handling */
  setName(id, name) {
    const s = ensureSession(id);
    if (s) {
      s.name = name;
      s.nameAskCount = 0; // reset ask counter
    }
  },
  getName(id) {
    const s = ensureSession(id);
    return s ? s.name : null;
  },
  incrementNameAsk(id) {
    const s = ensureSession(id);
    if (s) s.nameAskCount++;
    return s ? s.nameAskCount : 0;
  },
  getNameAskCount(id) {
    const s = ensureSession(id);
    return s ? s.nameAskCount : 0;
  },

  /** Role handling */
  setRole(id, role) {
    const s = ensureSession(id);
    if (s) {
      s.role = role;
      s.roleAskCount = 0; // reset ask counter
    }
  },
  getRole(id) {
    const s = ensureSession(id);
    return s ? s.role : null;
  },
  incrementRoleAsk(id) {
    const s = ensureSession(id);
    if (s) s.roleAskCount++;
    return s ? s.roleAskCount : 0;
  },
  getRoleAskCount(id) {
    const s = ensureSession(id);
    return s ? s.roleAskCount : 0;
  },

  /** Interview state */
  incrementQuestionIndex(id) {
    const s = ensureSession(id);
    if (s) s.questionIndex = (s.questionIndex || 0) + 1;
    return s ? s.questionIndex : 0;
  },
  getQuestionIndex(id) {
    const s = ensureSession(id);
    return s ? s.questionIndex : 0;
  },
  addScore(id, value) {
    const s = ensureSession(id);
    if (s) s.score = (s.score || 0) + (Number(value) || 0);
    return s ? s.score : 0;
  },
  getScore(id) {
    const s = ensureSession(id);
    return s ? s.score : 0;
  },

  /** Interview history */
  appendHistory(id, entry) {
    const s = ensureSession(id);
    if (s) {
      if (!Array.isArray(s.history)) s.history = [];
      s.history.push(entry);
    }
  },
  getHistory(id) {
    const s = ensureSession(id);
    return s ? s.history : [];
  },

  /** Reset interview state for a session */
  resetInterview(id) {
    const s = ensureSession(id);
    if (s) {
      s.questionIndex = 0;
      s.score = 0;
      s.history = [];
      s.nameAskCount = 0;
      s.roleAskCount = 0;
    }
  },

  /** Parsed resume handling (store small parsed payload in-memory) */
  setParsed(id, parsedObj) {
    const s = ensureSession(id);
    if (s) s.parsed = parsedObj;
  },
  getParsed(id) {
    const s = ensureSession(id);
    return s ? s.parsed : null;
  },

  /** Expose raw session map for debugging */
  _raw: sessions,
};

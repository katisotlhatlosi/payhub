const crypto = require('crypto');

function generateId(prefix) {
  const randomSuffix = crypto.randomBytes(12).toString('hex');
  return prefix ? `${prefix}_${randomSuffix}` : randomSuffix;
}

module.exports = {
  generateId,
};

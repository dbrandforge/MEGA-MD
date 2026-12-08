import { GUESS_QUESTIONS, GUESS_DIFFICULTIES } from '../data/guessQuestions.js';

const releaseAudit = process.argv.includes('--release');
const errors = [];
const ids = new Set();
const prompts = new Set();
const answers = new Map();
const stats = {
  total: GUESS_QUESTIONS.length,
  difficulty: {},
  region: {},
  category: {},
  reviewStatus: {}
};

const normalize = value => String(value || '').normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ').trim().replace(/\s+/g, ' ');

for (const question of GUESS_QUESTIONS) {
  if (!question.id || ids.has(question.id)) errors.push('Missing or duplicate question ID: ' + question.id);
  ids.add(question.id);
  const prompt = normalize(question.prompt);
  if (!prompt || prompts.has(prompt)) errors.push('Missing or duplicate prompt: ' + question.id);
  prompts.add(prompt);
  if (!question.answer || !Array.isArray(question.acceptedAnswers) || !Array.isArray(question.hints)) {
    errors.push('Invalid answer/alias/hint schema: ' + question.id);
  } else {
    if (question.acceptedAnswers.some(alias => !String(alias).trim())) {
      errors.push('Blank accepted-answer alias: ' + question.id);
    }
    if (question.hints.length < 2 || question.hints.some(hint => !String(hint).trim())) {
      errors.push('Question requires at least two non-empty hints: ' + question.id);
    }
  }
  if (!GUESS_DIFFICULTIES.includes(question.difficulty)) errors.push('Unknown difficulty: ' + question.id);
  if (!['nigeria', 'international'].includes(question.region)) errors.push('Unknown region: ' + question.id);
  if (!question.category) errors.push('Missing category: ' + question.id);
  if (question.reviewStatus !== 'initial-seed' && question.reviewStatus !== 'editorially-reviewed') {
    errors.push('Invalid editorial review status: ' + question.id);
  }
  if (question.reviewStatus === 'editorially-reviewed' &&
      !(String(question.sourceUrl || '').startsWith('https://') || String(question.sourceUrl || '').startsWith('http://'))) {
    errors.push('Editorially reviewed question is missing a valid source URL: ' + question.id);
  }
  stats.reviewStatus[question.reviewStatus] = (stats.reviewStatus[question.reviewStatus] || 0) + 1;
  if (releaseAudit && question.reviewStatus !== 'editorially-reviewed') {
    errors.push('Question has not passed editorial review: ' + question.id);
  }
  stats.difficulty[question.difficulty] = (stats.difficulty[question.difficulty] || 0) + 1;
  stats.region[question.region] = (stats.region[question.region] || 0) + 1;
  stats.category[question.category] = (stats.category[question.category] || 0) + 1;

  const answerKey = normalize(question.answer);
  const prior = answers.get(answerKey) || [];
  prior.push(question.id);
  answers.set(answerKey, prior);
}

for (const [answer, questionIds] of answers) {
  if (answer && questionIds.length > 8) {
    errors.push('Answer appears unusually often (' + questionIds.length + '): ' + answer);
  }
}

if (releaseAudit) {
  if (stats.total <= 1000) errors.push('Release requires more than 1,000 unique questions; found ' + stats.total);
  for (const difficulty of GUESS_DIFFICULTIES) {
    if ((stats.difficulty[difficulty] || 0) < 200) {
      errors.push('Release requires at least 200 questions at ' + difficulty + '; found ' + (stats.difficulty[difficulty] || 0));
    }
  }
  if ((stats.region.nigeria || 0) < Math.ceil(stats.total * 0.75)) {
    errors.push('Release bank must remain at least 75% Nigeria-focused.');
  }
}

console.log(JSON.stringify({ ...stats, releaseAudit, errors }, null, 2));
if (errors.length) process.exitCode = 1;

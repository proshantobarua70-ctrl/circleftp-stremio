const { CATS } = require('./common');
const genres = Object.values(CATS);
const extra = [
  { name: 'genre', options: genres, isRequired: false },
  { name: 'search', isRequired: false },
  { name: 'skip', isRequired: false }
];

module.exports = {
  id: 'community.circleftp.bdix',
  version: '1.0.0',
  name: 'Circle FTP (BDIX)',
  description: 'Circle FTP movies & series (BDIX network lagbe playback er jonno)',
  resources: ['catalog', 'meta', 'stream'],
  types: ['movie', 'series'],
  idPrefixes: ['circleftp:'],
  catalogs: [
    { type: 'movie', id: 'circleftp-movies', name: 'Circle FTP Movies', extra },
    { type: 'series', id: 'circleftp-series', name: 'Circle FTP Series', extra }
  ],
  behaviorHints: { configurable: false }
};

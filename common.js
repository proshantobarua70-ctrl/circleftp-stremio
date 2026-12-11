const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SHARDS = 64;

const MAIN_HOST = 'http://new.circleftp.net:5000';
const API_HOSTS = process.env.API_HOST ? [process.env.API_HOST] : [MAIN_HOST, 'http://15.1.1.50:5000'];

// CloudStream provider er mainPage category gulo (id -> name)
const CATS = {
  '80': 'Featured',
  '6': 'English Movies',
  '9': 'English & Foreign TV Series',
  '22': 'Dubbed TV Series',
  '2': 'Hindi Movies',
  '5': 'Hindi TV Serials',
  '238': 'Indian TV Show',
  '7': 'English & Foreign Hindi Dubbed Movies',
  '8': 'Foreign Language Movies',
  '3': 'South Indian Dubbed Movies',
  '4': 'South Indian Movies',
  '1': 'Animation Movies',
  '20': 'Animation Dubbed Movies',
  '21': 'Anime Series',
  '85': 'Documentary',
  '15': 'WWE',
  '251': 'English & Hindi Awards Shows'
};

// CloudStream er linkToIp() er hubohu map
const IP_MAP = {
  'index.circleftp.net': '15.1.4.2',
  'index2.circleftp.net': '15.1.4.5',
  'index1.circleftp.net': '15.1.4.9',
  'ftp3.circleftp.net': '15.1.4.7',
  'ftp4.circleftp.net': '15.1.1.5',
  'ftp5.circleftp.net': '15.1.1.15',
  'ftp6.circleftp.net': '15.1.2.3',
  'ftp7.circleftp.net': '15.1.4.8',
  'ftp8.circleftp.net': '15.1.2.2',
  'ftp9.circleftp.net': '15.1.2.12',
  'ftp10.circleftp.net': '15.1.4.3',
  'ftp11.circleftp.net': '15.1.2.6',
  'ftp12.circleftp.net': '15.1.2.1',
  'ftp13.circleftp.net': '15.1.1.18',
  'ftp15.circleftp.net': '15.1.4.12',
  'ftp17.circleftp.net': '15.1.3.8'
};

function linkToIp(link) {
  for (const [domain, ip] of Object.entries(IP_MAP)) {
    if (link.includes(domain)) return link.replace(domain, ip);
  }
  return link;
}

function shardOf(id) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % SHARDS;
}

module.exports = { DATA_DIR, SHARDS, MAIN_HOST, API_HOSTS, CATS, linkToIp, shardOf };

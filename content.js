const DEFAULT_CONFIG = {
  enabled: true,
  stagingDomains: [
    'staging.',
    'stg.',
    'stage.',
    'sandbox.',
    'dev.',
    '.local',
    '.test',
    'localhost',
    '127.0.0.1',
    '.lndo.site',
    '.ddev.site',
    '.wpengine.com',
    '.wpenginepowered.com',
    '.kinsta.cloud',
    '.pantheonsite.io',
    '.flywheelsites.com',
    '.cloudwaysapps.com',
    '.myftpupload.com',
    '.hostingersite.com'
  ],
  prodDomains: [],
  wpAdminOnly: false,
  showBorder: true
};

let latestConfig = DEFAULT_CONFIG;
let waitingForBody = false;

function removeGuardUI() {
  const existingBadge = document.getElementById('wp-env-guard-badge');
  const existingFrame = document.getElementById('wp-env-guard-frame');
  if (existingBadge) existingBadge.remove();
  if (existingFrame) existingFrame.remove();
}

function renderGuardUI(envType, showBorder) {
  if (!document.body) return;
  removeGuardUI();
  const isProd = envType === 'PRODUCTION';
  const color = isProd ? '#dc2626' : '#16a34a';
  const label = isProd ? 'LIVE PRODUCTION' : 'STAGING / DEV';

  if (showBorder) {
    const frame = document.createElement('div');
    frame.id = 'wp-env-guard-frame';
    Object.assign(frame.style, {
      display: 'block',
      visibility: 'visible',
      position: 'fixed',
      inset: '0',
      border: `4px solid ${color}`,
      pointerEvents: 'none',
      zIndex: '2147483646',
      boxSizing: 'border-box',
      margin: '0',
      padding: '0'
    });
    document.body.appendChild(frame);
  }

  const badge = document.createElement('div');
  badge.id = 'wp-env-guard-badge';
  badge.textContent = label;
  badge.title = 'Click to dismiss temporarily';
  Object.assign(badge.style, {
    display: 'block',
    visibility: 'visible',
    position: 'fixed',
    bottom: '12px',
    right: '12px',
    width: 'auto',
    height: 'auto',
    margin: '0',
    backgroundColor: color,
    color: '#ffffff',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSize: '11px',
    fontWeight: '700',
    letterSpacing: '0.5px',
    lineHeight: '1.2',
    padding: '5px 10px',
    borderRadius: '4px',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
    zIndex: '2147483647',
    cursor: 'pointer',
    userSelect: 'none'
  });
  badge.addEventListener('click', removeGuardUI);
  document.body.appendChild(badge);
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeRule(rawRule) {
  let rule = String(rawRule || '').trim().toLowerCase();
  if (!rule) return '';

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(rule) || rule.startsWith('//')) {
    const urlInput = rule.startsWith('//') ? `https:${rule}` : rule;
    const placeholder = '__wp_env_wc__';
    try {
      const parsed = new URL(urlInput.replace(/\*/g, placeholder));
      const host = parsed.host.replaceAll(placeholder, '*');
      const pathname = parsed.pathname.replace(/\/+$/, '').replaceAll(placeholder, '*');
      const search = parsed.search.replaceAll(placeholder, '*');
      rule = `${host}${pathname}${search}`;
    } catch {
      rule = rule
        .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
        .replace(/^\/\//, '')
        .split('#')[0]
        .replace(/\/+$/, '');
    }
  } else {
    rule = rule.split('#')[0].replace(/\/+$/, '');
  }

  return rule.trim();
}

function getLocationInfo() {
  const hostname = window.location.hostname.toLowerCase();
  const host = window.location.host.toLowerCase();
  const pathname = window.location.pathname.toLowerCase();
  const search = window.location.search.toLowerCase();
  const cleanPath = pathname.replace(/\/+$/, '');
  const hostAndPath = `${host}${cleanPath}${search}`;
  return { hostname, host, pathname, hostAndPath };
}

function getRuleMatchScore(rawRule, loc) {
  const rule = normalizeRule(rawRule);
  if (!rule) return 0;

  const isPathRule = rule.includes('/') || rule.includes('?');
  const isHostPortRule = !isPathRule && rule.includes(':');
  const target = isPathRule ? loc.hostAndPath : (isHostPortRule ? loc.host : loc.hostname);

  if (rule.includes('*')) {
    const regex = new RegExp(`^${rule.split('*').map(escapeRegExp).join('.*')}$`);
    if (!regex.test(target)) return 0;
    return (isPathRule ? 2500 : 2000) + rule.length;
  }

  if (isPathRule) {
    if (rule.startsWith('/') || rule.startsWith('?')) {
      return target.includes(rule) ? 2500 + rule.length : 0;
    }
    if (
      target === rule ||
      target.startsWith(`${rule}/`) ||
      target.startsWith(`${rule}?`) ||
      target.endsWith(`.${rule}`) ||
      target.includes(`.${rule}/`) ||
      target.includes(`.${rule}?`)
    ) {
      return 3000 + rule.length;
    }
    return 0;
  }

  if (target === rule || target === `www.${rule}` || `www.${target}` === rule) {
    return 3000 + rule.length;
  }
  if (target.endsWith(`.${rule}`)) {
    return 1500 + rule.length;
  }
  if (target.includes(rule)) {
    return 2000 + rule.length;
  }
  return 0;
}

function getBestScore(rules, loc) {
  if (!Array.isArray(rules)) return 0;
  let best = 0;
  for (const rule of rules) {
    const score = getRuleMatchScore(rule, loc);
    if (score > best) best = score;
  }
  return best;
}

function evaluateEnvironment(config) {
  latestConfig = config || DEFAULT_CONFIG;

  if (!latestConfig.enabled) {
    removeGuardUI();
    return;
  }

  if (!document.body) {
    if (!waitingForBody) {
      waitingForBody = true;
      document.addEventListener(
        'DOMContentLoaded',
        () => {
          waitingForBody = false;
          evaluateEnvironment(latestConfig);
        },
        { once: true }
      );
    }
    return;
  }

  const loc = getLocationInfo();
  if (latestConfig.wpAdminOnly && !loc.pathname.includes('/wp-admin')) {
    removeGuardUI();
    return;
  }

  const prodScore = getBestScore(latestConfig.prodDomains, loc);
  const stagingScore = getBestScore(latestConfig.stagingDomains, loc);

  if (prodScore === 0 && stagingScore === 0) {
    removeGuardUI();
    return;
  }

  if (prodScore >= stagingScore) {
    renderGuardUI('PRODUCTION', latestConfig.showBorder);
  } else {
    renderGuardUI('STAGING', latestConfig.showBorder);
  }
}

chrome.storage.sync.get(DEFAULT_CONFIG, evaluateEnvironment);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync') {
    chrome.storage.sync.get(DEFAULT_CONFIG, evaluateEnvironment);
  }
});

window.addEventListener('popstate', () => evaluateEnvironment(latestConfig));
window.addEventListener('hashchange', () => evaluateEnvironment(latestConfig));
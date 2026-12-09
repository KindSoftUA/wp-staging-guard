const DEFAULTS = {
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

function parseRuleLines(value) {
  return value
    .split(/[\n,]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function isRestrictedHost(hostname) {
  return (
    hostname === 'chromewebstore.google.com' ||
    hostname === 'chrome.google.com'
  );
}

function getCurrentSiteHost(callback) {
  if (!chrome.tabs || typeof chrome.tabs.query !== 'function') {
    callback('');
    return;
  }
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (chrome.runtime.lastError) {
      callback('');
      return;
    }
    const activeTab = Array.isArray(tabs) ? tabs[0] : null;
    if (!activeTab || !activeTab.url) {
      callback('');
      return;
    }
    try {
      const parsed = new URL(activeTab.url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        callback('');
        return;
      }
      const hostname = parsed.hostname.toLowerCase();
      if (isRestrictedHost(hostname)) {
        callback('');
        return;
      }
      callback(parsed.host.toLowerCase());
    } catch {
      callback('');
    }
  });
}

function showStatus(message, isError = false) {
  const status = document.getElementById('status');
  status.style.color = isError ? '#b91c1c' : '#15803d';
  status.textContent = message;
  setTimeout(() => {
    if (status.textContent === message) {
      status.textContent = '';
    }
  }, 2500);
}

function saveRulesFromUI(successMessage) {
  const enabled = document.getElementById('enabled').checked;
  const stagingDomains = parseRuleLines(document.getElementById('stagingDomains').value);
  const prodDomains = parseRuleLines(document.getElementById('prodDomains').value);
  const wpAdminOnly = document.getElementById('wpAdminOnly').checked;
  const showBorder = document.getElementById('showBorder').checked;

  chrome.storage.sync.set(
    { enabled, stagingDomains, prodDomains, wpAdminOnly, showBorder },
    () => {
      if (chrome.runtime.lastError) {
        showStatus('Error saving rules.', true);
      } else {
        showStatus(successMessage);
      }
    }
  );
}

function stripHostFromList(list, host) {
  return list.filter(
    (item) =>
      item !== host &&
      item !== `http://${host}` &&
      item !== `https://${host}` &&
      item !== `http://${host}/` &&
      item !== `https://${host}/`
  );
}

document.addEventListener('DOMContentLoaded', () => {
  let currentSiteHost = '';

  chrome.storage.sync.get(DEFAULTS, (items) => {
    document.getElementById('enabled').checked = Boolean(items.enabled);
    document.getElementById('stagingDomains').value = Array.isArray(items.stagingDomains)
      ? items.stagingDomains.join('\n')
      : '';
    document.getElementById('prodDomains').value = Array.isArray(items.prodDomains)
      ? items.prodDomains.join('\n')
      : '';
    document.getElementById('wpAdminOnly').checked = Boolean(items.wpAdminOnly);
    document.getElementById('showBorder').checked = Boolean(items.showBorder);
  });

  getCurrentSiteHost((host) => {
    if (!host) return;
    currentSiteHost = host;
    document.getElementById('quickHost').textContent = host;
    document.getElementById('quickAdd').hidden = false;
  });

  function addCurrentSiteAs(target) {
    if (!currentSiteHost) return;
    const stagingEl = document.getElementById('stagingDomains');
    const prodEl = document.getElementById('prodDomains');
    const isStaging = target === 'staging';
    const targetEl = isStaging ? stagingEl : prodEl;
    const otherEl = isStaging ? prodEl : stagingEl;

    const targetList = parseRuleLines(targetEl.value);
    const otherList = stripHostFromList(parseRuleLines(otherEl.value), currentSiteHost);
    if (!targetList.includes(currentSiteHost)) {
      targetList.push(currentSiteHost);
    }

    targetEl.value = targetList.join('\n');
    otherEl.value = otherList.join('\n');
    const label = isStaging ? 'Staging' : 'Production';
    saveRulesFromUI(`Added ${currentSiteHost} to ${label}!`);
  }

  document.getElementById('addCurrentStaging').addEventListener('click', () => {
    addCurrentSiteAs('staging');
  });

  document.getElementById('addCurrentProd').addEventListener('click', () => {
    addCurrentSiteAs('prod');
  });

  document.getElementById('saveBtn').addEventListener('click', () => {
    saveRulesFromUI('Rules saved! Reload open tabs to apply.');
  });
});
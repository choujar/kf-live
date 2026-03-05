// ==UserScript==
// @name         KF Live Scores
// @namespace    https://github.com/choujar/kf-live
// @version      0.1.0
// @description  Live fantasy scores overlay for KeeperFantasy using FanFooty data
// @author       choujar
// @match        https://keeperfantasy.com/afl/*
// @grant        GM_xmlhttpRequest
// @connect      fanfooty.com.au
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/choujar/kf-live/main/kf-live.user.js
// @downloadURL  https://raw.githubusercontent.com/choujar/kf-live/main/kf-live.user.js
// ==/UserScript==

(function () {
  'use strict';

  const POLL_INTERVAL = 30000;
  const FF_BASE = 'https://www.fanfooty.com.au';
  const GOAL_BONUS = 3; // KF goals = 9pts, AFL Fantasy goals = 6pts, diff = 3

  // Player data cache: { "e.gulden": { name, team, aflFantasy, goals, kfScore, status, ... } }
  let playerCache = {};
  let pollTimer = null;
  let panelEl = null;
  let isLive = false;

  // --- FanFooty data fetching ---

  function ffFetch(path) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url: FF_BASE + path + '?date=' + Date.now(),
        onload: (res) => resolve(res.responseText),
        onerror: (err) => reject(err),
        timeout: 10000,
        ontimeout: () => reject(new Error('timeout')),
      });
    });
  }

  async function getActiveGameIds() {
    try {
      const dir = await ffFetch('/game/delay/dir.txt');
      const ids = [];
      dir.split('\n').forEach(line => {
        const m = line.match(/(\d{4,})\.txt/);
        if (m) ids.push(m[1]);
      });
      return ids;
    } catch {
      return [];
    }
  }

  function parsePlayerLine(line) {
    const p = line.split(',');
    if (p.length < 20) return null;
    const goals = parseInt(p[17]) || 0;
    const aflFantasy = parseInt(p[7]) || 0;
    const kfScore = aflFantasy + (goals * GOAL_BONUS);
    return {
      id: p[0],
      first: p[1].trim(),
      last: p[2].trim(),
      team: p[3].trim(),
      kicks: parseInt(p[10]) || 0,
      handballs: parseInt(p[11]) || 0,
      marks: parseInt(p[12]) || 0,
      tackles: parseInt(p[13]) || 0,
      hitouts: parseInt(p[14]) || 0,
      freesFor: parseInt(p[15]) || 0,
      freesAgainst: parseInt(p[16]) || 0,
      goals,
      behinds: parseInt(p[18]) || 0,
      status: (p[19] || '').trim(),
      aflFantasy,
      kfScore,
      fanFooty: parseInt(p[5]) || 0,
      supercoach: parseInt(p[6]) || 0,
    };
  }

  function makeKey(firstName, lastName) {
    return (firstName[0] + '.' + lastName).toLowerCase().replace(/\s+/g, '');
  }

  async function fetchAllLiveData() {
    const gameIds = await getActiveGameIds();
    if (!gameIds.length) {
      isLive = false;
      return {};
    }

    isLive = true;
    const cache = {};
    const results = await Promise.allSettled(
      gameIds.map(id => ffFetch('/live/' + id + '.txt'))
    );

    results.forEach(r => {
      if (r.status !== 'fulfilled') return;
      const lines = r.value.split('\n');
      // Match header is line 0
      const header = lines[0] || '';
      const matchStatus = header.split(',').pop()?.trim() || '';

      lines.forEach(line => {
        if (!/^\d{5,}/.test(line.trim())) return;
        const player = parsePlayerLine(line);
        if (!player) return;
        player.matchStatus = matchStatus;
        const key = makeKey(player.first, player.last);
        cache[key] = player;
        // Also store by last name only for fuzzy matching
        const lastKey = player.last.toLowerCase().replace(/\s+/g, '');
        if (!cache['_last_' + lastKey]) cache['_last_' + lastKey] = player;
      });
    });

    return cache;
  }

  // --- KF page scraping ---

  function getPagePlayers() {
    const links = document.querySelectorAll('a[href*="/players/profile/"]');
    const players = [];
    links.forEach(link => {
      const name = link.textContent.trim(); // "L. Whitfield"
      if (!name || name.length < 3) return;
      const parts = name.match(/^([A-Z])\.?\s+(.+)$/);
      if (!parts) return;
      players.push({
        el: link,
        display: name,
        initial: parts[1].toLowerCase(),
        last: parts[2].trim().toLowerCase().replace(/\s+/g, ''),
        key: (parts[1] + '.' + parts[2].trim()).toLowerCase().replace(/\s+/g, ''),
      });
    });
    return players;
  }

  function matchPlayer(kfPlayer, cache) {
    // Try exact key match first
    if (cache[kfPlayer.key]) return cache[kfPlayer.key];
    // Try last name only
    const lastMatch = cache['_last_' + kfPlayer.last];
    if (lastMatch && lastMatch.first[0].toLowerCase() === kfPlayer.initial) {
      return lastMatch;
    }
    return null;
  }

  // --- UI injection ---

  function injectBadge(linkEl, player) {
    // Remove existing badge
    const existing = linkEl.parentElement.querySelector('.kf-live-badge');
    if (existing) existing.remove();

    const badge = document.createElement('span');
    badge.className = 'kf-live-badge';
    badge.title = `KF: ${player.kfScore} | AF: ${player.aflFantasy} | SC: ${player.supercoach}\n` +
      `K:${player.kicks} H:${player.handballs} M:${player.marks} T:${player.tackles} ` +
      `G:${player.goals}.${player.behinds} HO:${player.hitouts}`;

    const score = player.kfScore;
    let color = '#6b7280'; // grey - not started
    if (player.matchStatus === 'Full Time' || player.status === 'Full Time') {
      color = '#059669'; // green - final
    } else if (score > 0) {
      color = '#2563eb'; // blue - live
    }

    badge.style.cssText = `
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 32px; height: 20px; padding: 0 5px;
      border-radius: 10px; font-size: 11px; font-weight: 700;
      color: white; background: ${color}; margin-left: 6px;
      vertical-align: middle; cursor: help;
      font-family: -apple-system, system-ui, sans-serif;
    `;
    badge.textContent = score || '-';

    linkEl.parentElement.insertBefore(badge, linkEl.nextSibling);
  }

  function createPanel() {
    if (panelEl) panelEl.remove();

    panelEl = document.createElement('div');
    panelEl.id = 'kf-live-panel';
    panelEl.style.cssText = `
      position: fixed; bottom: 16px; right: 16px; z-index: 99999;
      background: #1f2937; color: #e5e7eb; border-radius: 12px;
      padding: 12px 16px; font-family: -apple-system, system-ui, sans-serif;
      font-size: 13px; box-shadow: 0 4px 24px rgba(0,0,0,0.3);
      min-width: 200px; max-width: 320px; max-height: 60vh;
      overflow-y: auto; transition: opacity 0.2s;
    `;
    panelEl.innerHTML = '<div style="font-weight:700;margin-bottom:8px;font-size:14px">KF Live Scores</div>' +
      '<div id="kf-live-status" style="color:#9ca3af">Checking for live games...</div>';

    // Close button
    const close = document.createElement('button');
    close.textContent = '×';
    close.style.cssText = `
      position: absolute; top: 8px; right: 12px; background: none;
      border: none; color: #9ca3af; font-size: 18px; cursor: pointer;
      line-height: 1; padding: 0;
    `;
    close.onclick = () => { panelEl.style.display = 'none'; };
    panelEl.prepend(close);

    // Minimize toggle
    const min = document.createElement('button');
    min.textContent = '−';
    min.style.cssText = `
      position: absolute; top: 8px; right: 32px; background: none;
      border: none; color: #9ca3af; font-size: 18px; cursor: pointer;
      line-height: 1; padding: 0;
    `;
    min.onclick = () => {
      const content = panelEl.querySelector('#kf-live-content');
      if (content) content.style.display = content.style.display === 'none' ? '' : 'none';
    };
    panelEl.prepend(min);

    document.body.appendChild(panelEl);
    return panelEl;
  }

  function updatePanel(matched, unmatched) {
    const status = panelEl.querySelector('#kf-live-status');
    if (!status) return;

    if (!isLive) {
      status.innerHTML = '⏸ No live games right now.<br><span style="color:#6b7280;font-size:11px">Will check again in 30s</span>';
      return;
    }

    // Group by team for matchup pages, or just list all
    let html = '';

    if (matched.length === 0) {
      html = '<span style="color:#f59e0b">Games are live but no players on this page matched.</span>';
    } else {
      // Calculate totals (best 18 would need position logic, just sum on-field for now)
      let total = 0;
      const rows = matched.map(m => {
        total += m.player.kfScore;
        const statusIcon = m.player.matchStatus === 'Full Time' ? '✓' :
          m.player.kfScore > 0 ? '🔴' : '⏳';
        return `<div style="display:flex;justify-content:space-between;padding:2px 0">
          <span>${statusIcon} ${m.display}</span>
          <span style="font-weight:600">${m.player.kfScore}</span>
        </div>`;
      }).join('');

      html = `<div id="kf-live-content">
        <div style="display:flex;justify-content:space-between;padding:4px 0;margin-bottom:6px;border-bottom:1px solid #374151;font-weight:700">
          <span>Matched (${matched.length})</span>
          <span>${total} pts</span>
        </div>
        ${rows}
        ${unmatched.length ? `<div style="margin-top:8px;color:#6b7280;font-size:11px">${unmatched.length} players not in live games</div>` : ''}
        <div style="margin-top:6px;color:#6b7280;font-size:10px">
          Scores via FanFooty · KF adjusted (9pt goals)
          <br>Hover badges for stat breakdown
        </div>
      </div>`;
    }

    status.innerHTML = html;
  }

  // --- Main loop ---

  async function refresh() {
    try {
      playerCache = await fetchAllLiveData();
      const pagePlayers = getPagePlayers();

      const matched = [];
      const unmatched = [];

      pagePlayers.forEach(kfp => {
        const ffp = matchPlayer(kfp, playerCache);
        if (ffp) {
          injectBadge(kfp.el, ffp);
          matched.push({ display: kfp.display, player: ffp });
        } else {
          unmatched.push(kfp);
        }
      });

      // Sort matched by score desc
      matched.sort((a, b) => b.player.kfScore - a.player.kfScore);
      updatePanel(matched, unmatched);
    } catch (err) {
      console.error('[KF Live]', err);
      const status = panelEl?.querySelector('#kf-live-status');
      if (status) status.innerHTML = `<span style="color:#ef4444">Error: ${err.message}</span>`;
    }
  }

  // --- Init ---

  function init() {
    createPanel();
    refresh();
    pollTimer = setInterval(refresh, POLL_INTERVAL);
  }

  // Wait for page to settle (KF uses client-side rendering)
  if (document.readyState === 'complete') {
    setTimeout(init, 1000);
  } else {
    window.addEventListener('load', () => setTimeout(init, 1000));
  }
})();

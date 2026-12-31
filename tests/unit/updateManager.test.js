'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { UpdateManager, compareVersions, DEFAULT_CHECK_INTERVAL_MS } = require('../../src/main/updateManager');

test('compareVersions accurately compares semver strings with or without v prefix', () => {
  assert.equal(compareVersions('1.3.0', '1.2.0'), 1);
  assert.equal(compareVersions('v1.3.0', '1.3.0'), 0);
  assert.equal(compareVersions('1.2.9', '1.3.0'), -1);
  assert.equal(compareVersions('2.0.0', '1.99.99'), 1);
  assert.equal(DEFAULT_CHECK_INTERVAL_MS, 30 * 60 * 1000);
});

test('UpdateManager checks GitHub Releases API, detects available update, and toggles autoUpdate', async () => {
  const emitted = [];
  const mgr = new UpdateManager({
    currentVersion: '1.2.0',
    isPackaged: false,
    autoUpdate: true,
    checkOnStart: false,
    onStatusChange: (s) => emitted.push(s),
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v1.3.0',
        html_url: 'https://github.com/mallenswe/GlassChat/releases/tag/v1.3.0'
      })
    })
  });

  mgr.init();
  const res = await mgr.checkForUpdates();
  assert.equal(res.state, 'available');
  assert.equal(res.latestVersion, '1.3.0');
  assert.equal(res.autoUpdate, true);
  assert.ok(emitted.some((s) => s.state === 'available'));

  const toggled = mgr.setAutoUpdate(false);
  assert.equal(toggled.autoUpdate, false);

  // When already at latest version
  const upToDateMgr = new UpdateManager({
    currentVersion: '1.3.0',
    isPackaged: false,
    checkOnStart: false,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ tag_name: 'v1.3.0', html_url: 'https://github.com/mallenswe/GlassChat/releases/tag/v1.3.0' })
    })
  });
  const latest = await upToDateMgr.checkForUpdates();
  assert.equal(latest.state, 'up-to-date');
  mgr.destroy();
  upToDateMgr.destroy();
});

test('UpdateManager checks immediately on startup and repeats periodically even when autoUpdate is false', async () => {
  let fetchCount = 0;
  const mgr = new UpdateManager({
    currentVersion: '1.3.2',
    isPackaged: false,
    autoUpdate: false,
    checkOnStart: true,
    startupDelayMs: 10,
    checkIntervalMs: 35,
    fetchImpl: async () => {
      fetchCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          tag_name: 'v1.4.0',
          html_url: 'https://github.com/mallenswe/GlassChat/releases/tag/v1.4.0'
        })
      };
    }
  });

  mgr.init();
  await new Promise((r) => setTimeout(r, 95));
  mgr.destroy();

  assert.ok(fetchCount >= 2, `Expected startup + periodic checks, got ${fetchCount}`);
  assert.equal(mgr.getStatus().state, 'available');
  assert.equal(mgr.getStatus().latestVersion, '1.4.0');
});

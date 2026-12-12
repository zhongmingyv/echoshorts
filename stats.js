/*
 * EchoShorts 通用统计（数据在 license.echoshorts.win/t，后台见 admin-stats.html）
 *
 * 用法：<script src="/stats.js" data-site="guicang" defer></script>
 *   data-site       站点名；不写则取路径第一段，根目录为 home
 *   data-pageview   写 "off" 时不自动上报访问（页面自己调用 esTrack('pageview', ...)）
 * 点击统计：给链接或按钮加 data-track="事件名"，可选 data-track-label="附加信息"、
 *           data-track-site="站点"（记到别的站点名下，如首页上的归仓下载按钮）
 * 代码里：window.esTrack('事件名', '附加信息'[, '站点'])
 * 报错记录：自动上报页面里未捕获的 JS 报错、未处理的 Promise 拒绝和脚本/图片/样式加载失败
 *           （发到 /e，后台见 admin-errors.html）。data-site 就是报错所属的 App。
 *           可选 data-release="版本号"、data-error-tags="payment,checkout"（本页报错都带上这些标签）。
 *           自己 catch 到的错误：window.esError(err[, '说明'][, '标签1,标签2'])
 * 统计失败不影响页面；不使用 Cookie。
 */
(function () {
  if (window.esTrack) return;
  var script = document.currentScript;
  var data = (script && script.dataset) || {};
  // 本地预览（localhost）时发到本地 wrangler dev，避免测试数据进入线上统计
  var ENDPOINT = data.endpoint || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? 'http://127.0.0.1:8787/t' : 'https://license.echoshorts.win/t');
  var ERROR_ENDPOINT = ENDPOINT.replace(/\/t$/, '/e');
  var first = location.pathname.split('/')[1] || '';
  var site = data.site || (first && first.indexOf('.') < 0 ? first : 'home');

  function send(event, label, siteOverride) {
    try {
      var body = JSON.stringify({
        e: String(event || ''),
        s: siteOverride || site,
        p: location.pathname,
        l: label == null ? '' : String(label),
        g: document.documentElement.lang || '',
        r: document.referrer || ''
      });
      if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body)) return;
      fetch(ENDPOINT, { method: 'POST', body: body, keepalive: true, mode: 'no-cors' }).catch(function () {});
    } catch (e) {}
  }

  window.esTrack = send;
  window.esTrackSite = function (name) { if (name) site = String(name); };

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('[data-track]');
    if (el) send(el.getAttribute('data-track'), el.getAttribute('data-track-label') || '', el.getAttribute('data-track-site'));
  }, true);

  // ── 报错记录 ──
  var reported = 0, seen = {};
  var pageTags = data.errorTags || '';
  function report(kind, message, stack, file, line, col, tags) {
    try {
      message = String(message || '').slice(0, 500);
      if (!message || reported >= 10) return;          // 每个页面最多报 10 条
      var key = kind + '|' + message + '|' + (file || '') + '|' + (line || 0);
      if (seen[key]) return;
      seen[key] = 1; reported++;
      var body = JSON.stringify({
        k: kind, m: message, st: String(stack || '').slice(0, 4000),
        f: String(file || '').slice(0, 300), ln: line || 0, c: col || 0,
        s: site, p: location.pathname, g: document.documentElement.lang || '', v: data.release || '',
        t: [pageTags, Array.isArray(tags) ? tags.join(',') : (tags || '')].filter(Boolean).join(',')
      });
      if (navigator.sendBeacon && navigator.sendBeacon(ERROR_ENDPOINT, body)) return;
      fetch(ERROR_ENDPOINT, { method: 'POST', body: body, keepalive: true, mode: 'no-cors' }).catch(function () {});
    } catch (e) {}
  }

  window.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t !== window && t.tagName) {                // 资源加载失败（捕获阶段才收得到）
      var url = t.currentSrc || t.src || t.href || '';
      if (url) report('resource', 'Failed to load <' + t.tagName.toLowerCase() + '>', '', url, 0, 0);
      return;
    }
    var err = e.error;
    report('error', e.message || (err && err.message), err && err.stack, e.filename, e.lineno, e.colno);
  }, true);

  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    var msg = r && r.message ? (r.name ? r.name + ': ' : '') + r.message : (function () { try { return typeof r === 'string' ? r : JSON.stringify(r); } catch (x) { return String(r); } })();
    report('rejection', msg, r && r.stack, '', 0, 0);
  });

  window.esError = function (err, context, tags) {
    var msg = err && err.message ? err.message : String(err);
    report('manual', context ? context + ': ' + msg : msg, err && err.stack, '', 0, 0, tags);
  };

  if (data.pageview !== 'off') send('pageview', '');
})();

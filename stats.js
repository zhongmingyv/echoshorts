/*
 * EchoShorts 通用统计（数据在 license.echoshorts.win/t，后台见 admin-stats.html）
 *
 * 用法：<script src="/stats.js" data-site="guicang" defer></script>
 *   data-site       站点名；不写则取路径第一段，根目录为 home
 *   data-pageview   写 "off" 时不自动上报访问（页面自己调用 esTrack('pageview', ...)）
 * 点击统计：给链接或按钮加 data-track="事件名"，可选 data-track-label="附加信息"、
 *           data-track-site="站点"（记到别的站点名下，如首页上的归仓下载按钮）
 * 代码里：window.esTrack('事件名', '附加信息'[, '站点'])
 * 统计失败不影响页面；不使用 Cookie。
 */
(function () {
  if (window.esTrack) return;
  var script = document.currentScript;
  var data = (script && script.dataset) || {};
  // 本地预览（localhost）时发到本地 wrangler dev，避免测试数据进入线上统计
  var ENDPOINT = data.endpoint || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? 'http://127.0.0.1:8787/t' : 'https://license.echoshorts.win/t');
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

  if (data.pageview !== 'off') send('pageview', '');
})();

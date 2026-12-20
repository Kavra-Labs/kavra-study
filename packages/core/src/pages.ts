// Pages the server draws itself (MCP Apps). The client shows the page inside the chat and hands it the
// tool's result; the page never calls the server. Contract: docs/tool-contract.md ("get_progress").
// Colors were checked for color blindness in both themes (solid, learning, shaky are never confused).

export const PROGRESS_PAGE_URI = 'ui://kavra-study/progress.html';
export const APP_MIME_TYPE = 'text/html;profile=mcp-app';
export const APPS_EXTENSION = 'io.modelcontextprotocol/ui';

/** True when the client said it can show MCP Apps pages. */
export function clientShowsPages(capabilities: unknown): boolean {
  const ext = (capabilities as { extensions?: Record<string, { mimeTypes?: string[] }> } | undefined)?.extensions?.[APPS_EXTENSION];
  return Boolean(ext && (!ext.mimeTypes || ext.mimeTypes.includes(APP_MIME_TYPE)));
}

export const PROGRESS_PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Progress</title>
<style>
  .viz-root {
    color-scheme: light;
    --surface-1: #ffffff;
    --surface-2: #f5f5f4;
    --line: #e4e4e2;
    --text-primary: #191919;
    --text-secondary: #666666;
    --solid: #008a17;
    --learning: #257de0;
    --shaky: #f2a600;
    --new: #d9d9d6;
    --warn-ink: #b3261e;
  }
  @media (prefers-color-scheme: dark) {
    :root:where(:not([data-theme="light"])) .viz-root {
      color-scheme: dark;
      --surface-1: #191919;
      --surface-2: #222221;
      --line: #333332;
      --text-primary: #efefef;
      --text-secondary: #9c9c9c;
      --solid: #0aac23;
      --learning: #338ced;
      --shaky: #d28e05;
      --new: #4a4a48;
      --warn-ink: #f28b82;
    }
  }
  :root[data-theme="dark"] .viz-root {
    color-scheme: dark;
    --surface-1: #191919;
    --surface-2: #222221;
    --line: #333332;
    --text-primary: #efefef;
    --text-secondary: #9c9c9c;
    --solid: #0aac23;
    --learning: #338ced;
    --shaky: #d28e05;
    --new: #4a4a48;
    --warn-ink: #f28b82;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: transparent; }
  .viz-root {
    font: 14px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    color: var(--text-primary);
    background: var(--surface-1);
    padding: 18px 20px 16px;
    border-radius: 12px;
    max-width: 720px;
  }
  .muted { color: var(--text-secondary); }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
  h1 { font-size: 17px; margin: 0 0 2px; font-weight: 650; }
  .headline { margin: 2px 0 0; font-size: 15px; }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; }
  .chip { background: var(--surface-2); border: 1px solid var(--line); border-radius: 999px; padding: 2px 10px; font-size: 12.5px; white-space: nowrap; }
  .card { background: var(--surface-2); border-radius: 10px; padding: 10px 12px; margin-top: 14px; }
  .card h2, section h2 { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; margin: 0 0 4px; color: var(--text-secondary); }
  section { margin-top: 16px; }
  .legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12.5px; margin: 2px 0 8px; color: var(--text-secondary); }
  .legend span { display: inline-flex; align-items: center; gap: 5px; }
  .sw { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
  .row { display: grid; grid-template-columns: minmax(110px, 34%) 1fr; gap: 10px; align-items: center; padding: 4px 0; }
  .row .label { font-size: 13px; overflow-wrap: anywhere; }
  .row .label .badge { display: inline-block; white-space: nowrap; }
  .row.current .label { font-weight: 650; }
  .row.current .label::after { content: " · now"; color: var(--text-secondary); font-weight: 400; }
  .bar { display: flex; gap: 2px; height: 20px; }
  .seg { border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 11.5px; font-weight: 600; min-width: 4px; cursor: default; }
  .seg.solid { background: var(--solid); color: #fff; }
  .seg.learning { background: var(--learning); color: #fff; }
  .seg.shaky { background: var(--shaky); color: #191919; }
  .seg.new { background: var(--new); color: var(--text-primary); }
  .seg.behind { background: repeating-linear-gradient(135deg, var(--new) 0 5px, transparent 5px 8px); outline: 1.5px solid var(--warn-ink); outline-offset: -1.5px; color: var(--text-primary); }
  .upcoming .bar { border: 1.5px dashed var(--line); border-radius: 4px; align-items: center; padding-left: 8px; font-size: 12px; color: var(--text-secondary); }
  .upcoming .label { color: var(--text-secondary); }
  .badge { color: var(--warn-ink); font-size: 12px; font-weight: 600; margin-left: 4px; }
  ul.attention { list-style: none; padding: 0; margin: 0; }
  ul.attention li { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; border-bottom: 1px solid var(--line); }
  ul.attention li:last-child { border-bottom: 0; }
  .tag { font-size: 12px; color: var(--text-secondary); white-space: nowrap; }
  .tag.warn { color: var(--warn-ink); }
  .next { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line); }
  .next b { white-space: nowrap; }
  details { margin-top: 10px; font-size: 12.5px; }
  summary { cursor: pointer; color: var(--text-secondary); }
  table { border-collapse: collapse; width: 100%; margin-top: 6px; }
  th, td { text-align: right; padding: 3px 6px; border-bottom: 1px solid var(--line); }
  th:first-child, td:first-child { text-align: left; }
  #tip { position: fixed; pointer-events: none; background: var(--text-primary); color: var(--surface-1); font-size: 12px; padding: 4px 8px; border-radius: 6px; display: none; z-index: 2; white-space: nowrap; }
  .empty { padding: 24px 0; text-align: center; }
</style>
</head>
<body>
<div class="viz-root" id="root"><p class="muted empty">Loading your progress…</p></div>
<div id="tip" role="tooltip"></div>
<script>
(function () {
  var root = document.getElementById('root');
  var tip = document.getElementById('tip');
  var nextId = 1;
  var pending = {};

  function send(msg) { window.parent.postMessage(msg, '*'); }
  function request(method, params) {
    var id = nextId++;
    send({ jsonrpc: '2.0', id: id, method: method, params: params });
    return new Promise(function (resolve) { pending[id] = resolve; });
  }
  function notify(method, params) { send({ jsonrpc: '2.0', method: method, params: params || {} }); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function shortDate(d) {
    var parts = String(d).split('-');
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return Number(parts[2]) + ' ' + months[Number(parts[1]) - 1];
  }

  function applyTheme(ctx) {
    if (ctx && (ctx.theme === 'dark' || ctx.theme === 'light')) document.documentElement.setAttribute('data-theme', ctx.theme);
  }

  function reportSize() {
    notify('ui/notifications/size-changed', { height: Math.ceil(document.documentElement.scrollHeight) });
  }

  var ORDER = ['solid', 'learning', 'shaky', 'new'];
  var NAMES = { solid: 'Solid', learning: 'Learning', shaky: 'Shaky', new: 'New', behind: 'Never practised' };

  function render(d) {
    if (!d || !d.weeks) { root.innerHTML = '<p class="muted empty">No progress to show yet.</p>'; reportSize(); return; }
    var t = d.totals || { solid: 0, learning: 0, shaky: 0, new: 0 };
    var covered = t.solid + t.learning + t.shaky + t.new;
    var behindWeeks = {};
    (d.catch_up || []).forEach(function (c) { behindWeeks[c.week] = true; });

    var h = '';
    h += '<header><div><h1>' + esc(d.course && d.course.name) + '</h1>';
    h += '<p class="headline">' + (covered > 0
      ? '<b>' + t.solid + ' of ' + covered + '</b> topics covered so far are solid.'
      : 'Nothing covered yet.') + '</p></div>';
    h += '<div class="chips"><span class="chip">Week ' + esc(d.current_week) + '</span>';
    if (d.next_exam) h += '<span class="chip">' + esc(d.next_exam.name) + ' in ' + plural(d.next_exam.days_left, 'day') + '</span>';
    h += '</div></header>';

    if (d.last_session && d.last_session.answered > 0) {
      var s = d.last_session;
      h += '<div class="card"><h2>' + (s.today ? 'Today' : 'Last session, ' + esc(shortDate(s.day))) + '</h2>';
      h += '<div>' + s.correct + ' right · ' + s.partly + ' partly · ' + s.wrong + ' wrong</div>';
      if (s.review && s.review.length) h += '<div class="muted">Coming back soon: ' + s.review.map(esc).join(', ') + '</div>';
      h += '</div>';
    }

    h += '<section><h2>Topics by week</h2><div class="legend">';
    ORDER.forEach(function (k) { h += '<span><i class="sw seg ' + k + '"></i>' + NAMES[k] + '</span>'; });
    if (d.catch_up && d.catch_up.length) h += '<span><i class="sw seg behind"></i>' + NAMES.behind + '</span>';
    h += '</div>';

    d.weeks.forEach(function (w) {
      var label = 'Week ' + w.week + (w.title ? ' · ' + esc(w.title) : '');
      var cls = 'row' + (w.week === d.current_week ? ' current' : '') + (w.upcoming ? ' upcoming' : '');
      h += '<div class="' + cls + '"><div class="label" title="' + label + '">' + label;
      if (behindWeeks[w.week]) h += '<span class="badge">⚠ catch up</span>';
      h += '</div><div class="bar">';
      if (w.upcoming) {
        h += 'Not started yet';
      } else {
        var total = w.solid + w.learning + w.shaky + w.new;
        ORDER.forEach(function (k) {
          var n = w[k];
          if (!n) return;
          var kind = k === 'new' && behindWeeks[w.week] ? 'behind' : k;
          var names = (w.topics || []).filter(function (x) { return x.state === k; }).map(function (x) { return x.name; });
          h += '<div class="seg ' + kind + '" style="flex:' + n + '" data-tip="' + esc(NAMES[kind] + ': ' + n + ' — ' + names.join(', ')) + '">' + (n / total > 0.12 ? n : '') + '</div>';
        });
      }
      h += '</div></div>';
    });
    h += '</section>';

    var items = [];
    (d.confident_mistakes || []).forEach(function (x) { items.push({ name: x.name, tag: 'sure but wrong', warn: true }); });
    (d.due_today || []).forEach(function (x) {
      if (!items.some(function (i) { return i.name === x.name; })) items.push({ name: x.name, tag: 'due today' });
    });
    if (items.length) {
      h += '<section><h2>Needs attention</h2><ul class="attention">';
      items.slice(0, 5).forEach(function (i) {
        h += '<li><span>' + esc(i.name) + '</span><span class="tag' + (i.warn ? ' warn' : '') + '">' + i.tag + '</span></li>';
      });
      h += '</ul></section>';
    }

    if (d.next_step) {
      h += '<div class="next">' + esc(d.next_step.why) + ' Say <b>“' + esc(d.next_step.say) + '”</b>.</div>';
    }

    h += '<details><summary>Show as a table</summary><table><thead><tr><th>Week</th><th>Solid</th><th>Learning</th><th>Shaky</th><th>New</th></tr></thead><tbody>';
    d.weeks.forEach(function (w) {
      h += '<tr><td>' + w.week + (w.upcoming ? ' (not started)' : '') + '</td><td>' + w.solid + '</td><td>' + w.learning + '</td><td>' + w.shaky + '</td><td>' + w.new + '</td></tr>';
    });
    h += '</tbody></table></details>';

    root.innerHTML = h;
    reportSize();
  }

  root.addEventListener('mousemove', function (e) {
    var el = e.target.closest ? e.target.closest('[data-tip]') : null;
    if (!el) { tip.style.display = 'none'; return; }
    tip.textContent = el.getAttribute('data-tip');
    tip.style.display = 'block';
    var x = Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = Math.max(8, x) + 'px';
    tip.style.top = (e.clientY + 14) + 'px';
  });
  root.addEventListener('mouseleave', function () { tip.style.display = 'none'; });

  window.addEventListener('message', function (event) {
    var m = event.data;
    if (!m || m.jsonrpc !== '2.0') return;
    if (m.id != null && pending[m.id] && (m.result !== undefined || m.error !== undefined)) {
      pending[m.id](m.result);
      delete pending[m.id];
      return;
    }
    if (m.method === 'ui/notifications/tool-result') render(m.params && m.params.structuredContent);
    if (m.method === 'ui/notifications/host-context-changed') applyTheme(m.params);
  });

  request('ui/initialize', {
    appInfo: { name: 'kavra-study-progress', version: '1.0.0' },
    appCapabilities: {},
    protocolVersion: '2026-01-26',
  }).then(function (result) {
    applyTheme(result && result.hostContext);
    notify('ui/notifications/initialized');
  });

  if (window.ResizeObserver) new ResizeObserver(reportSize).observe(document.body);
  window.__kavraRender = render;
})();
</script>
</body>
</html>
`;

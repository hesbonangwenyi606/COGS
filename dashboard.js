const $ = id => document.getElementById(id);
function applyFeed(text, name) {
  const sheet = text.match(/sheetUrl\s*=\s*"https:\/\/sheet\.zoho\.com\/api\/v2\/([^"\s]+)"/);
  const account = text.match(/accountId\s*=\s*"([^"\s]+)"/);
  const days = text.match(/fromDate\s*=\s*zoho\.currentdate\.subDay\((\d+)\)/);
  if (!sheet || !account || !days || !text.includes('cell.content.set')) {
    $('source').textContent = `Could not read ${name}. Choose the current production file.`;
    return;
  }
  $('source').textContent = `Checked locally: ${name}`;
  $('mode').textContent = 'File loaded';
  $('sheet-status').textContent = 'ID present';
  $('accounts').textContent = '1 configured';
  $('window').textContent = `${Number(days[1]) + 1} days`;
  $('labels').textContent = 'Review in script';
  $('writes').textContent = 'Review in script';
  $('mode-note').textContent = 'Review the selected script before running it; it may write to Zoho.';
  $('sheet-note').textContent = 'File checks do not confirm Zoho access, execution or schedule status.';
  $('failed-count').textContent = 'Not verified';
  $('failed-note').textContent = 'Check the execution log in Zoho Books';
}
for (const id of ['feed-file', 'feed-file-alt']) $(id).addEventListener('change', async e => {
  const file = e.target.files[0];
  if (file) try { applyFeed(await file.text(), file.name); } catch { $('source').textContent = 'Could not read the selected file.'; }
});
fetch('COGS_Production_Ready.dg').then(r => { if (!r.ok) throw Error(); return r.text(); }).then(t => applyFeed(t, 'COGS_Production_Ready.dg')).catch(() => { $('source').textContent = 'Choose COGS_Production_Ready.dg to check its settings.'; });
const tasks = [...document.querySelectorAll('[data-task]')];
let stored = {};
try { stored = JSON.parse(localStorage.getItem('armco-cogs-checklist') || '{}'); } catch { $('storage-note').textContent = 'Browser storage is unavailable; checklist progress may not be saved.'; }
function updateProgress() { const done = tasks.filter(t => t.checked).length; $('progress').textContent = `${done} of ${tasks.length} done`; $('completed-count').textContent = done; $('remaining-count').textContent = tasks.length - done; }
tasks.forEach(task => { task.checked = stored[task.dataset.task] === true; task.addEventListener('change', () => {
  const state = Object.fromEntries(tasks.map(t => [t.dataset.task, t.checked]));
  try { localStorage.setItem('armco-cogs-checklist', JSON.stringify(state)); } catch { $('storage-note').textContent = 'Browser storage is unavailable; checklist progress will not be saved.'; }
  updateProgress();
}); });
$('reset').addEventListener('click', () => { tasks.forEach(t => t.checked = false); try { localStorage.removeItem('armco-cogs-checklist'); } catch {} updateProgress(); });
updateProgress();
function parseCSV(text) {
  const rows = []; let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { field += '"'; i++; } else quoted = !quoted; }
    else if (c === ',' && !quoted) { row.push(field); field = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) { if (c === '\r' && text[i + 1] === '\n') i++; row.push(field); if (row.some(v => v.trim())) rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (quoted) throw Error('Unclosed quoted field.');
  row.push(field); if (row.some(v => v.trim())) rows.push(row); return rows;
}
$('csv-file').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  $('daily-table').hidden = true; $('daily-table').querySelector('tbody').replaceChildren();
  try {
    const rows = parseCSV((await file.text()).replace(/^\uFEFF/, ''));
    const headers = (rows.shift() || []).map(h => h.trim().toLowerCase());
    const date = headers.indexOf('date'), amount = headers.indexOf('cogs');
    if (date < 0 || amount < 0) throw Error('CSV must have Date and COGS headers.');
    if (!rows.length) throw Error('CSV has no data rows.');
    const body = $('daily-table').querySelector('tbody');
    for (const row of rows) { const tr = document.createElement('tr'); for (const value of [row[date] ?? '', row[amount] ?? '']) { const td = document.createElement('td'); td.textContent = value; tr.append(td); } body.append(tr); }
    $('daily-table').hidden = false; $('csv-message').textContent = `${rows.length} rows imported from ${file.name}. Values are shown as provided and are not verified against Zoho.`;
  } catch (error) { $('csv-message').textContent = `Could not import CSV: ${error.message}`; }
});


const runStorageKey = 'armco-cogs-last-run';
const formatRunDate = date => new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
}).format(new Date(date + 'T00:00:00Z'));

function parseRunLog(log) {
  const period = log.match(/Date range:\s*(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})/i);
  if (!period || period.slice(1).some(date => !Number.isFinite(Date.parse(date)))) {
    throw Error('Include the Date range line from the execution log.');
  }
  const writes = [...log.matchAll(/\bSAVED\s+(\d{4}-\d{2}-\d{2})\s*=\s*(-?[\d,]+(?:\.\d+)?)\s+at row\s+\d+/gi)]
    .map(([, date, amount]) => ({ date, amount: Number(amount.replaceAll(',', '')) }))
    .filter(write => write.date >= period[1] && write.date <= period[2] && Number.isFinite(write.amount));
  const latest = writes.reduce((best, write) => !best || write.date >= best.date ? write : best, null);
  const stopped = log.match(/\bSTOPPED\b[^\r\n]*/i);
  const complete = /\bCOMPLETE:\s*COGS updated/i.test(log);
  return {
    from: period[1], to: period[2], latest,
    days: new Set(writes.map(write => write.date)).size,
    status: stopped ? 'Stopped' : complete && writes.length ? 'Complete' : 'Unconfirmed',
    detail: stopped ? stopped[0].trim() : ''
  };
}

function showRun(run) {
  $('run-status').textContent = run.status;
  $('run-period').textContent = formatRunDate(run.from) + ' to ' + formatRunDate(run.to);
  $('run-date').textContent = run.latest ? formatRunDate(run.latest.date) : 'No confirmed write';
  $('run-amount').textContent = run.latest ? 'KES ' + run.latest.amount.toLocaleString('en-KE', {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }) : '';
  $('run-detail').textContent = run.detail || (run.status === 'Complete'
    ? run.days + ' distinct dates saved in this run.'
    : 'The pasted output does not confirm completion. Check the full execution log.');
}

try {
  const savedRun = JSON.parse(localStorage.getItem(runStorageKey) || 'null');
  if (savedRun) showRun(savedRun);
} catch {
  $('log-message').textContent = 'Saved run details could not be loaded.';
}

$('log-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const run = parseRunLog($('run-log').value);
    showRun(run);
    try {
      localStorage.setItem(runStorageKey, JSON.stringify(run));
      $('log-message').textContent = 'Run recorded in this browser.';
    } catch {
      $('log-message').textContent = 'Run displayed. Browser storage is unavailable.';
    }
  } catch (error) {
    $('log-message').textContent = error.message;
  }
});

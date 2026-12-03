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
const salesStorageKey = 'armco-cogs-saved-dates';
const salesSnapshotKey = 'armco-daily-sales-import';
const duplicateStorageKey = 'armco-cogs-duplicate-dates';
const salesSnapshot = {
  '2026-12-01': { channels: [7898110.91, 33066.38, 206043.10, 2409.48, 206353.47, 0, 161159.49, 0, 0, 0], gross: 8471666.97, credits: 35475.86, net: 8436191.11 },
  '2026-12-02': { channels: [9269427.95, 316475.74, 129249.97, 127439.66, 32219.83, 0, 36814.66, 0, 0, 0], gross: 9467712.41, credits: 443915.40, net: 9023797.01 },
  '2026-12-03': { channels: [3485597.58, 176111.64, 96814.93, 1892.24, 265056.05, 0, 86336.22, 0, 0, 0], gross: 3933804.78, credits: 178003.88, net: 3755800.90 }
};
const salesChannelHeaders = ['invoice', 'invoice c/n', 'online', 'online c/n', 'showroom',
  'showroom c/n', 'emirates', 'emirates c/n', 'workshop', 'workshop c/n'];
const salesColumnGroups = ['invoice', 'online', 'showroom', 'emirates', 'workshop'];
const recordedCogs = {
  '2026-11-19': 2652594.02, '2026-11-20': 2331815.19, '2026-11-21': 2896725.39,
  '2026-11-22': 0, '2026-11-23': 620088.62, '2026-11-24': 4867428.19,
  '2026-11-25': 4153741.45, '2026-11-26': 1745460.95, '2026-11-27': 2621885.72,
  '2026-11-28': 407752.81, '2026-11-29': 0, '2026-11-30': 3979835.76,
  '2026-12-01': 4853437.81, '2026-12-02': 5389883.34, '2026-12-03': 2550409.42
};
const duplicateDates = new Map(Object.keys(recordedCogs)
  .filter(date => date <= '2026-12-02').map(date => [date, 'Reconciled duplicate']));
const dailyMoney = new Intl.NumberFormat('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dailyPercent = new Intl.NumberFormat('en-KE', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatRunDate = date => new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
}).format(new Date(date + 'T00:00:00Z'));
const salesDateFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'
});

function renderDailySales() {
  const scheduledDates = Array.from({ length: 31 }, (_, index) => '2026-12-' + String(index + 1).padStart(2, '0'));
  const dates = [...new Set([...Object.keys(salesSnapshot), ...Object.keys(recordedCogs), ...duplicateDates.keys(), ...scheduledDates])].sort();
  const saleAmounts = sales => [...(sales.channels || Array(10).fill(null)), sales.gross, sales.credits, sales.net];
  const money = amount => Number.isFinite(amount) ? dailyMoney.format(amount) : '—';
  function makeRow(values) {
    const row = document.createElement('tr');
    values.forEach((value, index) => {
      const cell = document.createElement(index === 0 ? 'th' : 'td');
      if (index === 0) cell.scope = 'row';
      if (index >= 1 && index <= 10) cell.className = salesColumnGroups[Math.floor((index - 1) / 2)];
      if (index >= 11 && index <= 13) cell.className = 'sales-total';
      cell.textContent = value;
      row.append(cell);
    });
    return row;
  }
  const rows = dates.map(date => {
    const sales = salesSnapshot[date] || {};
    const cogs = recordedCogs[date];
    const duplicate = duplicateDates.get(date);
    const conflict = duplicate === 'Conflicting duplicate';
    const sunday = new Date(date + 'T00:00:00Z').getUTCDay() === 0;
    const gp = sunday ? '—' : conflict ? 'Check COGS' : sales.net > 0 && Number.isFinite(cogs)
      ? dailyPercent.format(1 - cogs / sales.net) : '—';
    const values = [salesDateFormat.format(new Date(date + 'T00:00:00Z')), ...saleAmounts(sales).map(money),
      money(conflict ? null : cogs), gp, duplicate || '—'];
    const row = makeRow(values);
    row.classList.toggle('sunday', sunday);
    row.classList.toggle('duplicate-date', Boolean(duplicate) && duplicate !== 'Reconciled duplicate');
    row.classList.toggle('reconciled-date', duplicate === 'Reconciled duplicate');
    return row;
  });
  $('sales-rows').replaceChildren(...rows);
  const salesRows = Object.values(salesSnapshot).map(saleAmounts);
  const totals = Array.from({ length: 13 }, (_, index) => {
    const amounts = salesRows.map(row => row[index]).filter(Number.isFinite);
    return amounts.length ? money(amounts.reduce((sum, amount) => sum + amount, 0)) : '—';
  });
  $('sales-totals').replaceChildren(makeRow(['Recorded sales total', ...totals, '—', '—', '—']));
}

function parseRunLog(log) {
  const period = log.match(/Date range:\s*(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})/i);
  if (!period || period.slice(1).some(date => !Number.isFinite(Date.parse(date)))) {
    throw Error('Include the Date range line from the execution log.');
  }
  const writes = [...log.matchAll(/\bSAVED\s+(\d{4}-\d{2}-\d{2})\s*=\s*(-?[\d,]+(?:\.\d+)?)\s+at row\s+(\d+)/gi)]
    .map(([, date, amount, row]) => ({ date, amount: Number(amount.replaceAll(',', '')), row }))
    .filter(write => write.date >= period[1] && write.date <= period[2] && Number.isFinite(write.amount));
  const latest = writes.reduce((best, write) => !best || write.date >= best.date ? write : best, null);
  const stopped = log.match(/\bSTOPPED\b[^\r\n]*/i);
  const complete = /\bCOMPLETE:\s*COGS updated/i.test(log);
  const savedAmounts = new Map();
  for (const { date, amount, row } of writes) {
    if (!savedAmounts.has(date)) savedAmounts.set(date, { amounts: new Set(), rows: new Set() });
    savedAmounts.get(date).amounts.add(amount);
    savedAmounts.get(date).rows.add(row);
  }
  const duplicates = Object.fromEntries([...savedAmounts]
    .filter(([, entry]) => entry.rows.size > 1)
    .map(([date, entry]) => [date, entry.amounts.size > 1 ? 'Conflicting duplicate' : 'Reconciled duplicate']));
  for (const [, date] of log.matchAll(/STOPPED:\s*duplicate date\s+(\d{4}-\d{2}-\d{2})/gi)) {
    if (Number.isFinite(Date.parse(date))) duplicates[date] ??= 'Duplicate';
  }
  return {
    from: period[1], to: period[2], latest,
    days: savedAmounts.size,
    amounts: Object.fromEntries([...savedAmounts]
      .filter(([, entry]) => entry.amounts.size === 1)
      .map(([date, entry]) => [date, [...entry.amounts][0]])),
    duplicates,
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
  Object.assign(salesSnapshot, JSON.parse(localStorage.getItem(salesSnapshotKey) || '{}'));
  const savedAmounts = JSON.parse(localStorage.getItem(salesStorageKey) || '{}');
  for (const [date, amount] of Object.entries(savedAmounts)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && Number.isFinite(amount)) {
      recordedCogs[date] = amount;
    }
  }
  const savedRun = JSON.parse(localStorage.getItem(runStorageKey) || 'null');
  if (savedRun) showRun(savedRun);
  const savedDuplicates = JSON.parse(localStorage.getItem(duplicateStorageKey) || 'null');
  if (savedDuplicates) {
    const baseline = new Map(duplicateDates);
    duplicateDates.clear();
    for (const [date, status] of Object.entries(savedDuplicates)) {
      const reconciled = status === 'Duplicate' && baseline.has(date) && savedRun?.status === 'Complete';
      duplicateDates.set(date, reconciled ? 'Reconciled duplicate' : status);
    }
  }
} catch {
  $('log-message').textContent = 'Saved run details could not be loaded.';
}
renderDailySales();

$('sales-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const rows = parseCSV((await file.text()).replace(/^\uFEFF/, ''));
    const headers = (rows.shift() || []).map(value => value.trim().toLowerCase());
    const columns = ['date', 'total sales', 'total c/n', 'net sales'].map(name => headers.indexOf(name));
    const channelColumns = salesChannelHeaders.map(name => headers.indexOf(name));
    if (columns.includes(-1)) throw Error('Use CSV headers Date, Total Sales, Total C/N, and Net Sales.');
    const imported = {};
    for (const row of rows) {
      const [date, ...values] = columns.map(column => (row[column] || '').trim());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) continue;
      if (values.some(value => value === '')) continue;
      const [gross, credits, net] = values.map(value => Number(value === '-' ? 0 : value.replaceAll(',', '')));
      if ([gross, credits, net].every(Number.isFinite)) {
        const channels = channelColumns.map((column, index) => {
          const value = row[column]?.trim();
          if (column < 0 || !value) return salesSnapshot[date]?.channels?.[index] ?? null;
          const amount = Number(value === '-' ? 0 : value.replaceAll(',', ''));
          return Number.isFinite(amount) ? amount : null;
        });
        imported[date] = { channels, gross, credits, net };
      }
    }
    if (!Object.keys(imported).length) throw Error('No sales rows found with YYYY-MM-DD dates and numeric amounts.');
    Object.assign(salesSnapshot, imported);
    renderDailySales();
    localStorage.setItem(salesSnapshotKey, JSON.stringify(salesSnapshot));
    $('sales-message').textContent = Object.keys(imported).length + ' sales dates imported.';
  } catch (error) {
    $('sales-message').textContent = error.message;
  }
});

$('log-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const run = parseRunLog($('run-log').value);
    showRun(run);
    if (run.status === 'Complete') {
      Object.assign(recordedCogs, run.amounts);
      for (const date of Object.keys(run.amounts)) duplicateDates.delete(date);
    }
    for (const [date, status] of Object.entries(run.duplicates)) duplicateDates.set(date, status);
    renderDailySales();
    try {
      localStorage.setItem(runStorageKey, JSON.stringify(run));
      localStorage.setItem(salesStorageKey, JSON.stringify(recordedCogs));
      localStorage.setItem(duplicateStorageKey, JSON.stringify(Object.fromEntries(duplicateDates)));
      $('log-message').textContent = 'Run recorded in this browser.';
    } catch {
      $('log-message').textContent = 'Run displayed. Browser storage is unavailable.';
    }
  } catch (error) {
    $('log-message').textContent = error.message;
  }
});

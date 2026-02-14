// ── State ────────────────────────────────────────────────────────────────
let allCompanies = [];
let filteredCompanies = [];
const selectedIds = new Set();

// ── DOM refs ─────────────────────────────────────────────────────────────
const grid = document.getElementById('companies-grid');
const searchInput = document.getElementById('search-input');
const selectionInfo = document.getElementById('selection-info');
const selectionCount = document.getElementById('selection-count');
const exportBar = document.getElementById('export-bar');
const exportBarCount = document.getElementById('export-bar-count');
const selectAllBar = document.getElementById('select-all-bar');
const totalCountEl = document.getElementById('total-count');
const selectAllBtn = document.getElementById('select-all-btn');
const deselectAllBtn = document.getElementById('deselect-all-btn');

// ── Auth guard ────────────────────────────────────────────────────────────
fetch('/auth/me').then(r => r.json()).then(data => {
  if (!data.authenticated) location.href = '/';
  else loadCompanies();
});

// ── Load companies ────────────────────────────────────────────────────────
async function loadCompanies() {
  try {
    const res = await fetch('/api/companies');
    if (res.status === 401) { location.href = '/'; return; }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    allCompanies = data.companies || [];
    filteredCompanies = allCompanies;
    renderCompanies();
    updateSelectAllBar();
    if (allCompanies.length > 1) selectAllBar.style.display = 'flex';
  } catch (err) {
    grid.innerHTML = `<div class="empty-state">
      <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></div>
      <span>Erreur lors du chargement : ${err.message}</span>
    </div>`;
  }
}

// ── Render companies ──────────────────────────────────────────────────────
function renderCompanies() {
  if (filteredCompanies.length === 0) {
    grid.innerHTML = `<div class="empty-state">
      <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></div>
      <span>Aucune société trouvée</span>
    </div>`;
    return;
  }

  grid.innerHTML = filteredCompanies.map(company => {
    const id = company.id || company.company_id;
    const name = company.name || company.company_name || `Société ${id}`;
    const siren = company.siren || company.registration_number || '';
    const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const color = stringToColor(name);
    const isSelected = selectedIds.has(id);

    return `<div class="company-card ${isSelected ? 'selected' : ''}" data-id="${id}" data-name="${escapeHtml(name)}">
      <div class="company-checkbox">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>
      <div class="company-avatar" style="color:${color}; background:${color}18">${initials}</div>
      <div class="company-info">
        <div class="company-name">${escapeHtml(name)}</div>
        <div class="company-meta">${siren ? `SIREN : ${siren}` : `ID : ${id}`}</div>
      </div>
    </div>`;
  }).join('');

  // Attach click handlers
  grid.querySelectorAll('.company-card').forEach(card => {
    card.addEventListener('click', () => toggleCompany(card));
  });
}

// ── Toggle selection ──────────────────────────────────────────────────────
function toggleCompany(card) {
  const id = card.dataset.id;
  if (selectedIds.has(id)) {
    selectedIds.delete(id);
    card.classList.remove('selected');
  } else {
    selectedIds.add(id);
    card.classList.add('selected');
  }
  updateSelectionUI();
}

function updateSelectionUI() {
  const count = selectedIds.size;
  exportBarCount.textContent = count;
  selectionCount.textContent = count;

  if (count > 0) {
    exportBar.classList.add('visible');
    selectionInfo.style.display = 'flex';
  } else {
    exportBar.classList.remove('visible');
    selectionInfo.style.display = 'none';
  }

  updateSelectAllBar();
}

function updateSelectAllBar() {
  const all = selectedIds.size === filteredCompanies.length && filteredCompanies.length > 0;
  selectAllBtn.style.display = all ? 'none' : '';
  deselectAllBtn.style.display = all ? '' : 'none';
  totalCountEl.textContent = filteredCompanies.length;
}

// ── Select / deselect all ─────────────────────────────────────────────────
selectAllBtn.addEventListener('click', () => {
  filteredCompanies.forEach(c => selectedIds.add(c.id || c.company_id));
  renderCompanies();
  updateSelectionUI();
});

deselectAllBtn.addEventListener('click', () => {
  selectedIds.clear();
  renderCompanies();
  updateSelectionUI();
});

document.getElementById('clear-btn').addEventListener('click', () => {
  selectedIds.clear();
  renderCompanies();
  updateSelectionUI();
});

// ── Search ────────────────────────────────────────────────────────────────
searchInput.addEventListener('input', () => {
  const q = searchInput.value.toLowerCase().trim();
  filteredCompanies = q
    ? allCompanies.filter(c => {
        const name = (c.name || c.company_name || '').toLowerCase();
        const siren = (c.siren || c.registration_number || '').toLowerCase();
        return name.includes(q) || siren.includes(q);
      })
    : allCompanies;
  renderCompanies();
  updateSelectAllBar();
  if (filteredCompanies.length > 1 || q === '') {
    selectAllBar.style.display = 'flex';
  } else {
    selectAllBar.style.display = 'none';
  }
});

// ── Logout ────────────────────────────────────────────────────────────────
document.getElementById('logout-btn').addEventListener('click', async () => {
  await fetch('/auth/logout', { method: 'POST' });
  location.href = '/';
});

// ── Date modal ────────────────────────────────────────────────────────────
const dateModal = document.getElementById('date-modal');
const startDateInput = document.getElementById('start-date');
const endDateInput = document.getElementById('end-date');

document.getElementById('export-btn').addEventListener('click', openDateModal);
document.getElementById('date-modal-close').addEventListener('click', closeDateModal);
document.getElementById('date-modal-cancel').addEventListener('click', closeDateModal);
dateModal.addEventListener('click', e => { if (e.target === dateModal) closeDateModal(); });

function openDateModal() {
  const count = selectedIds.size;
  document.getElementById('date-modal-subtitle').textContent =
    `Export pour ${count} société${count > 1 ? 's' : ''}`;
  applyPreset('current-year');
  dateModal.classList.add('open');
}

function closeDateModal() {
  dateModal.classList.remove('open');
}

// ── Date presets ──────────────────────────────────────────────────────────
document.querySelectorAll('.preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    applyPreset(btn.dataset.preset);
  });
});

startDateInput.addEventListener('change', () => clearPresets());
endDateInput.addEventListener('change', () => clearPresets());

function clearPresets() {
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
}

function applyPreset(preset) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-based

  let start, end;

  if (preset === 'current-year') {
    start = `${year}-01-01`;
    end = `${year}-12-31`;
  } else if (preset === 'last-year') {
    start = `${year - 1}-01-01`;
    end = `${year - 1}-12-31`;
  } else if (preset === 'current-quarter') {
    const q = Math.floor((month - 1) / 3);
    const qStartMonth = q * 3 + 1;
    const qEndMonth = qStartMonth + 2;
    const qEndDay = new Date(year, qEndMonth, 0).getDate();
    start = `${year}-${pad(qStartMonth)}-01`;
    end = `${year}-${pad(qEndMonth)}-${pad(qEndDay)}`;
  } else if (preset === 'last-quarter') {
    let q = Math.floor((month - 1) / 3) - 1;
    let qYear = year;
    if (q < 0) { q = 3; qYear = year - 1; }
    const qStartMonth = q * 3 + 1;
    const qEndMonth = qStartMonth + 2;
    const qEndDay = new Date(qYear, qEndMonth, 0).getDate();
    start = `${qYear}-${pad(qStartMonth)}-01`;
    end = `${qYear}-${pad(qEndMonth)}-${pad(qEndDay)}`;
  }

  startDateInput.value = start;
  endDateInput.value = end;
}

function pad(n) { return String(n).padStart(2, '0'); }

// ── Launch export ─────────────────────────────────────────────────────────
document.getElementById('launch-export-btn').addEventListener('click', () => {
  const startDate = startDateInput.value;
  const endDate = endDateInput.value;

  if (!startDate || !endDate) {
    alert('Veuillez sélectionner une période valide.');
    return;
  }
  if (startDate > endDate) {
    alert('La date de début doit être antérieure à la date de fin.');
    return;
  }

  closeDateModal();
  openProgressModal(startDate, endDate);
});

// ── Progress modal ────────────────────────────────────────────────────────
const progressModal = document.getElementById('progress-modal');
const exportList = document.getElementById('export-list');
const progressSubtitle = document.getElementById('progress-subtitle');
const progressDoneBtn = document.getElementById('progress-done-btn');
const progressCloseBtn = document.getElementById('progress-modal-close');
const exportSummary = document.getElementById('export-summary');

progressDoneBtn.addEventListener('click', closeProgressModal);
progressCloseBtn.addEventListener('click', closeProgressModal);
progressModal.addEventListener('click', e => { if (e.target === progressModal) closeProgressModal(); });

function closeProgressModal() {
  progressModal.classList.remove('open');
}

async function openProgressModal(startDate, endDate) {
  const companies = allCompanies.filter(c => selectedIds.has(c.id || c.company_id));
  progressModal.classList.add('open');
  progressCloseBtn.style.display = 'none';
  progressDoneBtn.style.display = 'none';
  exportSummary.style.display = 'none';

  const total = companies.length;
  let doneCount = 0;
  let errorCount = 0;

  progressSubtitle.textContent = `Génération de ${total} fichier${total > 1 ? 's' : ''} FEC…`;
  document.getElementById('summary-total').textContent = total;

  // Build initial list
  const items = companies.map(c => ({
    id: c.id || c.company_id,
    name: c.name || c.company_name || `Société ${c.id}`,
    status: 'pending',
    exportId: null,
    fileUrl: null,
  }));

  renderExportList(items);

  // Process all in parallel (create exports)
  await Promise.all(items.map(async (item) => {
    try {
      // Step 1: create export
      setItemStatus(item, 'processing', 'Création de l\'export…');
      const createRes = await fetch(`/api/companies/${item.id}/exports/fecs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ start_date: startDate, end_date: endDate }),
      });

      if (!createRes.ok) {
        const err = await createRes.json().catch(() => ({}));
        throw new Error(err.message || err.error || `HTTP ${createRes.status}`);
      }

      const createData = await createRes.json();
      item.exportId = createData.id || createData.fec?.id || createData.export?.id;

      if (!item.exportId) {
        // If we get a file URL directly
        const url = createData.file_url || createData.url || createData.download_url;
        if (url) {
          item.fileUrl = url;
          setItemStatus(item, 'done', 'Prêt à télécharger', url);
          doneCount++;
          updateSummary(doneCount, errorCount, total);
          return;
        }
        throw new Error('ID d\'export introuvable');
      }

      // Step 2: poll for completion
      setItemStatus(item, 'processing', 'En cours de génération…');
      const fileUrl = await pollExport(item.id, item.exportId, item);
      item.fileUrl = fileUrl;
      setItemStatus(item, 'done', 'Prêt à télécharger', fileUrl);
      doneCount++;
      updateSummary(doneCount, errorCount, total);

      // Auto-download
      triggerDownload(fileUrl, `FEC_${sanitizeFilename(item.name)}_${startDate}_${endDate}.txt`);

    } catch (err) {
      setItemStatus(item, 'error', err.message || 'Erreur inconnue');
      errorCount++;
      updateSummary(doneCount, errorCount, total);
    }
  }));

  // All done
  progressSubtitle.textContent = `Export terminé (${doneCount} réussi${doneCount > 1 ? 's' : ''}${errorCount ? `, ${errorCount} erreur${errorCount > 1 ? 's' : ''}` : ''})`;
  progressDoneBtn.style.display = '';
  progressCloseBtn.style.display = '';
  exportSummary.style.display = 'flex';

  const summaryErrors = document.getElementById('summary-errors');
  if (errorCount > 0) {
    summaryErrors.textContent = `${errorCount} erreur${errorCount > 1 ? 's' : ''}`;
    summaryErrors.style.display = '';
  }
}

async function pollExport(companyId, exportId, item, maxAttempts = 60) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await sleep(3000); // poll every 3s

    const res = await fetch(`/api/companies/${companyId}/exports/fecs/${exportId}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    const export_ = data.fec || data.export || data;
    const status = export_.status || export_.state;
    const fileUrl = export_.file_url || export_.url || export_.download_url;

    if (status === 'done' || status === 'completed' || status === 'finished' || status === 'ready') {
      if (fileUrl) return fileUrl;
      throw new Error('Fichier non disponible');
    }

    if (status === 'failed' || status === 'error') {
      throw new Error(export_.error_message || 'Génération échouée');
    }

    // Update status text
    const attempt_pct = Math.round((attempt / maxAttempts) * 100);
    setItemStatus(item, 'processing', `Génération… ${attempt_pct < 5 ? '' : attempt_pct + '%'}`);
  }

  throw new Error('Délai d\'attente dépassé');
}

function renderExportList(items) {
  exportList.innerHTML = items.map(item => `
    <div class="export-item" id="export-item-${item.id}">
      <div class="export-item-icon pending" id="icon-${item.id}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
      </div>
      <div class="export-item-info">
        <div class="export-item-name">${escapeHtml(item.name)}</div>
        <div class="export-item-status" id="status-${item.id}">En attente…</div>
      </div>
      <div class="export-item-action" id="action-${item.id}"></div>
    </div>
  `).join('');
}

function setItemStatus(item, status, message, downloadUrl) {
  const iconEl = document.getElementById(`icon-${item.id}`);
  const statusEl = document.getElementById(`status-${item.id}`);
  const actionEl = document.getElementById(`action-${item.id}`);

  if (!iconEl) return;

  iconEl.className = `export-item-icon ${status}`;

  const icons = {
    pending: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
    processing: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`,
    done: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    error: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  };

  iconEl.innerHTML = icons[status] || icons.pending;
  statusEl.textContent = message;
  statusEl.className = `export-item-status ${status}`;

  if (status === 'done' && downloadUrl) {
    actionEl.innerHTML = `<a href="${downloadUrl}" target="_blank" class="download-btn">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
        <polyline points="7 10 12 15 17 10"/>
        <line x1="12" y1="15" x2="12" y2="3"/>
      </svg>
      Télécharger
    </a>`;
  }
}

function updateSummary(done, errors, total) {
  document.getElementById('summary-done').textContent = done + errors;
  document.getElementById('summary-total').textContent = total;
}

// ── Helpers ───────────────────────────────────────────────────────────────
function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function triggerDownload(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.target = '_blank';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function sanitizeFilename(name) {
  return name.replace(/[^a-zA-Z0-9À-ÿ\s_-]/g, '').replace(/\s+/g, '_').slice(0, 50);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stringToColor(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colors = ['#4f6ef7', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0891b2', '#be185d', '#65a30d'];
  return colors[Math.abs(hash) % colors.length];
}

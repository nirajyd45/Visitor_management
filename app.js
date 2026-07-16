/* ===================================================
   POLICE STATION – VISITOR MANAGEMENT SYSTEM
   app.js  –  All logic: DB, UI, Validation, Export
   =================================================== */

'use strict';

// ──────────────────────────────────────────────────
// 1.  LOCAL DATABASE (IndexedDB wrapper)
// ──────────────────────────────────────────────────
const DB_NAME    = 'PoliceVMS';
const DB_VERSION = 1;
const STORE      = 'visitors';
let   db         = null;

function openDB() {
  return new Promise((resolve, reject) => {
    if (db) { resolve(db); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(STORE)) {
        const store = d.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('visitDate', 'visitDate', { unique: false });
        store.createIndex('token',     'token',     { unique: true });
      }
    };

    req.onsuccess = (e) => { db = e.target.result; resolve(db); };
    req.onerror   = (e) => reject(e.target.error);
  });
}

function dbAdd(record) {
  return openDB().then(d => new Promise((resolve, reject) => {
    const tx  = d.transaction(STORE, 'readwrite');
    const req = tx.objectStore(STORE).add(record);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  }));
}

function dbGetAll() {
  return openDB().then(d => new Promise((resolve, reject) => {
    const tx  = d.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  }));
}

function dbDelete(id) {
  return openDB().then(d => new Promise((resolve, reject) => {
    const tx  = d.transaction(STORE, 'readwrite');
    const req = tx.objectStore(STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror   = () => reject(req.error);
  }));
}

// ──────────────────────────────────────────────────
// 2.  TOKEN GENERATOR
// ──────────────────────────────────────────────────
async function generateToken() {
  const all    = await dbGetAll();
  const today  = todayString();
  const todayEntries = all.filter(r => r.visitDate === today);
  const serial = String(todayEntries.length + 1).padStart(3, '0');
  const ymd    = today.replace(/-/g, '').slice(2); // YYMMDD
  return `VIS-${ymd}-${serial}`;
}

// ──────────────────────────────────────────────────
// 3.  DATE / TIME HELPERS
// ──────────────────────────────────────────────────
function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
}

function pad2(n) { return String(n).padStart(2, '0'); }

function formatDateDisplay(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d} ${months[parseInt(m)-1]} ${y}`;
}

function formatTimeDisplay(timeStr) {
  if (!timeStr) return '—';
  const [h, m, s] = timeStr.split(':');
  const hour = parseInt(h);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h12  = hour % 12 || 12;
  return `${pad2(h12)}:${m}:${s || '00'} ${ampm}`;
}

// ──────────────────────────────────────────────────
// 4.  LIVE CLOCK
// ──────────────────────────────────────────────────
function startClock() {
  const tickClock = () => {
    const now  = new Date();
    const h    = pad2(now.getHours());
    const m    = pad2(now.getMinutes());
    const s    = pad2(now.getSeconds());
    const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const months = ['January','February','March','April','May','June',
                    'July','August','September','October','November','December'];

    document.getElementById('clockTime').textContent = `${h}:${m}:${s}`;
    document.getElementById('clockDate').textContent =
      `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;

    // Update auto-display on form
    document.getElementById('visitDateDisplay').textContent = formatDateDisplay(todayString());
    document.getElementById('visitTimeDisplay').textContent =
      formatTimeDisplay(`${h}:${m}:${s}`);
  };
  tickClock();
  setInterval(tickClock, 1000);
}

// ──────────────────────────────────────────────────
// 5.  TOKEN DISPLAY INIT
// ──────────────────────────────────────────────────
async function refreshTokenDisplay() {
  const token = await generateToken();
  document.getElementById('tokenDisplay').textContent = token;
}

// ──────────────────────────────────────────────────
// 6.  TAB SWITCHING
// ──────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-selected', 'false');
  });

  document.getElementById(`panel-${tab}`).classList.add('active');
  const activeBtn = document.getElementById(`tab-${tab}`);
  activeBtn.classList.add('active');
  activeBtn.setAttribute('aria-selected', 'true');

  if (tab === 'records') loadRecords();
}

// ──────────────────────────────────────────────────
// 7.  FORM VALIDATION
// ──────────────────────────────────────────────────
function validateForm() {
  let ok = true;
  const fields = [
    { id: 'visitorName',  msg: 'Please enter visitor\'s full name.' },
    { id: 'fatherName',   msg: 'Please enter father\'s name.' },
    { id: 'mobileNumber', msg: 'Enter a valid 10-digit mobile number.' },
    { id: 'occupation',   msg: 'Please enter visitor\'s occupation.' },
    { id: 'address',      msg: 'Please enter the home address.' },
    { id: 'reasonVisit',  msg: 'Please select a reason for visit.' },
  ];

  fields.forEach(f => {
    const el  = document.getElementById(f.id);
    const err = document.getElementById(`err-${f.id}`);
    el.classList.remove('invalid');
    err.textContent = '';

    if (!el.value.trim()) {
      el.classList.add('invalid');
      err.textContent = f.msg;
      ok = false;
    }
  });

  // Mobile extra validation
  const mob = document.getElementById('mobileNumber');
  if (mob.value && !/^\d{10}$/.test(mob.value.trim())) {
    mob.classList.add('invalid');
    document.getElementById('err-mobileNumber').textContent = 'Mobile number must be exactly 10 digits.';
    ok = false;
  }

  return ok;
}

function clearErrors() {
  document.querySelectorAll('.field-error').forEach(e => e.textContent = '');
  document.querySelectorAll('.invalid').forEach(e => e.classList.remove('invalid'));
}

// ──────────────────────────────────────────────────
// 8.  FORM SUBMIT
// ──────────────────────────────────────────────────
document.getElementById('visitorForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validateForm()) return;

  const now   = new Date();
  const hh    = pad2(now.getHours());
  const mm    = pad2(now.getMinutes());
  const ss    = pad2(now.getSeconds());

  const reasonEl = document.getElementById('reasonVisit');
  let reason = reasonEl.value.trim();
  if (reason === 'Other') {
    const custom = document.getElementById('customReason').value.trim();
    reason = custom ? `Other: ${custom}` : 'Other';
  }

  const token = await generateToken();

  const record = {
    token,
    visitorName:  document.getElementById('visitorName').value.trim(),
    fatherName:   document.getElementById('fatherName').value.trim(),
    mobileNumber: document.getElementById('mobileNumber').value.trim(),
    occupation:   document.getElementById('occupation').value.trim(),
    address:      document.getElementById('address').value.trim(),
    reason,
    visitDate:    todayString(),
    visitTime:    `${hh}:${mm}:${ss}`,
    enteredAt:    now.toISOString(),
  };

  try {
    await dbAdd(record);
    showToast(`Token ${token} assigned to ${record.visitorName}.`);
    clearForm();
    await refreshTokenDisplay();
  } catch (err) {
    alert('Error saving record: ' + err.message);
  }
});

// ──────────────────────────────────────────────────
// 9.  CLEAR FORM
// ──────────────────────────────────────────────────
function clearForm() {
  document.getElementById('visitorForm').reset();
  document.getElementById('customReasonGroup').style.display = 'none';
  clearErrors();
}

// Reason selector – show custom input when "Other" chosen
document.getElementById('reasonVisit').addEventListener('change', (e) => {
  document.getElementById('customReasonGroup').style.display =
    e.target.value === 'Other' ? 'block' : 'none';
});

// ──────────────────────────────────────────────────
// 10. TOAST NOTIFICATION
// ──────────────────────────────────────────────────
let toastTimer = null;

function showToast(msg) {
  const toast = document.getElementById('successToast');
  document.getElementById('toastMsg').textContent = msg;
  toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 4500);
}

// ──────────────────────────────────────────────────
// 11. LOAD & RENDER RECORDS
// ──────────────────────────────────────────────────
let allRecords = [];
let deleteTargetId = null;

async function loadRecords() {
  allRecords = await dbGetAll();

  const dateFilter   = document.getElementById('filterDate').value;   // 'YYYY-MM-DD' or ''
  const searchFilter = document.getElementById('searchName').value.trim().toLowerCase();

  let filtered = [...allRecords];

  if (dateFilter) {
    filtered = filtered.filter(r => r.visitDate === dateFilter);
  }

  if (searchFilter) {
    filtered = filtered.filter(r =>
      r.visitorName.toLowerCase().includes(searchFilter) ||
      r.mobileNumber.includes(searchFilter)
    );
  }

  // Sort newest first
  filtered.sort((a, b) => new Date(b.enteredAt) - new Date(a.enteredAt));

  renderTable(filtered);
  updateStats(filtered);
}

function renderTable(records) {
  const tbody   = document.getElementById('recordsBody');
  const noRec   = document.getElementById('noRecords');
  const tableEl = document.getElementById('recordsTable');

  tbody.innerHTML = '';

  if (records.length === 0) {
    tableEl.style.display = 'none';
    noRec.style.display   = 'block';
    return;
  }

  tableEl.style.display = 'table';
  noRec.style.display   = 'none';

  records.forEach((r, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td><span class="token-badge">${escHtml(r.token)}</span></td>
      <td><strong>${escHtml(r.visitorName)}</strong></td>
      <td>${escHtml(r.fatherName)}</td>
      <td>${escHtml(r.mobileNumber)}</td>
      <td>${escHtml(r.occupation || '')}</td>
      <td class="addr-cell" title="${escHtml(r.address)}">${escHtml(r.address)}</td>
      <td><span class="reason-pill" title="${escHtml(r.reason)}">${escHtml(r.reason)}</span></td>
      <td>${formatDateDisplay(r.visitDate)}</td>
      <td>${formatTimeDisplay(r.visitTime)}</td>
      <td>
        <div class="action-cell">
          <button class="btn btn-icon btn-view" title="View Details"
            onclick="viewRecord(${r.id})">👁️</button>
          <button class="btn btn-icon btn-del"  title="Delete Record"
            onclick="openDeleteModal(${r.id})">🗑️</button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function updateStats(filtered) {
  const today = todayString();
  document.getElementById('statTotalNum').textContent    = allRecords.length;
  document.getElementById('statTodayNum').textContent    = allRecords.filter(r => r.visitDate === today).length;
  document.getElementById('statFilteredNum').textContent = filtered.length;
}

// ──────────────────────────────────────────────────
// 12. CLEAR FILTERS
// ──────────────────────────────────────────────────
function clearFilters() {
  document.getElementById('filterDate').value  = '';
  document.getElementById('searchName').value  = '';
  loadRecords();
}

// ──────────────────────────────────────────────────
// 13. VIEW RECORD DETAIL MODAL
// ──────────────────────────────────────────────────
function viewRecord(id) {
  const r = allRecords.find(x => x.id === id);
  if (!r) return;

  document.getElementById('viewModalName').textContent = r.visitorName;

  const grid = document.getElementById('viewModalContent');
  grid.innerHTML = `
    <div class="detail-item">
      <span class="detail-label">Token Number</span>
      <span class="detail-value">${escHtml(r.token)}</span>
    </div>
    <div class="detail-item">
      <span class="detail-label">Visit Date</span>
      <span class="detail-value">${formatDateDisplay(r.visitDate)}</span>
    </div>
    <div class="detail-item">
      <span class="detail-label">Visit Time</span>
      <span class="detail-value">${formatTimeDisplay(r.visitTime)}</span>
    </div>
    <div class="detail-item">
      <span class="detail-label">Mobile Number</span>
      <span class="detail-value">${escHtml(r.mobileNumber)}</span>
    </div>
    <div class="detail-item">
      <span class="detail-label">Occupation</span>
      <span class="detail-value">${escHtml(r.occupation || '—')}</span>
    </div>
    <div class="detail-item">
      <span class="detail-label">Father's Name</span>
      <span class="detail-value">${escHtml(r.fatherName)}</span>
    </div>
    <div class="detail-item">
      <span class="detail-label">Reason for Visit</span>
      <span class="detail-value">${escHtml(r.reason)}</span>
    </div>
    <div class="detail-item detail-item--full">
      <span class="detail-label">Home Address</span>
      <span class="detail-value">${escHtml(r.address)}</span>
    </div>
  `;

  document.getElementById('viewModal').style.display = 'flex';
}

function closeViewModal() {
  document.getElementById('viewModal').style.display = 'none';
}

// ──────────────────────────────────────────────────
// 14. DELETE MODAL
// ──────────────────────────────────────────────────
function openDeleteModal(id) {
  deleteTargetId = id;
  document.getElementById('deleteModal').style.display = 'flex';
}

function closeDeleteModal() {
  deleteTargetId = null;
  document.getElementById('deleteModal').style.display = 'none';
}

async function confirmDelete() {
  if (deleteTargetId === null) return;
  try {
    await dbDelete(deleteTargetId);
    closeDeleteModal();
    showToast('Visitor record deleted.');
    loadRecords();
  } catch (err) {
    alert('Error deleting record: ' + err.message);
  }
}

// Close modals on overlay click
document.getElementById('deleteModal').addEventListener('click', (e) => {
  if (e.target === document.getElementById('deleteModal')) closeDeleteModal();
});
document.getElementById('viewModal').addEventListener('click', (e) => {
  if (e.target === document.getElementById('viewModal')) closeViewModal();
});

// ──────────────────────────────────────────────────
// 15. EXPORT TO EXCEL
// ──────────────────────────────────────────────────
function exportToExcel() {
  if (!allRecords || allRecords.length === 0) {
    alert('No records available to export.');
    return;
  }

  const dateFilter   = document.getElementById('filterDate').value;
  const searchFilter = document.getElementById('searchName').value.trim().toLowerCase();

  let toExport = [...allRecords].sort((a,b) => new Date(a.enteredAt) - new Date(b.enteredAt));

  if (dateFilter)   toExport = toExport.filter(r => r.visitDate === dateFilter);
  if (searchFilter) toExport = toExport.filter(r =>
    r.visitorName.toLowerCase().includes(searchFilter) ||
    r.mobileNumber.includes(searchFilter)
  );

  if (toExport.length === 0) {
    alert('No records match the current filter to export.');
    return;
  }

  // Build worksheet rows
  const wsData = [
    [
      'S.No.', 'Token No.', 'Visitor Name', "Father's Name",
      'Mobile Number', 'Occupation', 'Address', 'Reason for Visit', 'Visit Date', 'Visit Time'
    ],
    ...toExport.map((r, i) => [
      i + 1,
      r.token,
      r.visitorName,
      r.fatherName,
      r.mobileNumber,
      r.occupation || '',
      r.address,
      r.reason,
      formatDateDisplay(r.visitDate),
      formatTimeDisplay(r.visitTime),
    ])
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Column widths
  ws['!cols'] = [
    { wch: 6 }, { wch: 18 }, { wch: 22 }, { wch: 22 },
    { wch: 14 }, { wch: 18 }, { wch: 36 }, { wch: 28 }, { wch: 16 }, { wch: 14 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Visitor Records');

  // Filename: include date if filtered
  const label = dateFilter ? `_${dateFilter}` : '_All';
  const fname = `Police_Station_Visitors${label}_${new Date().toISOString().slice(0,10)}.xlsx`;

  XLSX.writeFile(wb, fname);
  showToast(`Excel report exported: ${fname}`);
}

// ──────────────────────────────────────────────────
// 16. HELPER – HTML ESCAPE
// ──────────────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ──────────────────────────────────────────────────
// 17. MOBILE NUMBER – DIGITS ONLY
// ──────────────────────────────────────────────────
document.getElementById('mobileNumber').addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
});

// ──────────────────────────────────────────────────
// 18. KEYBOARD SHORTCUT: Esc to close modals
// ──────────────────────────────────────────────────
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeDeleteModal();
    closeViewModal();
  }
});

// ──────────────────────────────────────────────────
// 19. INIT
// ──────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  startClock();
  await openDB();
  await refreshTokenDisplay();
  document.getElementById('footerYear').textContent = new Date().getFullYear();

  // Set today's date as default for records filter
  document.getElementById('filterDate').value = todayString();
});

// ============================================================================
// LAB INVENTORY & PROCUREMENT WEB APP (ISO 15189 / LA / HA / Poka-Yoke)
// - All displayed/printed dates in Thai Buddhist Era (พ.ศ.)
// - Per-delivery F-LAB-91 evaluation (ประเมินทุกรอบที่ส่งของตาม Invoice)
// - Role/PIN switching for Head vs Staff Audit Trail
// ============================================================================

const THAI_MONTHS = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];

function toThaiShort(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()+543}`;
}

function toThaiLong(dateStr) {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (isNaN(d.getTime())) return '-';
  return `${d.getDate()} ${THAI_MONTHS[d.getMonth()]} พ.ศ. ${d.getFullYear()+543}`;
}

function toThaiLongTime() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `วันที่ ${d.getDate()} ${THAI_MONTHS[d.getMonth()]} พ.ศ. ${d.getFullYear()+543} เวลา ${hh}:${mm} น.`;
}

function todayIso() { return new Date().toISOString().slice(0, 10); }

function addWorkingDaysIso(startDate, workDays = 14) {
  const d = startDate ? new Date(startDate) : new Date();
  let added = 0;
  while (added < workDays) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) added++;
  }
  return d.toISOString().slice(0, 10);
}

function getOfficialPosition(name) {
  const n = (name || '').trim();
  if (n === HEAD_FIXED_NAME || n.includes('มาริณี')) return HEAD_FIXED_POS;
  if (n === STAFF_FIXED_NAME || n.includes('ศิริพร')) return STAFF_FIXED_POS;
  const u = (typeof STATE !== 'undefined' && STATE.users) ? STATE.users.find(x => x.name === n) : null;
  return (u && u.position) ? u.position : 'นักเทคนิคการแพทย์';
}

function signatureBoxesHtml(reqName = STAFF_FIXED_NAME, reqPos = STAFF_FIXED_POS, reqDate = '', headName = HEAD_FIXED_NAME, headPos = HEAD_FIXED_POS, headDate = '') {
  const dots = '................................................';
  return `
    <div style="display:flex;gap:18px;margin-top:24px;page-break-inside:avoid">
      <div style="flex:1;border:1.5px solid #334155;padding:16px 18px;text-align:center;line-height:1.9;background:#fff">
        <div style="font-weight:700;margin-bottom:10px">ผู้จัดทำ / ผู้ตรวจสอบคลัง</div>
        <div>ลงชื่อ ${dots}</div>
        <div>( ${reqName || dots} )</div>
        <div>ตำแหน่ง ${reqPos}</div>
        <div>วันที่ ${reqDate || '.......... / .......... / ..........'}</div>
      </div>
      <div style="flex:1;border:1.5px solid #334155;padding:16px 18px;text-align:center;line-height:1.9;background:#fff">
        <div style="font-weight:700;margin-bottom:10px">ความเห็น / อนุมัติ (หัวหน้ากลุ่มงาน)</div>
        <div>ลงชื่อ ${dots}</div>
        <div>( ${headName || dots} )</div>
        <div>ตำแหน่ง ${headPos}</div>
        <div>วันที่ ${headDate || '.......... / .......... / ..........'}</div>
      </div>
    </div>`;
}

const FLAB91_CRITERIA = [
  { cat: 'คุณภาพสินค้า', items: [
    '1. พัสดุหรืองานจ้างในการส่งมอบตรงตามลักษณะที่กำหนดไว้',
    '2. การบรรจุหีบห่อเรียบร้อย',
    '3. พัสดุไม่ชำรุดเสียหาย',
    '4. การขนส่งอยู่ในสภาวะเหมาะสม',
    '5. กรณีที่เป็นวัสดุทางการแพทย์ต้องมีอายุการใช้งานอย่างน้อย 6 เดือน',
    '6. กรณีน้ำยาตรวจ ซึ่งมีอายุสั้นตั้งแต่วันที่ผลิตไม่เกิน 1 ปี และอายุการใช้งานที่เหลือไม่น้อยกว่า 6 เดือน',
    '7. กรณี Cell control ต้องส่งของที่มีอายุการใช้งานที่เหลือไม่น้อยกว่า 1.5 เดือน'
  ]},
  { cat: 'การส่งมอบ', items: [
    '1. ส่งพัสดุ ภายในระยะเวลาที่กำหนด (ไม่เกิน 14 วัน)',
    '2. พัสดุมีความถูกต้อง ครบถ้วน ตามใบสั่งซื้อ/ สั่งจ้าง',
    '3. ใบกำกับสินค้าถูกต้อง ครบถ้วน',
    '4. มีใบเสนอราคาส่งแนบมาด้วยทุกครั้ง'
  ]},
  { cat: 'บริการหลังขาย', items: [
    '1. มีการประกันคุณภาพหรือข้อกำหนดการบริการหลังการส่งมอบ กรณีเช่น ครุภัณฑ์ อุปกรณ์',
    '2. การสนับสนุนด้านวิชาการ เช่น การอบรมทางวิชาการ/ สนับสนุนเอกสาร',
    '3. สนับสนุนงานคุณภาพ เช่น EQA หรือ Inter lab comparison'
  ]}
];

const STORE_KEY = 'lab_proc_v3_state';
const HEAD_FIXED_NAME = 'นางสาวมาริณี วัชรสุตานนท์';
const HEAD_FIXED_POS = 'นักเทคนิคการแพทย์ชำนาญการ';
const STAFF_FIXED_NAME = 'นางสาวศิริพร ไพรเขต';
const STAFF_FIXED_POS = 'นักเทคนิคการแพทย์ปฏิบัติการ';
let STATE = loadState();
let CURRENT_TAB = 'stock';

function defaultUsers() {
  return [
    { id: 'U-01', name: STAFF_FIXED_NAME, position: STAFF_FIXED_POS, systemRole: 'ผู้รับผิดชอบคลัง', role: 'staff', pin: '1111' },
    { id: 'U-02', name: HEAD_FIXED_NAME, position: HEAD_FIXED_POS, systemRole: 'หัวหน้ากลุ่มงานเทคนิคการแพทย์', role: 'head', pin: '1234' },
    { id: 'U-00', name: 'ผู้ดูแลระบบ (Admin)', position: 'System Administrator', systemRole: 'ผู้ดูแลระบบ', role: 'admin', pin: '9999' }
  ];
}

function isHiddenOnPrintBloodItem(name) {
  const n = (name || '').trim();
  return /^(LPRC|LDPRC|PRC|FFP)\b/i.test(n) || n === 'FFP';
}

function loadState() {
  const raw = localStorage.getItem(STORE_KEY);
  let st = null;
  if (raw) { try { st = JSON.parse(raw); } catch (e) {} }
  if (!st) {
    st = {
      apiUrl: '',
      apiSecret: '',
      geminiKey: '',
      users: defaultUsers(),
      currentUser: null,
      items: (window.SEED_ITEMS || []).filter(x => x.group && x.group.trim() !== '').map(x => ({ ...x })),
      vendors: (window.SEED_VENDORS || []).map(x => ({ ...x })),
      prs: [], pos: [], receives: [], evals: [],
      logs: [{ id: 'LOG-001', ts: new Date().toISOString(), user: 'System', action: 'INIT', detail: 'เริ่มต้นระบบ Web App พร้อมข้อมูล 201 รายการ' }]
    };
  }
  st.items = (st.items || []).filter(x => x.group && x.group.trim() !== '' && x.name && x.name.trim() !== '' && x.name.trim() !== '-');
  if (st.apiSecret === undefined) st.apiSecret = '';
  if (st.geminiKey === undefined) st.geminiKey = '';
  if (!st.users || !st.users.length) st.users = defaultUsers();
  st.users.forEach(u => {
    if (u.id === 'U-01' || (u.name && u.name.includes('ศิริพร'))) {
      u.name = STAFF_FIXED_NAME;
      u.position = STAFF_FIXED_POS;
      u.systemRole = 'ผู้รับผิดชอบคลัง';
    }
    if (u.id === 'U-02' || (u.name && u.name.includes('มาริณี'))) {
      u.name = HEAD_FIXED_NAME;
      u.position = HEAD_FIXED_POS;
      u.systemRole = 'หัวหน้ากลุ่มงานเทคนิคการแพทย์';
    }
    if (u.role === 'admin') u.systemRole = 'ผู้ดูแลระบบ';
  });
  if (!st.users.some(u => u.role === 'admin')) st.users.push(defaultUsers()[2]);
  // Support ?api=...&sec=...&gk=... query params for instant mobile sync!
  const qp = new URLSearchParams(window.location.search);
  const qApi = qp.get('api');
  const qSec = qp.get('sec');
  const qGk = qp.get('gk');
  if (qApi) st.apiUrl = qApi.trim();
  if (qSec !== null) st.apiSecret = qSec.trim();
  if (qGk) st.geminiKey = qGk.trim();
  if (!st.apiUrl && window.SEED_ITEMS && st.items.length !== window.SEED_ITEMS.filter(x => x.group && x.group.trim() !== '').length) {
    st.items = window.SEED_ITEMS.filter(x => x.group && x.group.trim() !== '').map(x => ({ ...x }));
  }
  return st;
}

function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function sha256Hex(str) {
  if (!window.crypto || !window.crypto.subtle) return '';
  const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str || '')));
  return 'sha256:' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function isHeadOrAdmin() {
  return STATE.currentUser && (STATE.currentUser.role === 'head' || STATE.currentUser.role === 'admin');
}
function isStaffOrAdmin() {
  return STATE.currentUser && (STATE.currentUser.role === 'staff' || STATE.currentUser.role === 'head' || STATE.currentUser.role === 'admin');
}

function roleLabel(role) {
  if (role === 'admin') return 'ผู้ดูแลระบบ (Admin)';
  if (role === 'head') return 'หัวหน้ากลุ่มงานเทคนิคการแพทย์';
  return 'ผู้รับผิดชอบคลัง';
}

function saveState() {
  localStorage.setItem(STORE_KEY, JSON.stringify(STATE));
  updateBadges();
}

function addLog(action, detail) {
  const id = 'LOG-' + String(STATE.logs.length + 1).padStart(3, '0');
  const actor = `${STATE.currentUser.name} (${STATE.currentUser.position || ''} - ${STATE.currentUser.role === 'head' ? 'หัวหน้า' : 'ผู้รับผิดชอบ'})`;
  STATE.logs.unshift({ id, ts: new Date().toISOString(), user: actor, action, detail });
}

function getOnOrderQty(itemId) {
  return STATE.pos
    .filter(p => p.itemId === itemId && p.status !== 'ปิดยอดแล้ว')
    .reduce((sum, p) => sum + Math.max(0, p.ordered - p.received), 0);
}

function getItemStatus(it) {
  const onOrder = getOnOrderQty(it.itemId);
  const net = it.stock + onOrder;
  if (it.stock <= 0) return onOrder > 0 ? 'รอของจาก PO' : 'หมด';
  if (net <= it.min) return 'ควรเติมทันที';
  return 'OK';
}

// Group receives by delivery round (poId + recDate + invoiceNo) for per-delivery F-LAB-91!
function getPendingEvaluations() {
  const evalKeys = new Set(STATE.evals.map(e => e.deliveryKey));
  const groups = {};
  STATE.receives.forEach(r => {
    if (r.releaseStatus === 'ปฏิเสธรับ') return;
    const key = `${r.poId}__${r.recDate}__${r.invoiceNo}`;
    if (evalKeys.has(key)) return;
    if (!groups[key]) {
      const po = STATE.pos.find(p => p.poId === r.poId) || {};
      groups[key] = {
        deliveryKey: key,
        poId: r.poId,
        vendor: po.vendor || '-',
        orderDate: po.orderDate || '',
        recDate: r.recDate,
        invoiceNo: r.invoiceNo,
        items: []
      };
    }
    groups[key].items.push(`${r.name} (x${r.qty})`);
  });
  return Object.values(groups);
}

function updateBadges() {
  const pendingPr = new Set(STATE.prs.filter(p => p.status === 'รออนุมัติ').map(p => p.prId)).size;
  const openPo = STATE.pos.filter(p => p.ordered > p.received).length;
  const pendingEval = getPendingEvaluations().length;

  document.getElementById('cntPr').innerHTML = pendingPr ? `<span class="badge b-warn">${pendingPr}</span>` : '';
  document.getElementById('cntPo').innerHTML = openPo ? `<span class="badge b-blue">${openPo}</span>` : '';
  document.getElementById('cntEval').innerHTML = pendingEval ? `<span class="badge b-red">${pendingEval}</span>` : '';
  document.getElementById('connStatus').innerText = STATE.apiUrl ? 'เชื่อม Google Sheets แล้ว' : 'โหมดทดลอง (Local)';
  const syncBtn = document.getElementById('syncBtn');
  if (syncBtn) syncBtn.style.display = STATE.apiUrl ? 'inline-block' : 'none';

  const ub = document.getElementById('userBadge');
  const setBtn = document.getElementById('settingsBtn');
  if (STATE.currentUser) {
    ub.innerText = `${roleLabel(STATE.currentUser.role)}: ${STATE.currentUser.name}`;
    ub.className = STATE.currentUser.role === 'admin' ? 'badge b-admin' : (STATE.currentUser.role === 'head' ? 'badge b-ok' : 'badge b-warn');
    if (setBtn) setBtn.style.display = isHeadOrAdmin() ? 'inline-block' : 'none';
  }
}

function switchTab(tab, btn) {
  CURRENT_TAB = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  render();
}

function render() {
  updateBadges();
  if (CURRENT_TAB === 'stock') renderStockTab();
  else if (CURRENT_TAB === 'approve') renderApproveTab();
  else if (CURRENT_TAB === 'receive') renderReceiveTab();
  else if (CURRENT_TAB === 'eval') renderEvalTab();
  else if (CURRENT_TAB === 'audit') renderAuditTab();
}

// ============================================================================
// TAB 1: STOCK REPORT & CREATE PR
// ============================================================================
let filterGroup = 'ทั้งหมด', filterStatus = 'ทั้งหมด', filterSearch = '';

function renderStockTab() {
  const groups = ['ทั้งหมด', ...new Set(STATE.items.map(i => i.group))];
  const canHeadEdit = isHeadOrAdmin();
  const canStaffEdit = isStaffOrAdmin();

  document.getElementById('mainContent').innerHTML = `
    <div class="card no-print">
      <div class="toolbar">
        <div class="field"><label>กลุ่มงาน</label>
          <select id="selFilterGroup" onchange="filterGroup=this.value;updateStockTableOnly()">${groups.map(g=>`<option ${g===filterGroup?'selected':''}>${g}</option>`).join('')}</select>
        </div>
        <div class="field"><label>สถานะ</label>
          <select id="selFilterStatus" onchange="filterStatus=this.value;updateStockTableOnly()">
            <option ${filterStatus==='ทั้งหมด'?'selected':''}>ทั้งหมด</option>
            <option ${filterStatus==='ต้องซื้อ (หมด/ควรเติม)'?'selected':''}>ต้องซื้อ (หมด/ควรเติม)</option>
            <option ${filterStatus==='OK'?'selected':''}>OK</option>
          </select>
        </div>
        <div class="field"><label>ค้นหาชื่อน้ำยา</label>
          <input id="inpFilterSearch" value="${filterSearch}" oninput="filterSearch=this.value;updateStockTableOnly()" placeholder="พิมพ์ชื่อน้ำยา...">
        </div>
        <button class="btn" onclick="window.print()">🖨️ พิมพ์รายงานคงคลัง (พ.ศ. / A4)</button>
        ${canStaffEdit ? `<button class="btn btn-green" onclick="createPRFromTable()">ส่งใบขอซื้อ (PR) ให้หัวหน้า</button>` : ''}
        ${canHeadEdit ? `<button class="btn btn-amber" onclick="headDirectApproveFromTable()">หัวหน้าอนุมัติ & ออก PO จากตารางนี้เลย</button>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="center">
        <h2 style="margin:0;font-size:20px;color:#0f172a">กลุ่มงานเทคนิคการแพทย์ โรงพยาบาลโนนสะอาด</h2>
        <div style="font-size:15px;color:#334155;margin-top:2px">รายงานสรุปยอดคงคลังวัสดุวิทยาศาสตร์ทางการแพทย์ และแผนเสนอจัดซื้อ</div>
      </div>
      <div class="report-meta" id="stockReportMeta"></div>
      <div class="kpi-grid" id="stockKpiGrid" style="margin-top:12px"></div>
      <table>
        <thead>
          <tr>
            <th style="width:42px">ลำดับ</th>
            <th>ชื่อน้ำยา / วัสดุ</th>
            <th style="width:58px">คงเหลือ</th>
            <th style="width:44px">Min</th>
            <th style="width:44px">MAX</th>
            <th style="width:105px">สถานะ</th>
            <th style="width:96px">จำนวนเสนอซื้อ<br><small style="font-weight:400">(ผู้รับผิดชอบคลัง)</small></th>
            <th style="width:96px">อนุมัติจำนวนซื้อ<br><small style="font-weight:400">(สำหรับหัวหน้า)</small></th>
          </tr>
        </thead>
        <tbody id="stockTableBody"></tbody>
      </table>
      ${signatureBoxesHtml(STAFF_FIXED_NAME, getOfficialPosition(STAFF_FIXED_NAME), toThaiShort(todayIso()), HEAD_FIXED_NAME, getOfficialPosition(HEAD_FIXED_NAME))}
    </div>`;
  updateStockTableOnly();
}

function updateStockTableOnly() {
  const filtered = STATE.items.filter(it => {
    if (!it.group || !it.group.trim() || !it.name || !it.name.trim() || it.name.trim() === '-') return false;
    const st = getItemStatus(it);
    if (filterGroup !== 'ทั้งหมด' && it.group !== filterGroup) return false;
    if (filterStatus === 'ต้องซื้อ (หมด/ควรเติม)' && st !== 'หมด' && st !== 'ควรเติมทันที') return false;
    if (filterStatus === 'OK' && st !== 'OK') return false;
    if (filterSearch && !it.name.toLowerCase().includes(filterSearch.toLowerCase())) return false;
    return true;
  });

  const needCount = filtered.filter(i => ['หมด','ควรเติมทันที'].includes(getItemStatus(i))).length;
  const okCount = filtered.filter(i => getItemStatus(i) === 'OK').length;

  const metaEl = document.getElementById('stockReportMeta');
  if (metaEl) metaEl.innerHTML = `<span><b>เงื่อนไขรายงาน:</b> กลุ่มงาน: ${filterGroup} | สถานะ: ${filterStatus}</span><span><b>พิมพ์เมื่อ:</b> ${toThaiLongTime()}</span>`;

  const kpiEl = document.getElementById('stockKpiGrid');
  if (kpiEl) kpiEl.innerHTML = `
    <div class="kpi-box" style="background:#f8fafc;border-color:#cbd5e1"><small>รายการที่แสดงทั้งหมด</small><div class="num" style="color:#0f172a">${filtered.length}</div></div>
    <div class="kpi-box" style="background:#fef2f2;border-color:#fca5a5"><small>ต้องดำเนินการสั่งซื้อเพิ่ม</small><div class="num" style="color:#dc2626">${needCount}</div></div>
    <div class="kpi-box" style="background:#f0fdf4;border-color:#86efac"><small>สถานะปกติ (OK)</small><div class="num" style="color:#16a34a">${okCount}</div></div>`;

  let grouped = {};
  filtered.forEach(i => { (grouped[i.group] = grouped[i.group] || []).push(i); });

  const canHeadEdit = isHeadOrAdmin();
  const canStaffEdit = isStaffOrAdmin();
  const pendingMap = {};
  const pendingPrIds = [...new Set(STATE.prs.filter(p => p.status === 'รออนุมัติ').map(p => p.prId))];
  const latestPendingId = pendingPrIds.length ? pendingPrIds[pendingPrIds.length - 1] : null;
  if (latestPendingId) {
    STATE.prs.filter(p => p.prId === latestPendingId && p.status === 'รออนุมัติ').forEach(p => { pendingMap[p.itemId] = p.reqQty; });
  }

  let unifiedRowsHtml = '';
  Object.keys(grouped).forEach(g => {
    const allHiddenPrint = grouped[g].every(it => isHiddenOnPrintBloodItem(it.name));
    unifiedRowsHtml += `<tr class="dept-row ${allHiddenPrint ? 'no-print' : ''}"><td colspan="8">กลุ่มงาน: ${g} (${grouped[g].length} รายการ)</td></tr>`;
    unifiedRowsHtml += grouped[g].map((it, idx) => {
      const onOrder = getOnOrderQty(it.itemId);
      const st = getItemStatus(it);
      const stIcon = st === 'OK' ? '✔ ' : (st === 'หมด' ? '⛔ ' : '⚠ ');
      const badgeCls = st === 'OK' ? 'b-ok' : (st === 'หมด' ? 'b-red' : (st === 'รอของจาก PO' ? 'b-blue' : 'b-warn'));
      const hidePrintCls = isHiddenOnPrintBloodItem(it.name) ? 'no-print' : '';
      const propQty = pendingMap[it.itemId] || '';
      const staffCell = canStaffEdit
        ? `<input type="number" class="pr-qty dashed-qty" data-id="${it.itemId}" value="" min="0" placeholder=".........">`
        : `<span class="dashed-box" style="color:#334155;font-weight:700">${propQty || '.........'}</span>`;
      const appCell = canHeadEdit
        ? `<input type="number" class="head-app-qty dashed-qty" data-id="${it.itemId}" value="${propQty}" min="0" placeholder=".........">`
        : `<span class="dashed-box">.........</span>`;
      return `<tr class="${hidePrintCls}">
        <td class="center">${idx + 1}</td>
        <td>${it.name}</td>
        <td class="center"><b>${it.stock}</b></td>
        <td class="center">${it.min}</td>
        <td class="center">${it.max}</td>
        <td class="center"><span class="badge ${badgeCls}">${stIcon}${st}</span>${onOrder > 0 ? `<br><small style="color:#0369a1">(ค้างรับ ${onOrder})</small>` : ''}</td>
        <td class="center">${staffCell}</td>
        <td class="center">${appCell}</td>
      </tr>`;
    }).join('');
  });

  const tbodyEl = document.getElementById('stockTableBody');
  if (tbodyEl) tbodyEl.innerHTML = unifiedRowsHtml || '<tr><td colspan="8" class="center">ไม่พบรายการตามเงื่อนไขที่เลือก</td></tr>';
}

function createPRFromTable() {
  if (!isStaffOrAdmin()) return alert('🔒 เฉพาะผู้รับผิดชอบคลัง หรือ Admin เท่านั้นที่ส่งใบขอซื้อ (PR) ได้');
  const chosen = [];
  document.querySelectorAll('.pr-qty').forEach(inp => {
    const q = Number(inp.value);
    if (q > 0) chosen.push({ itemId: inp.dataset.id, qty: q });
  });
  if (!chosen.length) return alert('กรุณากรอกจำนวนเสนอซื้ออย่างน้อย 1 รายการครับ');
  if (!confirm(`ยืนยันการส่งใบขอซื้อ (PR) จำนวน ${chosen.length} รายการ ให้หัวหน้าพิจารณาใช่หรือไม่?\n(กด "ยกเลิก" หากกดผิด)`)) return;

  const prNum = new Set(STATE.prs.map(p => p.prId)).size + 1;
  const prId = 'PR-2570-' + String(prNum).padStart(3, '0');
  const dt = todayIso();

  chosen.forEach(c => {
    const it = STATE.items.find(x => x.itemId === c.itemId);
    STATE.prs.push({
      prId, date: dt, requester: STATE.currentUser.name, itemId: it.itemId, name: it.name, group: it.group,
      vendor: it.vendor, unitPrice: it.unitPrice, reqQty: c.qty, appQty: c.qty, status: 'รออนุมัติ'
    });
  });
  addLog('CREATE_PR', `สร้าง ${prId} (${chosen.length} รายการ)`);
  saveState();
  syncToApi('createPR', { prId, date: dt, requester: STATE.currentUser.name, items: chosen });
  alert(`✅ ส่งใบขอซื้อ ${prId} จำนวน ${chosen.length} รายการ ให้หัวหน้าอนุมัติแล้ว`);
  renderStockTab();
}

function headDirectApproveFromTable() {
  if (!isHeadOrAdmin()) return alert('🔒 เฉพาะหัวหน้า หรือ Admin เท่านั้น');
  const chosen = [];
  document.querySelectorAll('.head-app-qty').forEach(inp => {
    const q = Number(inp.value);
    if (q > 0) chosen.push({ itemId: inp.dataset.id, qty: q });
  });
  if (!chosen.length) return alert('กรุณากรอกตัวเลขในช่อง "อนุมัติจำนวนซื้อ" อย่างน้อย 1 รายการครับ');
  if (!confirm(`ยืนยันการอนุมัติและออกใบสั่งซื้อ (PO) จำนวน ${chosen.length} รายการ (กำหนดส่ง 14 วันทำการ) ใช่หรือไม่?\n(กด "ยกเลิก" หากกดผิด)`)) return;

  const prNum = new Set(STATE.prs.map(p => p.prId)).size + 1;
  const prId = 'PR-2570-' + String(prNum).padStart(3, '0');
  const dt = todayIso();
  const due = addWorkingDaysIso(dt, 14);

  const byVendor = {};
  const qtyMap = {};
  chosen.forEach(c => {
    const it = STATE.items.find(x => x.itemId === c.itemId);
    qtyMap[it.itemId] = c.qty;
    const prLine = {
      prId, date: dt, requester: STATE.currentUser.name, itemId: it.itemId, name: it.name, group: it.group,
      vendor: it.vendor, unitPrice: it.unitPrice, reqQty: c.qty, appQty: c.qty, status: 'อนุมัติ'
    };
    STATE.prs.push(prLine);
    (byVendor[it.vendor] = byVendor[it.vendor] || []).push(prLine);
  });

  const createdPOs = [], poMap = {}, poRecords = [];
  Object.keys(byVendor).forEach(v => {
    const poNum = new Set(STATE.pos.map(p => p.poId)).size + 1;
    const poId = 'PO-2570-' + String(poNum).padStart(3, '0');
    createdPOs.push(poId);
    const vObj = STATE.vendors.find(x => x.name === v) || {};
    byVendor[v].forEach(l => {
      poMap[l.itemId] = poId;
      const rec = {
        poId, prId, orderDate: dt, dueDate: due, vendor: v, vendorId: vObj.vendorId || 'V-001',
        itemId: l.itemId, name: l.name, group: l.group, requester: STATE.currentUser.name,
        ordered: l.appQty, received: 0, unitPrice: l.unitPrice, status: 'รอรับของ'
      };
      STATE.pos.push(rec);
      poRecords.push(rec);
    });
  });

  const actorFull = `${STATE.currentUser.name} (${STATE.currentUser.position || ''})`;
  addLog('HEAD_DIRECT_PO', `หัวหน้าเสนอและอนุมัติ ${prId} -> ออกเลข ${createdPOs.join(', ')} (${chosen.length} รายการ)`);
  saveState();
  syncToApi('createPR', { prId, date: dt, requester: STATE.currentUser.name, items: chosen });
  syncToApi('approvePR', { prId, approver: actorFull, qtyMap, poMap, createdPOs: poRecords });
  alert(`✅ อนุมัติจากตารางคงคลังเรียบร้อย ออก ${prId} และใบสั่งซื้อ: ${createdPOs.join(', ')}`);
  renderStockTab();
}

// ============================================================================
// TAB 2: HEAD APPROVE PR (with คงเหลือ / Min / MAX) & CLEAN PO TABLE (Image 1)
// ============================================================================
let poFilterPr = 'ทั้งหมด';
let poFilterMonth = 'ทั้งหมด';

function renderApproveTab() {
  const canApprove = isHeadOrAdmin();
  const pendingIds = [...new Set(STATE.prs.filter(p => p.status === 'รออนุมัติ').map(p => p.prId))];
  const allPrIds = [...new Set(STATE.prs.map(p => p.prId))];
  let lockNotice = !canApprove ? `<div class="lock-banner">🔒 หน้าส่วนการอนุมัติถูกล็อกสิทธิ์: เฉพาะ <b>หัวหน้าห้องปฏิบัติการ</b> หรือ <b>Admin</b> เท่านั้นที่มีสิทธิ์แก้ไขจำนวนและกดอนุมัติ (ผู้รับผิดชอบดูและพิมพ์ใบสั่งซื้อด้านล่างได้)</div>` : '';

  let pendingHtml = pendingIds.length ? pendingIds.map(prId => {
    const lines = STATE.prs.filter(p => p.prId === prId && p.status === 'รออนุมัติ');
    const propMap = {};
    lines.forEach(l => { propMap[l.itemId] = l; });

    // Unified full-inventory table matching Tab 1 so Head sees ALL 201 items & stock
    let grpMap = {};
    STATE.items.forEach(it => { (grpMap[it.group] = grpMap[it.group] || []).push(it); });
    let fullRows = '';
    Object.keys(grpMap).forEach(g => {
      fullRows += `<tr class="dept-row"><td colspan="9">กลุ่มงาน: ${g} (${grpMap[g].length} รายการ)</td></tr>`;
      fullRows += grpMap[g].map((it, idx) => {
        const l = propMap[it.itemId];
        const onOrder = getOnOrderQty(it.itemId);
        const st = getItemStatus(it);
        const badgeCls = st === 'OK' ? 'b-ok' : (st === 'หมด' ? 'b-red' : (st === 'รอของจาก PO' ? 'b-blue' : 'b-warn'));
        const reqDisp = l ? `<b style="color:#0369a1">${l.reqQty}</b>` : '<span style="color:#94a3b8">.........</span>';
        const initApp = l ? l.reqQty : '';
        return `<tr ${l ? 'style="background:#f0fdfa"' : ''}>
          <td class="center">${idx + 1}</td>
          <td><b>${it.name}</b><br><small style="color:#64748b">${it.vendor}</small></td>
          <td class="center"><b>${it.stock}</b></td>
          <td class="center">${onOrder}</td>
          <td class="center">${it.min}</td>
          <td class="center">${it.max}</td>
          <td class="center"><span class="badge ${badgeCls}">${st}</span></td>
          <td class="center">${reqDisp}</td>
          <td class="center"><input type="number" class="app-qty-${prId} dashed-qty" data-item="${it.itemId}" value="${initApp}" min="0" placeholder="........." ${canApprove ? '' : 'disabled'}></td>
        </tr>`;
      }).join('');
    });

    return `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:8px;margin-bottom:8px">
        <div><b>${prId}</b> | วันที่ขอ: ${toThaiShort(lines[0].date)} | ผู้ขอ: ${lines[0].requester} (เสนอมา ${lines.length} รายการ)</div>
        <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
          <div class="field" style="min-width:140px"><label>กำหนดส่งมอบ (14 วันทำการ)</label>
            <input id="due_${prId}" type="date" value="${addWorkingDaysIso(todayIso(), 14)}" ${canApprove ? '' : 'disabled'}>
          </div>
          <button class="btn btn-outline" onclick="printSinglePR('${prId}')">🖨️ พิมพ์ใบ PR รอบนี้</button>
          ${canApprove ? `<button class="btn btn-green" onclick="approvePR('${prId}')">อนุมัติ & แยก PO ตามบริษัท</button>
          <button class="btn btn-red" onclick="rejectPR('${prId}')">ไม่อนุมัติ</button>` : `<span class="badge b-red">🔒 ล็อกสำหรับหัวหน้า/Admin</span>`}
        </div>
      </div>
      <div style="max-height:520px;overflow:auto;border:1px solid #cbd5e1;border-radius:10px">
        <table style="margin-top:0">
          <thead><tr><th>ลำดับ</th><th>ชื่อน้ำยา / บริษัท</th><th>คงเหลือ</th><th>ค้างรับ PO</th><th>Min</th><th>MAX</th><th>สถานะ</th><th>จำนวนเสนอซื้อ</th><th>จำนวนอนุมัติซื้อ<br><small style="font-weight:400">(หัวหน้าอนุมัติ)</small></th></tr></thead>
          <tbody>${fullRows}</tbody>
        </table>
      </div>
    </div>`;
  }).join('') : '<div class="card">ไม่มีใบขอซื้อ (PR) รออนุมัติในขณะนี้</div>';

  // PR Round Selector for printing specific PR report (with เสนอซื้อ / อนุมัติซื้อ + Signature boxes)
  const prHistoryRows = allPrIds.map(prId => {
    const lines = STATE.prs.filter(p => p.prId === prId);
    const st = lines[0].status;
    const badgeCls = st === 'อนุมัติ' ? 'b-ok' : (st === 'ไม่อนุมัติ' ? 'b-red' : 'b-warn');
    return `<tr>
      <td><b>${prId}</b></td>
      <td class="center">${toThaiShort(lines[0].date)}</td>
      <td>${lines[0].requester}</td>
      <td class="center">${lines.length} รายการ</td>
      <td class="center"><span class="badge ${badgeCls}">${st}</span></td>
      <td class="center"><button class="btn" onclick="printSinglePR('${prId}')">🖨️ พิมพ์รายงาน PR รอบนี้ (A4)</button></td>
    </tr>`;
  }).join('');

  // Filter POs by PR round or Month
  const months = ['ทั้งหมด', ...new Set(STATE.pos.map(p => (p.orderDate || '').slice(0, 7)).filter(Boolean))];
  const filteredPOs = STATE.pos.filter(p => {
    if (poFilterPr !== 'ทั้งหมด' && p.prId !== poFilterPr) return false;
    if (poFilterMonth !== 'ทั้งหมด' && (p.orderDate || '').slice(0, 7) !== poFilterMonth) return false;
    return true;
  });

  let byVendorDate = {};
  filteredPOs.forEach(p => {
    const key = `${toThaiShort(p.orderDate)}__${p.vendor}`;
    (byVendorDate[key] = byVendorDate[key] || { dateBE: toThaiShort(p.orderDate), vendor: p.vendor, items: [] }).items.push(p);
  });

  let poPrintHtml = Object.keys(byVendorDate).length ? Object.values(byVendorDate).map(grp => {
    const rows = grp.items.map((p, idx) => {
      const rem = p.ordered - p.received;
      const stBadge = rem <= 0 ? '<span class="badge b-ok">รับครบ ✔</span>' : (p.received > 0 ? `<span class="badge b-warn">ค้าง ${rem}</span>` : `<span class="badge b-red">รอรับ ${rem}</span>`);
      return `<tr>
        <td class="center">${idx + 1}</td>
        <td>${p.group}</td>
        <td><b>${p.name}</b></td>
        <td class="center">${p.poId}</td>
        <td class="center"><b>${p.ordered}</b></td>
        <td class="center">${p.received}</td>
        <td class="center"><b>${rem}</b></td>
        <td class="center">${stBadge}</td>
      </tr>`;
    }).join('');
    return `<div style="margin-top:14px">
      <div style="background:#eef2ff;color:#3730a3;padding:8px 14px;border:1px solid #c7d2fe;border-radius:10px 10px 0 0;display:flex;justify-content:space-between;font-weight:700">
        <span>บริษัท: ${grp.vendor}</span>
        <span>วันที่สั่ง: ${grp.dateBE} (${grp.items.length} รายการ)</span>
      </div>
      <table style="margin-top:0">
        <tr><th style="width:45px">ลำดับ</th><th>กลุ่มงาน</th><th>รายการน้ำยา / วัสดุ</th><th>เลข PO</th><th>สั่งซื้อ</th><th>รับแล้ว</th><th>ค้างรับ</th><th>สถานะ</th></tr>
        ${rows}
      </table>
    </div>`;
  }).join('') : '<p style="color:#64748b">ยังไม่มีรายการสั่งซื้อ (PO) ตามเงื่อนไขที่เลือก</p>';

  document.getElementById('mainContent').innerHTML = `
    <div class="no-print"><h3 style="margin-top:0">รายการรออนุมัติ (เฉพาะหัวหน้า / Admin)</h3>${lockNotice}${pendingHtml}</div>
    <div class="card no-print">
      <h3 style="margin-top:0">พิมพ์รายงานใบขอซื้อ (PR) แยกตามรอบ</h3>
      <table><tr><th>เลข PR</th><th>วันที่ขอ</th><th>ผู้ขอซื้อ</th><th>จำนวนรายการ</th><th>สถานะ</th><th>พิมพ์เอกสาร</th></tr>
        ${prHistoryRows || '<tr><td colspan="6" class="center">ยังไม่มีใบขอซื้อ (PR)</td></tr>'}
      </table>
    </div>
    <div id="prPrintArea" class="card" style="display:none"></div>
    <div id="poPrintCard" class="card">
      <div class="toolbar no-print" style="justify-content:space-between">
        <h3 style="margin:0">ใบสั่งน้ำยาแยกตามบริษัทผู้ขาย (สำหรับติดตามการรับเข้า)</h3>
        <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
          <div class="field" style="min-width:130px"><label>กรองตามรอบ PR</label>
            <select onchange="poFilterPr=this.value;renderApproveTab()">
              <option value="ทั้งหมด" ${poFilterPr==='ทั้งหมด'?'selected':''}>ทุกรอบ PR</option>
              ${allPrIds.map(id=>`<option value="${id}" ${poFilterPr===id?'selected':''}>${id}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="min-width:130px"><label>กรองตามเดือน (ค.ศ.)</label>
            <select onchange="poFilterMonth=this.value;renderApproveTab()">
              ${months.map(m=>`<option value="${m}" ${poFilterMonth===m?'selected':''}>${m}</option>`).join('')}
            </select>
          </div>
          <button class="btn" onclick="printPoSection()">🖨️ พิมพ์ใบสั่งน้ำยา (พ.ศ. / A4)</button>
        </div>
      </div>
      <div class="center">
        <h3 style="margin:0">กลุ่มงานเทคนิคการแพทย์ โรงพยาบาลโนนสะอาด</h3>
        <div>ทะเบียนสั่งซื้อน้ำยาและติดตามการรับเข้า (รอบ: ${poFilterPr} | เดือน: ${poFilterMonth}) • พิมพ์วันที่ ${toThaiLong()}</div>
      </div>
      ${poPrintHtml}
    </div>`;
}

function printSinglePR(prId) {
  const lines = STATE.prs.filter(p => p.prId === prId);
  if (!lines.length) return;
  const rows = lines.map((l, idx) => {
    const it = STATE.items.find(x => x.itemId === l.itemId) || { stock: 0, min: 0, max: 0 };
    const appQtyDisp = l.status === 'รออนุมัติ' ? '...........' : l.appQty;
    const total = (l.status === 'รออนุมัติ' ? l.reqQty : l.appQty) * l.unitPrice;
    return `<tr>
      <td class="center">${idx + 1}</td>
      <td><b>${l.name}</b><br><small>${l.vendor}</small></td>
      <td class="center">${it.stock}</td>
      <td class="center">${it.min}</td>
      <td class="center">${it.max}</td>
      <td class="center"><b>${l.reqQty}</b></td>
      <td class="center"><b>${appQtyDisp}</b></td>
      <td class="center">${total.toLocaleString()}</td>
    </tr>`;
  }).join('');

  const headUser = STATE.users.find(u => u.role === 'head');
  const isApp = lines[0].status === 'อนุมัติ';
  const area = document.getElementById('prPrintArea');
  const poCard = document.getElementById('poPrintCard');
  if (poCard) poCard.classList.add('no-print');
  area.style.display = 'block';
  area.classList.remove('no-print');
  area.innerHTML = `
    <div class="center">
      <h2 style="margin:0">กลุ่มงานเทคนิคการแพทย์ โรงพยาบาลโนนสะอาด</h2>
      <div>ใบขออนุมัติจัดซื้อวัสดุวิทยาศาสตร์ทางการแพทย์ (เลขที่ <b>${prId}</b>)</div>
      <small>วันที่ขอซื้อ: ${toThaiLong(lines[0].date)} | สถานะ: ${lines[0].status} | พิมพ์เมื่อ: ${toThaiLong()}</small>
    </div>
    <table style="margin-top:12px">
      <tr><th>ลำดับ</th><th>รายการน้ำยา / วัสดุ</th><th>คงเหลือ</th><th>Min</th><th>MAX</th><th>จำนวนเสนอซื้อ</th><th>จำนวนอนุมัติซื้อ</th><th>มูลค่าประมาณ (บ.)</th></tr>
      ${rows}
    </table>
    ${signatureBoxesHtml(lines[0].requester, getOfficialPosition(lines[0].requester), toThaiShort(lines[0].date), isApp ? HEAD_FIXED_NAME : '', getOfficialPosition(HEAD_FIXED_NAME), isApp ? toThaiShort(todayIso()) : '')}
    <div class="no-print" style="margin-top:14px;display:flex;gap:8px;justify-content:flex-end">
      <button class="btn btn-outline" onclick="document.getElementById('prPrintArea').style.display='none';document.getElementById('poPrintCard').classList.remove('no-print')">ปิดตัวอย่าง</button>
      <button class="btn" onclick="window.print()">🖨️ สั่งพิมพ์ใบ PR นี้ (A4)</button>
    </div>`;
  area.scrollIntoView({ behavior: 'smooth' });
}

function printPoSection() {
  const prArea = document.getElementById('prPrintArea');
  const poCard = document.getElementById('poPrintCard');
  if (prArea) prArea.classList.add('no-print');
  if (poCard) poCard.classList.remove('no-print');
  window.print();
}

function openAddItemToPrModal(prId) {
  const existingIds = new Set(STATE.prs.filter(p => p.prId === prId).map(p => p.itemId));
  const avail = STATE.items.filter(it => !existingIds.has(it.itemId));
  const opts = avail.map(it => `<option value="${it.itemId}">${it.name} (คงเหลือ ${it.stock})</option>`).join('');
  document.getElementById('modalBody').innerHTML = `
    <h3 style="margin-top:0">+ เพิ่มรายการอื่นเข้าใบขอซื้อ ${prId}</h3>
    <div class="toolbar">
      <div class="field" style="flex:2"><label>เลือกน้ำยา / วัสดุ</label><select id="addPrItem">${opts}</select></div>
      <div class="field"><label>จำนวนที่ต้องการสั่ง</label><input id="addPrQty" type="number" value="1" min="1"></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end">
      <button class="btn btn-outline" onclick="closeModal()">ยกเลิก</button>
      <button class="btn btn-green" onclick="addItemToPR('${prId}')">เพิ่มเข้า ${prId}</button>
    </div>`;
  document.getElementById('modalBackdrop').style.display = 'flex';
}

function addItemToPR(prId) {
  const itemId = document.getElementById('addPrItem').value;
  const qty = Number(document.getElementById('addPrQty').value);
  if (qty <= 0) return alert('จำนวนต้องมากกว่า 0');
  const it = STATE.items.find(x => x.itemId === itemId);
  const firstLine = STATE.prs.find(p => p.prId === prId);
  STATE.prs.push({
    prId, date: firstLine ? firstLine.date : todayIso(), requester: STATE.currentUser.name,
    itemId: it.itemId, name: it.name, group: it.group, vendor: it.vendor, unitPrice: it.unitPrice,
    reqQty: qty, appQty: qty, status: 'รออนุมัติ'
  });
  addLog('ADD_PR_ITEM', `เพิ่ม ${it.name} (x${qty}) เข้า ${prId}`);
  saveState();
  closeModal();
  renderApproveTab();
}

function approvePR(prId) {
  if (!isHeadOrAdmin()) {
    alert('🔒 เฉพาะหัวหน้าห้องปฏิบัติการ หรือ Admin เท่านั้นที่มีสิทธิ์อนุมัติ');
    return;
  }
  if (!confirm(`ยืนยันการอนุมัติใบขอซื้อ ${prId} และออกเลข PO แยกตามบริษัทใช่หรือไม่?\n(กด "ยกเลิก" หากกดผิด)`)) return;
  const due = document.getElementById('due_' + prId).value;
  const qtyMap = {};
  document.querySelectorAll('.app-qty-' + prId).forEach(i => { qtyMap[i.dataset.item] = Number(i.value); });

  const lines = STATE.prs.filter(p => p.prId === prId && p.status === 'รออนุมัติ');
  const firstLine = lines[0] || {};
  // Also include any extra items Head typed directly in the full table!
  Object.keys(qtyMap).forEach(itemId => {
    const q = qtyMap[itemId];
    if (q > 0 && !lines.some(l => l.itemId === itemId)) {
      const it = STATE.items.find(x => x.itemId === itemId);
      if (it) {
        const extraLine = {
          prId, date: firstLine.date || todayIso(), requester: firstLine.requester || STAFF_FIXED_NAME,
          itemId: it.itemId, name: it.name, group: it.group, vendor: it.vendor, unitPrice: it.unitPrice,
          reqQty: 0, appQty: q, status: 'อนุมัติ'
        };
        STATE.prs.push(extraLine);
        lines.push(extraLine);
      }
    }
  });

  const byVendor = {};
  lines.forEach(l => {
    const q = qtyMap[l.itemId] !== undefined ? qtyMap[l.itemId] : l.reqQty;
    l.appQty = q;
    l.status = q > 0 ? 'อนุมัติ' : 'ไม่อนุมัติ';
    if (q > 0) (byVendor[l.vendor] = byVendor[l.vendor] || []).push(l);
  });

  const dt = todayIso();
  const createdPOs = [];
  const poMap = {};
  const poRecords = [];
  Object.keys(byVendor).forEach(v => {
    const poNum = new Set(STATE.pos.map(p => p.poId)).size + 1;
    const poId = 'PO-2570-' + String(poNum).padStart(3, '0');
    createdPOs.push(poId);
    const vObj = STATE.vendors.find(x => x.name === v) || {};
    byVendor[v].forEach(l => {
      poMap[l.itemId] = poId;
      const rec = {
        poId, prId, orderDate: dt, dueDate: due, vendor: v, vendorId: vObj.vendorId || 'V-001',
        itemId: l.itemId, name: l.name, group: l.group, requester: l.requester,
        ordered: l.appQty, received: 0, unitPrice: l.unitPrice, status: 'รอรับของ'
      };
      STATE.pos.push(rec);
      poRecords.push(rec);
    });
  });

  const approverFull = `${STATE.currentUser.name} (${STATE.currentUser.position || 'หัวหน้าห้องปฏิบัติการ'})`;
  addLog('APPROVE_PR', `อนุมัติ ${prId} -> ออกเลข ${createdPOs.join(', ')}`);
  saveState();
  syncToApi('approvePR', { prId, approver: approverFull, qtyMap, poMap, createdPOs: poRecords });
  alert(`อนุมัติ ${prId} เรียบร้อย ออกใบสั่งซื้อ: ${createdPOs.join(', ')}`);
  renderApproveTab();
}

function rejectPR(prId) {
  if (!isHeadOrAdmin()) { alert('🔒 เฉพาะหัวหน้าห้องปฏิบัติการ หรือ Admin เท่านั้นที่ไม่อนุมัติได้'); return; }
  if (!confirm(`ยืนยันการ "ไม่อนุมัติ" ใบขอซื้อ ${prId} ใช่หรือไม่?`)) return;
  STATE.prs.filter(p => p.prId === prId && p.status === 'รออนุมัติ').forEach(p => { p.status = 'ไม่อนุมัติ'; });
  const approverFull = `${STATE.currentUser.name} (${STATE.currentUser.position || 'หัวหน้าห้องปฏิบัติการ'})`;
  addLog('REJECT_PR', `ไม่อนุมัติ ${prId}`);
  saveState();
  syncToApi('rejectPR', { prId, approver: approverFull });
  renderApproveTab();
}

// ============================================================================
// TAB 3: PO TRACKING, PARTIAL RECEIVING & QC QUARANTINE
// ============================================================================
function renderReceiveTab() {
  const canClose = isHeadOrAdmin();
  const canReceive = isStaffOrAdmin();
  const q = (window._rcvSearch || '').trim().toLowerCase();
  const filteredPos = STATE.pos.map((p, idx) => ({ p, idx })).filter(({ p }) => {
    if (!q) return true;
    return [p.poId, p.vendor, p.name, p.itemId].some(v => String(v || '').toLowerCase().includes(q));
  });
  const poRows = filteredPos.map(({ p, idx }) => {
    const rem = p.ordered - p.received;
    const isClosed = p.status === 'ปิดยอดแล้ว' || rem <= 0;
    const isOverdue = !isClosed && p.dueDate && todayIso() > p.dueDate;
    const st = p.status === 'ปิดยอดแล้ว' ? 'ปิดยอดแล้ว' : (rem <= 0 ? 'รับครบแล้ว ✔' : (p.received > 0 ? 'รับบางส่วน (Partial)' : (isOverdue ? 'เลยกำหนดส่ง' : 'รอรับของ')));
    const cls = isClosed ? 'b-ok' : (isOverdue ? 'b-red' : 'b-warn');
    return `<tr>
      <td><b>${p.poId}</b><br><small>สั่ง ${toThaiShort(p.orderDate)}</small></td>
      <td>${p.vendor}</td>
      <td>${p.name}</td>
      <td class="center">${p.ordered}</td>
      <td class="center">${p.received}</td>
      <td class="center"><b>${isClosed ? 0 : rem}</b></td>
      <td class="center">${toThaiShort(p.dueDate)}</td>
      <td class="center"><span class="badge ${cls}">${st}</span></td>
      <td class="center">
        ${!isClosed && canReceive ? `<button class="btn btn-green" onclick="openReceiveModal(${idx})">ตรวจรับ</button>` : (!isClosed ? '<span class="badge b-blue">🔒 เฉพาะผู้รับผิดชอบ</span>' : '-')}
        ${!isClosed && canClose ? `<button class="btn btn-outline" style="margin-top:4px;font-size:12px;padding:4px 8px" onclick="forceClosePO(${idx})">ปิดยอด</button>` : ''}
      </td>
    </tr>`;
  }).join('');

  const qList = STATE.receives.map((r, i) => ({ ...r, idx: i })).filter(r => r.releaseStatus === 'Quarantine (รอผล QC)');
  const qRows = qList.map(r => `<tr>
    <td>${r.rcvId} (${r.poId})</td><td>${toThaiShort(r.recDate)}</td><td>${r.name}</td><td>${r.lot}</td>
    <td class="center">${toThaiShort(r.expDate)}</td><td class="center">${r.qty}</td>
    <td class="center">
      ${canReceive ? `<button class="btn btn-green" onclick="releaseQC(${r.idx}, true)">✅ ผ่าน QC -> ขึ้นคลัง</button>
      <button class="btn btn-red" onclick="releaseQC(${r.idx}, false)">❌ ไม่ผ่าน</button>` : '<span class="badge b-blue">🔒 เฉพาะผู้รับผิดชอบ</span>'}
    </td>
  </tr>`).join('');

  const mobileCards = filteredPos.map(({ p, idx }) => {
    const rem = p.ordered - p.received;
    const isClosed = p.status === 'ปิดยอดแล้ว' || rem <= 0;
    const isOverdue = !isClosed && p.dueDate && todayIso() > p.dueDate;
    const st = p.status === 'ปิดยอดแล้ว' ? 'ปิดยอดแล้ว' : (rem <= 0 ? 'รับครบแล้ว ✔' : (p.received > 0 ? 'รับบางส่วน' : (isOverdue ? 'เลยกำหนดส่ง' : 'รอรับของ')));
    const cls = isClosed ? 'b-ok' : (isOverdue ? 'b-red' : 'b-warn');
    return `<div class="po-mobile-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <b>${p.poId}</b>
        <span class="badge ${cls}">${st}</span>
      </div>
      <div style="font-size:16px;font-weight:700;color:#0f172a;margin-bottom:4px">${p.name}</div>
      <div style="font-size:13px;color:#475569;margin-bottom:8px">${p.vendor} | สั่ง ${toThaiShort(p.orderDate)}</div>
      <div style="display:flex;justify-content:space-between;background:#f8fafc;padding:8px 10px;border-radius:8px;margin-bottom:10px;font-size:14px">
        <span>สั่ง: <b>${p.ordered}</b></span>
        <span>รับแล้ว: <b>${p.received}</b></span>
        <span style="color:#be123c">ค้างรับ: <b>${isClosed ? 0 : rem}</b></span>
      </div>
      ${!isClosed && canReceive ? `<button class="btn btn-green" style="width:100%;padding:11px;font-size:15px" onclick="openReceiveModal(${idx})">📷 ตรวจรับ / ถ่ายรูปใบส่งของ</button>` : ''}
      ${!isClosed && canClose ? `<button class="btn btn-outline" style="width:100%;margin-top:6px" onclick="forceClosePO(${idx})">ปิดยอด PO</button>` : ''}
    </div>`;
  }).join('');

  const rcvHistRows = STATE.receives.slice().reverse().slice(0, 30).map((r) => {
    const rIdx = STATE.receives.indexOf(r);
    return `<tr>
      <td><b>${r.rcvId}</b><br><small>${r.poId}</small></td>
      <td class="center">${toThaiShort(r.recDate)}</td>
      <td>${r.invoiceNo}</td>
      <td>${r.name}</td>
      <td>${r.lot}</td>
      <td class="center">${toThaiShort(r.expDate)}</td>
      <td class="center"><b>${r.qty}</b></td>
      <td class="center"><span class="badge b-ok">${r.releaseStatus}</span></td>
      <td class="center">${canReceive ? `<button class="btn btn-outline" style="padding:4px 10px" onclick="openEditReceiveModal(${rIdx})">แก้ไข</button>` : '-'}</td>
    </tr>`;
  }).join('');

  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">
        <h3 style="margin:0">ติดตามใบสั่งซื้อ (PO) & บันทึกตรวจรับ (รองรับมือถือ)</h3>
        <input id="rcvSearchInput" value="${escHtml(window._rcvSearch || '')}" placeholder="🔍 ค้นหาเลข PO, ชื่อน้ำยา, บริษัทผู้ขาย..." style="max-width:320px;width:100%" oninput="onReceiveSearch(this.value)">
      </div>
      <div class="desktop-only-table">
        <table>
          <tr><th>เลข PO</th><th>บริษัท</th><th>รายการ</th><th>สั่งซื้อ</th><th>รับแล้ว</th><th>ค้างรับ</th><th>กำหนดส่ง</th><th>สถานะ</th><th>ดำเนินการ</th></tr>
          ${poRows || '<tr><td colspan="9" class="center">ยังไม่มีรายการ PO</td></tr>'}
        </table>
      </div>
      <div class="mobile-cards">
        ${mobileCards || '<p class="center" style="color:#64748b">ยังไม่มีรายการ PO</p>'}
      </div>
    </div>
    <div class="card">
      <h3 style="margin-top:0">สินค้ากักกันรอทวนสอบ Lot ใหม่ (Quarantine / QC Verification)</h3>
      <table>
        <tr><th>เลขรับเข้า</th><th>วันที่รับ</th><th>รายการ</th><th>Lot No.</th><th>วันหมดอายุ</th><th>จำนวน</th><th>ผลทวนสอบ QC</th></tr>
        ${qRows || '<tr><td colspan="7" class="center">ไม่มีสินค้าค้างรอผล QC</td></tr>'}
      </table>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">
        <h3 style="margin:0">ประวัติการตรวจรับล่าสุด (กด "แก้ไข" เพื่อปรับข้อมูลได้ทันที)</h3>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <input id="rcvMonthPick" type="month" value="${todayIso().slice(0, 7)}" style="width:auto">
          <button type="button" class="btn btn-outline" onclick="printMonthlyReceives()">🖨️ พิมพ์รายงานตรวจรับประจำเดือน (A4)</button>
        </div>
      </div>
      <table>
        <tr><th>เลขรับเข้า</th><th>วันที่รับ</th><th>เลขที่บิล</th><th>รายการ</th><th>Lot No.</th><th>วันหมดอายุ</th><th>จำนวน</th><th>สถานะ</th><th>แก้ไข</th></tr>
        ${rcvHistRows || '<tr><td colspan="9" class="center">ยังไม่มีประวัติการตรวจรับ</td></tr>'}
      </table>
    </div>`;
}

function printMonthlyReceives() {
  const ymEl = document.getElementById('rcvMonthPick');
  const ym = (ymEl && ymEl.value) ? ymEl.value : todayIso().slice(0, 7);
  const [y, m] = ym.split('-');
  const months = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const monthLabel = `${months[Number(m) - 1] || ''} พ.ศ. ${Number(y) + 543}`;
  const list = STATE.receives.filter(r => String(r.recDate || '').startsWith(ym));
  let totalAmt = 0;
  const rowsHtml = list.map((r, i) => {
    const po = STATE.pos.find(p => p.poId === r.poId && p.itemId === r.itemId) || STATE.pos.find(p => p.poId === r.poId) || {};
    const amt = r.isFreebie ? 0 : (Number(r.qty || 0) * Number(po.unitPrice || 0));
    totalAmt += amt;
    return `<tr>
      <td class="center">${i + 1}</td>
      <td class="center">${toThaiShort(r.recDate)}</td>
      <td><b>${escHtml(r.rcvId)}</b><br><small>บิล: ${escHtml(r.invoiceNo || '-')}</small></td>
      <td>${escHtml(r.name)}</td>
      <td class="center"><b>${r.qty}</b></td>
      <td>${escHtml(r.lot || '-')}</td>
      <td class="center">${toThaiShort(r.expDate)}</td>
      <td>${escHtml(po.vendor || '-')}</td>
      <td style="text-align:right">${amt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
      <td class="center">${escHtml(r.releaseStatus || '-')}</td>
    </tr>`;
  }).join('');

  document.getElementById('modalBody').innerHTML = `
    <div class="no-print" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <h3 style="margin:0">รายงานตรวจรับประจำเดือน (${monthLabel})</h3>
      <div style="display:flex;gap:8px">
        <button class="btn" onclick="window.print()">🖨️ สั่งพิมพ์ A4</button>
        <button class="btn btn-outline" onclick="closeModal()">ปิด</button>
      </div>
    </div>
    <div id="monthlyRcvPrintArea">
      <div style="text-align:center;margin-bottom:10px">
        <div style="font-size:17px;font-weight:700">กลุ่มงานเทคนิคการแพทย์ โรงพยาบาลโนนสะอาด</div>
        <div style="font-size:15px;font-weight:600">รายงานสรุปการตรวจรับวัสดุวิทยาศาสตร์การแพทย์ ประจำเดือน ${monthLabel}</div>
      </div>
      <table>
        <tr><th>ลำดับ</th><th>วันที่รับ</th><th>เลขรับ / บิล</th><th>รายการน้ำยา/วัสดุ</th><th>จำนวน</th><th>Lot No.</th><th>หมดอายุ</th><th>บริษัทผู้ขาย</th><th>มูลค่า (บาท)</th><th>สถานะ</th></tr>
        ${rowsHtml || '<tr><td colspan="10" class="center">ไม่พบรายการตรวจรับในเดือนที่เลือก</td></tr>'}
        ${list.length ? `<tr><td colspan="8" style="text-align:right"><b>รวมมูลค่าตรวจรับทั้งสิ้น (${list.length} รายการ)</b></td><td style="text-align:right"><b>${totalAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</b></td><td></td></tr>` : ''}
      </table>
      <div style="display:flex;justify-content:space-between;margin-top:28px;padding:0 24px;font-size:13.5px">
        <div>ลงชื่อ...................................................... ผู้ตรวจรับ/จัดทำรายงาน</div>
        <div>ลงชื่อ...................................................... หัวหน้ากลุ่มงานเทคนิคการแพทย์</div>
      </div>
    </div>`;
  document.body.classList.add('print-modal-only');
  document.getElementById('modalBackdrop').style.display = 'flex';
}

function openReceiveModal(poIdx) {
  if (!isStaffOrAdmin()) return alert('🔒 เฉพาะผู้รับผิดชอบคลัง หรือ Admin เท่านั้นที่ตรวจรับสินค้าได้');
  const p = STATE.pos[poIdx];
  const rem = p.ordered - p.received;
  const vInfo = STATE.vendors.find(x => x.name === p.vendor || x.vendorId === p.vendor) || {};
  document.getElementById('modalBody').innerHTML = `
    <h3 style="margin-top:0">บันทึกตรวจรับสินค้า: ${p.poId}</h3>
    <p style="margin:4px 0 12px 0"><b>${p.name}</b><br><small style="color:#475569">บริษัท: ${p.vendor} | ค้างรับ: <b style="color:#dc2626">${rem}</b></small></p>
    <div style="background:#f0fdfa;border:1.5px dashed #14b8a6;border-radius:12px;padding:12px 14px;margin-bottom:14px">
      <div style="font-weight:700;color:#0f766e;margin-bottom:8px">📷 ถ่ายรูปใบส่งของ / กล่องน้ำยา (อ่านและแยกข้อมูลอัตโนมัติ)</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button type="button" class="btn" onclick="startLiveCamera(${rem})">📷 เปิดกล้องถ่ายรูปสด</button>
        <label class="btn btn-outline" style="cursor:pointer;margin:0">📁 เลือกไฟล์รูป<input type="file" accept="image/*" style="display:none" onchange="scanInvoicePhoto(this, ${rem})"></label>
        <span id="ocrStatus" style="font-size:13px;color:#0f766e"></span>
      </div>
      <div id="liveCamWrap" style="display:none;margin-top:10px;text-align:center">
        <video id="camVideo" autoplay playsinline style="width:100%;max-height:260px;border-radius:10px;background:#000"></video>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:8px">
          <button type="button" class="btn btn-green" onclick="captureLivePhoto(${rem})">📸 กดถ่ายรูป & อ่านข้อมูลอัตโนมัติ</button>
          <button type="button" class="btn btn-red" onclick="stopLiveCamera()">ปิดกล้อง</button>
        </div>
      </div>
      <img id="capturedPreview" style="display:none;margin-top:10px;max-width:100%;max-height:180px;border-radius:10px;border:1px solid #cbd5e1">
      <div id="ocrMismatchWarn" style="display:none;margin-top:10px;background:#fef2f2;border:2px solid #dc2626;border-radius:8px;padding:10px 12px;font-size:13.5px;color:#991b1b;font-weight:600"></div>
      <div id="ocrSummaryBox" style="display:none;margin-top:10px;background:#ecfdf5;border:1px solid #10b981;border-radius:8px;padding:10px;font-size:13px;color:#065f46"></div>
    </div>
    <div class="toolbar">
      <div class="field"><label>จำนวนที่รับ (ค้าง ${rem})</label><input id="mQty" type="number" value="${rem}" max="${rem}" min="1"></div>
      <div class="field"><label>เลขที่บิล / Invoice</label><input id="mInv" placeholder="เช่น IV-69110041"></div>
      <div class="field"><label>Lot No.</label><input id="mLot" placeholder="ระบุ Lot"></div>
      <div class="field"><label>วันหมดอายุ</label><input id="mExp" type="date"></div>
    </div>
    <details open style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin-bottom:14px">
      <summary style="cursor:pointer;font-weight:600;color:#475569">ตัวเลือกเพิ่มเติม (ค่าเริ่มต้น: วันนี้ / สภาพผ่าน / CoA ครบ / พร้อมใช้)</summary>
      <div class="toolbar" style="margin-top:10px">
        <div class="field"><label>วันที่รับจริง</label><input id="mDate" type="date" value="${todayIso()}"></div>
        <div class="field"><label>อุณหภูมิขณะรับ (°C)</label><input id="mTemp" placeholder="เช่น 2-8 °C หรือ RT"></div>
        <div class="field"><label>สภาพบรรจุภัณฑ์</label><select id="mPack"><option>ผ่าน</option><option>ไม่ผ่าน (ชำรุด)</option></select></div>
        <div class="field"><label>เอกสาร CoA</label><select id="mCoa"><option>ครบ</option><option>ไม่ครบ</option><option>ไม่ต้องมี</option></select></div>
        <div class="field"><label>สถานะปล่อยคลัง</label><select id="mRel"><option>พร้อมใช้</option><option>Quarantine (รอผล QC)</option><option>ปฏิเสธรับ</option></select></div>
      </div>
      <div class="toolbar" style="margin-bottom:8px">
        <div class="field"><label>หมายเหตุ / เลข NC</label><input id="mNote" placeholder="ระบุหมายเหตุ (ถ้ามี)"></div>
        <div class="field" style="flex:2"><label>ลิงก์เอกสาร CoA / รูปใบส่งของ (Google Drive)</label><input id="mDoc" placeholder="วางลิงก์ Google Drive (ถ้ามี)"></div>
        <div class="field" style="min-width:130px"><label>ประเภท</label><label style="display:flex;align-items:center;gap:6px;padding-top:6px"><input id="mFree" type="checkbox" style="width:auto"> ของแถม (0 บ.)</label></div>
      </div>
      <div style="border-top:1px dashed #cbd5e1;padding-top:8px;margin-top:4px">
        <div style="font-size:12.5px;font-weight:700;color:#475569;margin-bottom:6px">ข้อมูลผู้ขายสำหรับ F-LAB-91 (แก้ไข/เพิ่มได้ก่อนบันทึก):</div>
        <div class="toolbar" style="margin-bottom:0">
          <div class="field" style="flex:2"><label>ที่อยู่ผู้ขาย</label><input id="mVAddr" value="${vInfo.addr && vInfo.addr !== '-' ? vInfo.addr : ''}" placeholder="ที่อยู่บริษัทผู้ขาย"></div>
          <div class="field"><label>โทรศัพท์ผู้ขาย</label><input id="mVTel" value="${vInfo.tel && vInfo.tel !== '-' ? vInfo.tel : ''}" placeholder="เบอร์โทรบริษัท"></div>
          <div class="field"><label>ชื่อผู้แทนจำหน่าย</label><input id="mVRep" value="${vInfo.rep && vInfo.rep !== '-' ? vInfo.rep : ''}" placeholder="ชื่อผู้แทน"></div>
          <div class="field"><label>โทรผู้แทนจำหน่าย</label><input id="mVRepTel" value="${vInfo.repTel && vInfo.repTel !== '-' ? vInfo.repTel : ''}" placeholder="เบอร์โทรผู้แทน"></div>
        </div>
      </div>
    </details>
    <div style="display:flex;gap:10px;justify-content:flex-end">
      <button class="btn btn-outline" onclick="stopLiveCamera();closeModal()">ยกเลิก</button>
      <button class="btn btn-green" style="padding:11px 20px;font-size:15px" onclick="stopLiveCamera();submitReceive(${poIdx})">✔ ยืนยันข้อมูล & บันทึกตรวจรับ</button>
    </div>`;
  window._ocrMismatch = false;
  window._ocrCtx = {
    rcvId: 'RCV-2570-' + String(STATE.receives.length + 1).padStart(3, '0'),
    poId: p.poId,
    batchNo: STATE.receives.filter(r => r.poId === p.poId).length + 1,
    vendor: p.vendor,
    itemId: p.itemId,
    name: p.name,
    receiver: STATE.currentUser ? STATE.currentUser.name : STAFF_FIXED_NAME
  };
  document.getElementById('modalBackdrop').style.display = 'flex';
}

let _camStream = null;

async function startLiveCamera(maxRem) {
  const wrap = document.getElementById('liveCamWrap');
  const video = document.getElementById('camVideo');
  const stEl = document.getElementById('ocrStatus');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    stEl.innerText = '⚠️ เบราว์เซอร์นี้ไม่รองรับเปิดกล้องสด (กรุณาใช้ปุ่ม เลือกไฟล์รูป แทน)';
    return;
  }
  try {
    stopLiveCamera();
    _camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    video.srcObject = _camStream;
    wrap.style.display = 'block';
    stEl.innerText = 'กล้องพร้อมแล้ว เล็งที่ใบส่งของหรือฉลากแล้วกดถ่ายรูป';
  } catch (err) {
    stEl.innerText = '⚠️ ไม่สามารถเปิดกล้องได้: ' + err.message;
  }
}

function stopLiveCamera() {
  if (_camStream) {
    _camStream.getTracks().forEach(t => t.stop());
    _camStream = null;
  }
  const wrap = document.getElementById('liveCamWrap');
  if (wrap) wrap.style.display = 'none';
}

function captureLivePhoto(maxRem) {
  const video = document.getElementById('camVideo');
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth || 1280;
  canvas.height = video.videoHeight || 720;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  stopLiveCamera();
  processImageForOCR(dataUrl.split(',')[1], 'image/jpeg', dataUrl, maxRem);
}

async function scanInvoicePhoto(input, maxRem) {
  const file = input.files && input.files[0];
  if (!file) return;
  const dataUrl = await new Promise((res, rej) => {
    const rd = new FileReader();
    rd.onload = () => res(rd.result);
    rd.onerror = rej;
    rd.readAsDataURL(file);
  });
  processImageForOCR(dataUrl.split(',')[1], file.type || 'image/jpeg', dataUrl, maxRem);
}

async function processImageForOCR(b64, mimeType, previewUrl, maxRem) {
  const stEl = document.getElementById('ocrStatus');
  const prev = document.getElementById('capturedPreview');
  if (prev) { prev.src = previewUrl; prev.style.display = 'block'; }
  if (!STATE.geminiKey) {
    stEl.innerHTML = '⚠️ ถ่าย/เลือกรูปแล้ว (ใส่ Gemini API Key ในปุ่มตั้งค่าเพื่อเปิดอ่านข้อมูลอัตโนมัติ)';
    return;
  }
  stEl.innerText = '⏳ กำลังอ่านและแยกข้อมูลจากรูปด้วย AI...';
  try {
    const prompt = 'Extract from this laboratory invoice or reagent box label JSON only (leave empty string "" or [] if not found, do not guess; if a date has a 2-digit Thai Buddhist Era year like 69 or 68 e.g. 06/12/69 or 69-08-01, convert 2569=2026 and 2568=2025; current year is 2026, never output 2021 unless the document explicitly says 2021 or 2564): {"itemNames":[],"recDate":"YYYY-MM-DD","invoiceNo":"","lot":"","expDate":"YYYY-MM-DD","qty":"","packCond":"","temp":"","coa":"","qcStatus":"","releaseStatus":"","note":"","vendorAddr":"","vendorTel":"","vendorRep":"","vendorRepTel":""}.';
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(STATE.geminiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: b64 } }] }] })
    });
    const data = await resp.json();
    if (data.error) throw new Error(data.error.message || 'API Error');
    const txt = (data.candidates && data.candidates[0].content.parts[0].text) || '{}';
    const jsonStr = txt.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(jsonStr);

    if (parsed.recDate && document.getElementById('mDate')) document.getElementById('mDate').value = parsed.recDate;
    if (parsed.invoiceNo) document.getElementById('mInv').value = parsed.invoiceNo;
    if (parsed.lot) document.getElementById('mLot').value = parsed.lot;
    if (parsed.expDate) document.getElementById('mExp').value = parsed.expDate;
    if (parsed.qty && Number(parsed.qty) > 0 && Number(parsed.qty) <= maxRem) document.getElementById('mQty').value = Number(parsed.qty);
    if (parsed.temp && document.getElementById('mTemp')) document.getElementById('mTemp').value = parsed.temp;
    if (parsed.note && document.getElementById('mNote')) document.getElementById('mNote').value = parsed.note;
    if (parsed.vendorAddr && document.getElementById('mVAddr')) document.getElementById('mVAddr').value = parsed.vendorAddr;
    if (parsed.vendorTel && document.getElementById('mVTel')) document.getElementById('mVTel').value = parsed.vendorTel;
    if (parsed.vendorRep && document.getElementById('mVRep')) document.getElementById('mVRep').value = parsed.vendorRep;
    if (parsed.vendorRepTel && document.getElementById('mVRepTel')) document.getElementById('mVRepTel').value = parsed.vendorRepTel;

    window._ocrVendorInfo = {
      addr: parsed.vendorAddr || '',
      tel: parsed.vendorTel || '',
      rep: parsed.vendorRep || '',
      repTel: parsed.vendorRepTel || ''
    };

    const ctx = window._ocrCtx || {};
    window._ocrMismatch = false;
    const warnBox = document.getElementById('ocrMismatchWarn');
    const warnMsgs = [];
    const expectedRaw = (ctx.name || '').toLowerCase();
    const expectedTokens = expectedRaw.split(/[\s,()/\-]+/).filter(t => t.length >= 2 && !['เครื่อง', 'mindray', 'bs', '600m', 'bs-600m', 'น้ำยา', 'ชุด', 'kit', 'test', 'reagent'].includes(t));
    const ocrItemsArr = Array.isArray(parsed.itemNames) ? parsed.itemNames : (parsed.itemNames ? [String(parsed.itemNames)] : []);
    const ocrItemsStr = ocrItemsArr.join(' ').toLowerCase();
    const matched = expectedTokens.length === 0 || expectedTokens.some(t => ocrItemsStr.includes(t));
    if (ocrItemsArr.length > 0 && !matched) {
      window._ocrMismatch = true;
      warnMsgs.push(`🚨 <b>Poka-Yoke เตือนรายการไม่ตรงกับออเดอร์!</b><br>ออเดอร์นี้สั่ง: <b>${escHtml(ctx.name)}</b><br>แต่ในรูปบิลอ่านได้: <b>${escHtml(ocrItemsArr.join(', '))}</b><br><small>กรุณาตรวจสอบว่าเลือกรายการ PO หรือหยิบรูปบิลผิดหรือไม่</small>`);
    }
    if (parsed.recDate && parsed.recDate < '2025-01-01') {
      warnMsgs.push(`⚠️ <b>วันที่รับจริงที่อ่านได้ (${escHtml(parsed.recDate)}) ดูเก่าผิดปกติ</b> กรุณาตรวจสอบและแก้ไขในช่อง "วันที่รับจริง" ด้านล่างก่อนบันทึก`);
    }
    if (warnBox) {
      if (warnMsgs.length > 0) {
        warnBox.style.display = 'block';
        warnBox.innerHTML = warnMsgs.join('<hr style="border:none;border-top:1px dashed #fca5a5;margin:6px 0">');
      } else {
        warnBox.style.display = 'none';
        warnBox.innerHTML = '';
      }
    }

    const fields18 = [
      ['RCV_ID', ctx.rcvId || ''],
      ['PO_ID', ctx.poId || ''],
      ['ครั้งที่รับ', ctx.batchNo || ''],
      ['วันที่รับจริง', parsed.recDate || ''],
      ['เลขที่ใบส่งของ/Invoice', parsed.invoiceNo || ''],
      ['ผู้ขาย (อัตโนมัติ)', ctx.vendor || ''],
      ['ที่อยู่ผู้ขาย (จากบิล)', parsed.vendorAddr || ''],
      ['โทรผู้ขาย / ผู้แทน (จากบิล)', [parsed.vendorTel, parsed.vendorRep, parsed.vendorRepTel].filter(Boolean).join(' | ')],
      ['Item_ID', ctx.itemId || ''],
      ['ชื่อน้ำยา (อัตโนมัติ)', ctx.name || ''],
      ['รายการที่อ่านได้จากบิล', ocrItemsArr.join(', ')],
      ['Lot No.', parsed.lot || ''],
      ['วันหมดอายุ', parsed.expDate || ''],
      ['จำนวนรับรอบนี้', parsed.qty || ''],
      ['สภาพบรรจุภัณฑ์', parsed.packCond || ''],
      ['อุณหภูมิขณะรับ (°C)', parsed.temp || ''],
      ['เอกสาร CoA', parsed.coa || ''],
      ['ผลทวนสอบ Lot ใหม่ (QC)', parsed.qcStatus || ''],
      ['สถานะปล่อยคลัง', parsed.releaseStatus || ''],
      ['ผู้ตรวจรับ', ctx.receiver || ''],
      ['หมายเหตุ / เลข NC', parsed.note || '']
    ];
    const sumBox = document.getElementById('ocrSummaryBox');
    if (sumBox) {
      sumBox.style.display = 'block';
      sumBox.innerHTML = `<div style="font-weight:700;margin-bottom:6px">ข้อมูลที่ Gemini อ่านได้ (ตรวจสอบก่อนกดบันทึก — ช่องที่ไม่พบจะเว้นว่าง):</div>
        <table style="margin-top:0;font-size:12.5px;background:#fff">
          ${fields18.map(([k, v]) => `<tr><td style="width:45%;font-weight:600;padding:4px 8px">${escHtml(k)}</td><td style="padding:4px 8px">${v !== '' ? escHtml(v) : '&nbsp;'}</td></tr>`).join('')}
        </table>`;
    }
    stEl.innerHTML = '✔ อ่านและแยกข้อมูลลงช่องด้านล่างแล้ว';
  } catch (err) {
    stEl.innerText = '⚠️ อ่านรูปไม่สำเร็จ กรุณากรอกข้อมูลด้วยตนเอง (' + err.message + ')';
  }
}

function submitReceive(poIdx) {
  const p = STATE.pos[poIdx];
  const rem = p.ordered - p.received;
  const vInfo = STATE.vendors.find(x => x.name === p.vendor || x.vendorId === p.vendor) || {};
  const qty = Number(document.getElementById('mQty').value);
  if (qty <= 0 || qty > rem) return alert(`❌ Poka-Yoke: จำนวนรับ (${qty}) ต้องอยู่ระหว่าง 1 ถึง ${rem}`);
  if (window._ocrMismatch && !confirm(`🚨 Poka-Yoke: รายการสินค้าในบิลที่ถ่ายไม่ตรงกับออเดอร์ที่เลือก (${p.name})!\nยืนยันว่าต้องการรับเข้าจริงหรือไม่?`)) return;
  if (!confirm(`ยืนยันการตรวจรับ ${p.name} จำนวน ${qty} (บิล: ${document.getElementById('mInv').value.trim() || '-'}) ใช่หรือไม่?\n(กด "ยกเลิก" หากกดผิด)`)) return;

  const rel = document.getElementById('mRel').value;
  const rcvId = 'RCV-2570-' + String(STATE.receives.length + 1).padStart(3, '0');
  const recDate = document.getElementById('mDate').value;
  const expDate = document.getElementById('mExp').value;
  const inv = document.getElementById('mInv').value.trim() || '-';
  const lot = document.getElementById('mLot').value.trim() || '-';

  const recObj = {
    rcvId, poId: p.poId, itemId: p.itemId, name: p.name, recDate, invoiceNo: inv,
    lot, expDate, qty, releaseStatus: rel,
    packCond: document.getElementById('mPack').value,
    temp: document.getElementById('mTemp').value,
    coa: document.getElementById('mCoa').value,
    docLink: document.getElementById('mDoc').value.trim(),
    note: document.getElementById('mNote') ? document.getElementById('mNote').value.trim() : '',
    isFreebie: document.getElementById('mFree').checked
  };
  STATE.receives.push(recObj);
  if (rel !== 'ปฏิเสธรับ') p.received += qty;
  if (rel === 'พร้อมใช้') {
    const it = STATE.items.find(x => x.itemId === p.itemId);
    if (it) it.stock += qty;
  }
  // Auto-save vendor address/tel/rep from form or OCR into STATE.vendors for F-LAB-91!
  const vAddrIn = (document.getElementById('mVAddr') ? document.getElementById('mVAddr').value.trim() : '') || (window._ocrVendorInfo && window._ocrVendorInfo.addr) || '';
  const vTelIn = (document.getElementById('mVTel') ? document.getElementById('mVTel').value.trim() : '') || (window._ocrVendorInfo && window._ocrVendorInfo.tel) || '';
  const vRepIn = (document.getElementById('mVRep') ? document.getElementById('mVRep').value.trim() : '') || (window._ocrVendorInfo && window._ocrVendorInfo.rep) || '';
  const vRepTelIn = (document.getElementById('mVRepTel') ? document.getElementById('mVRepTel').value.trim() : '') || (window._ocrVendorInfo && window._ocrVendorInfo.repTel) || '';
  if (p.vendor && (vAddrIn || vTelIn || vRepIn || vRepTelIn)) {
    let vObj = STATE.vendors.find(x => x.name === p.vendor || x.vendorId === p.vendor);
    if (!vObj) {
      vObj = { vendorId: p.vendorId || 'V-' + String(STATE.vendors.length + 1).padStart(3, '0'), name: p.vendor, addr: '', tel: '', rep: '', repTel: '', type: 'ตัวแทนจำหน่าย' };
      STATE.vendors.push(vObj);
    }
    if (vAddrIn) vObj.addr = vAddrIn;
    if (vTelIn) vObj.tel = vTelIn;
    if (vRepIn) vObj.rep = vRepIn;
    if (vRepTelIn) vObj.repTel = vRepTelIn;
    recObj.vendorInfo = { vendorId: vObj.vendorId, name: vObj.name, addr: vObj.addr, tel: vObj.tel, rep: vObj.rep, repTel: vObj.repTel, type: vObj.type };
  }
  window._ocrVendorInfo = null;
  addLog('RECEIVE', `${rcvId} (${p.poId}) รับ ${qty} | บิล:${inv} | Lot:${lot} | ${rel}${recObj.isFreebie ? ' [ของแถม]' : ''}`);
  saveState();
  syncToApi('receive', recObj);
  closeModal();
  renderReceiveTab();
  if (rel !== 'ปฏิเสธรับ') {
    alert(`บันทึกตรวจรับ ${rcvId} เรียบร้อย (รายการนี้ไปรอประเมินผู้ขาย F-LAB-91 ในแท็บที่ 4 แล้ว)`);
  }
}

function openEditReceiveModal(rcvIdx) {
  if (!isStaffOrAdmin()) return alert('🔒 เฉพาะผู้รับผิดชอบคลัง หรือ Admin เท่านั้น');
  const r = STATE.receives[rcvIdx];
  document.getElementById('modalBody').innerHTML = `
    <h3 style="margin-top:0">แก้ไขข้อมูลตรวจรับ: ${r.rcvId} (${r.poId})</h3>
    <p><b>${r.name}</b></p>
    <div class="toolbar">
      <div class="field"><label>จำนวนที่รับ</label><input id="eRQty" type="number" value="${r.qty}" min="1"></div>
      <div class="field"><label>วันที่รับจริง</label><input id="eRDate" type="date" value="${r.recDate || todayIso()}"></div>
      <div class="field"><label>เลขที่บิล / Invoice</label><input id="eRInv" value="${r.invoiceNo || ''}"></div>
      <div class="field"><label>Lot No.</label><input id="eRLot" value="${r.lot || ''}"></div>
      <div class="field"><label>วันหมดอายุ</label><input id="eRExp" type="date" value="${r.expDate || ''}"></div>
    </div>
    <div class="toolbar">
      <div class="field"><label>อุณหภูมิ (°C)</label><input id="eRTemp" value="${r.temp || ''}"></div>
      <div class="field"><label>สภาพบรรจุภัณฑ์</label><select id="eRPack"><option ${r.packCond==='ผ่าน'?'selected':''}>ผ่าน</option><option ${r.packCond!=='ผ่าน'?'selected':''}>ไม่ผ่าน (ชำรุด)</option></select></div>
      <div class="field"><label>เอกสาร CoA</label><select id="eRCoa"><option ${r.coa==='ครบ'?'selected':''}>ครบ</option><option ${r.coa==='ไม่ครบ'?'selected':''}>ไม่ครบ</option><option ${r.coa==='ไม่ต้องมี'?'selected':''}>ไม่ต้องมี</option></select></div>
      <div class="field"><label>หมายเหตุ / เลข NC</label><input id="eRNote" value="${r.note || ''}"></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end">
      <button class="btn btn-outline" onclick="closeModal()">ยกเลิก</button>
      <button class="btn btn-green" onclick="saveEditReceive(${rcvIdx})">บันทึกการแก้ไข</button>
    </div>`;
  document.getElementById('modalBackdrop').style.display = 'flex';
}

function saveEditReceive(rcvIdx) {
  const r = STATE.receives[rcvIdx];
  const newQty = Number(document.getElementById('eRQty').value);
  if (newQty <= 0) return alert('จำนวนต้องมากกว่า 0');
  if (!confirm(`ยืนยันการแก้ไขข้อมูล ${r.rcvId} ใช่หรือไม่?`)) return;

  const diff = newQty - r.qty;
  const po = STATE.pos.find(p => p.poId === r.poId && p.itemId === r.itemId);
  if (po && r.releaseStatus !== 'ปฏิเสธรับ') po.received = Math.max(0, po.received + diff);
  if (r.releaseStatus === 'พร้อมใช้') {
    const it = STATE.items.find(x => x.itemId === r.itemId);
    if (it) it.stock = Math.max(0, it.stock + diff);
  }

  r.qty = newQty;
  r.recDate = document.getElementById('eRDate').value;
  r.invoiceNo = document.getElementById('eRInv').value.trim() || '-';
  r.lot = document.getElementById('eRLot').value.trim() || '-';
  r.expDate = document.getElementById('eRExp').value;
  r.temp = document.getElementById('eRTemp').value.trim();
  r.packCond = document.getElementById('eRPack').value;
  r.coa = document.getElementById('eRCoa').value;
  r.note = document.getElementById('eRNote').value.trim();

  addLog('EDIT_RECEIVE', `แก้ไข ${r.rcvId} (บิล:${r.invoiceNo}, Lot:${r.lot}, จำนวน:${r.qty})`);
  saveState();
  syncToApi('editReceive', r);
  closeModal();
  renderReceiveTab();
}

function forceClosePO(poIdx) {
  if (!isHeadOrAdmin()) return alert('🔒 เฉพาะหัวหน้า หรือ Admin เท่านั้นที่ปิดยอด PO ได้');
  const p = STATE.pos[poIdx];
  const reason = prompt(`ระบุเหตุผลในการปิดยอด PO ${p.poId} (${p.name} ค้าง ${p.ordered - p.received}):`, 'บริษัทเลิกผลิต / ไม่ต้องส่งยอดที่เหลือ');
  if (!reason) return;
  p.ordered = p.received;
  p.status = 'ปิดยอดแล้ว';
  addLog('FORCE_CLOSE_PO', `${p.poId} (${p.itemId}) ปิดยอดเหตุผล: ${reason}`);
  saveState();
  syncToApi('forceClosePO', { poId: p.poId, itemId: p.itemId, reason });
  renderReceiveTab();
}

function releaseQC(rcvIdx, pass) {
  const r = STATE.receives[rcvIdx];
  const qcNote = prompt(pass ? `บันทึกผลเทียบ QC Lot ใหม่ (${r.lot}) เช่น Mean/%CV ผ่านเกณฑ์:` : `ระบุสาเหตุที่ไม่ผ่าน QC (${r.lot}):`, pass ? 'Lot-to-Lot ผ่านเกณฑ์' : 'QC ไม่ผ่าน');
  if (qcNote === null) return;
  r.releaseStatus = pass ? 'พร้อมใช้' : 'ปฏิเสธรับ';
  if (pass) {
    const it = STATE.items.find(x => x.itemId === r.itemId);
    if (it) it.stock += r.qty;
  } else {
    const po = STATE.pos.find(p => p.poId === r.poId && p.itemId === r.itemId);
    if (po) po.received = Math.max(0, po.received - r.qty);
  }
  addLog('QC_RELEASE', `${r.rcvId} ผล QC = ${pass ? 'ผ่าน (ขึ้นคลัง)' : 'ไม่ผ่าน'} | ${qcNote}`);
  saveState();
  syncToApi('qcRelease', { rcvId: r.rcvId, pass, qcNote });
  renderReceiveTab();
}

// ============================================================================
// TAB 4: PER-DELIVERY F-LAB-91 EVALUATION (ประเมินทุกรอบที่ส่งของ!)
// ============================================================================
function renderEvalTab() {
  const pendingDeliveries = getPendingEvaluations();
  window._pendingDeliveries = pendingDeliveries;

  const readyHtml = pendingDeliveries.map((d, idx) => `
    <tr>
      <td><b>${d.poId}</b></td>
      <td>${d.vendor}</td>
      <td class="center">${toThaiShort(d.recDate)}</td>
      <td class="center"><b>${d.invoiceNo}</b></td>
      <td>${d.items.join(', ')}</td>
      <td class="center"><button class="btn btn-amber" onclick="openEvalModal(${idx})">ประเมินรอบนี้ (F-LAB-91)</button></td>
    </tr>`).join('');

  const evalRows = STATE.evals.map((e, i) => {
    const vObj = STATE.vendors.find(v => v.vendorId === e.vendorName || v.name === e.vendorName);
    const vDisp = vObj ? vObj.name : e.vendorName;
    let pct = e.pct;
    let res = e.result;
    if ((!res || Number(pct) === 0) && Array.isArray(e.criteria) && e.criteria.length > 0) {
      const passC = e.criteria.filter(c => c === 'ผ่าน').length;
      const failC = e.criteria.filter(c => c === 'ไม่ผ่าน').length;
      const tot = passC + failC;
      if (tot > 0) {
        pct = ((passC / tot) * 100).toFixed(2);
        res = Number(pct) > 80 ? 'ผ่าน' : 'ไม่ผ่าน';
      }
    }
    return `
    <tr><td>${e.evalId}</td><td>${e.poId}</td><td>${vDisp}</td><td>${toThaiShort(e.recDate)}</td><td>${e.invoiceNo}</td>
    <td class="center"><b>${pct}%</b></td>
    <td class="center"><span class="badge ${res==='ผ่าน'?'b-ok':'b-red'}">${res || '-'}</span></td>
    <td class="center">
      <button class="btn" onclick="printFLab91(${i})">🖨️ พิมพ์ F-LAB-91 (A4)</button>
      <button class="btn btn-outline" style="margin-left:4px" onclick="openEditEvalModal(${i})">แก้ไข</button>
    </td></tr>`;
  }).join('');

  // Annual AVL Summary per Vendor
  const avlRows = STATE.vendors.map(v => {
    const vEvals = STATE.evals.filter(e => e.vendorName === v.name || e.vendorName === v.vendorId);
    if (!vEvals.length) return `<tr><td>${v.vendorId}</td><td>${v.name}</td><td class="center">0</td><td class="center">-</td><td class="center"><span class="badge b-blue">รอประเมิน</span></td></tr>`;
    const avg = (vEvals.reduce((s, e) => s + Number(e.pct || 0), 0) / vEvals.length).toFixed(2);
    const pass = Number(avg) > 80;
    return `<tr><td>${v.vendorId}</td><td><b>${v.name}</b></td><td class="center">${vEvals.length}</td><td class="center"><b>${avg}%</b></td>
      <td class="center"><span class="badge ${pass?'b-ok':'b-red'}">${pass?'Approved (>80%)':'ต้องทบทวน (<=80%)'}</span></td></tr>`;
  }).join('');

  document.getElementById('mainContent').innerHTML = `
    <div class="info-banner no-print">
      <b>คำแนะนำการใช้งาน:</b> หน้านี้ใช้ประเมินผู้ขาย <b>ทุกรอบที่มีการส่งของเข้าแล็บ (อ้างอิงตามวันที่รับและเลขที่บิล Invoice)</b> แม้ว่าจะส่งมาแค่บางส่วนก็ตาม — ทันทีที่บันทึกตรวจรับในแท็บ 3 รายการจะมาปรากฏที่นี่โดยอัตโนมัติ
    </div>
    <div class="card no-print">
      <h3 style="margin-top:0">รอบส่งของที่รอประเมินผู้ขาย (F-LAB-91)</h3>
      <table><tr><th>เลข PO</th><th>บริษัทผู้ขาย</th><th>วันที่รับของ</th><th>เลขที่บิล (Invoice)</th><th>รายการที่มาส่งรอบนี้</th><th>ประเมิน</th></tr>
        ${readyHtml || '<tr><td colspan="6" class="center">ประเมินครบทุกรอบที่ส่งของแล้ว (หรือยังไม่มีการตรวจรับในแท็บ 3)</td></tr>'}
      </table>
    </div>
    <div class="card no-print">
      <h3 style="margin-top:0">ประวัติการประเมินผู้ขาย (F-LAB-91)</h3>
      <table><tr><th>เลขประเมิน</th><th>เลข PO</th><th>บริษัท</th><th>วันที่รับ</th><th>เลขที่บิล</th><th>ร้อยละ</th><th>ผล</th><th>พิมพ์</th></tr>
        ${evalRows || '<tr><td colspan="8" class="center">ยังไม่มีประวัติการประเมิน</td></tr>'}
      </table>
    </div>
    <div class="card no-print">
      <h3 style="margin-top:0">สรุปคะแนนประเมินผู้ขายรายปี (Approved Vendor List - AVL)</h3>
      <table><tr><th>รหัสผู้ขาย</th><th>ชื่อบริษัทผู้ขาย</th><th>จำนวนรอบที่ประเมิน</th><th>คะแนนเฉลี่ย (%)</th><th>สถานะ AVL</th></tr>${avlRows}</table>
    </div>
    <div id="flabPrintArea" class="card" style="display:none"></div>`;
}

function openEvalModal(delivIdx) {
  const d = window._pendingDeliveries[delivIdx];
  const v = STATE.vendors.find(x => x.name === d.vendor || x.vendorId === d.vendor) || {};
  const diffDays = (d.orderDate && d.recDate) ? (new Date(d.recDate) - new Date(d.orderDate)) / 86400000 : 0;
  const onTime = diffDays <= 14;

  let qIdx = 0, rows = '';
  FLAB91_CRITERIA.forEach(grp => {
    grp.items.forEach((txt, i) => {
      rows += `<tr>${i===0?`<td rowspan="${grp.items.length}"><b>${grp.cat}</b></td>`:''}
        <td>${txt}</td>
        <td class="center"><select class="f91-sel" data-idx="${qIdx}">
          <option value="ผ่าน" ${(qIdx===7 && !onTime)?'':'selected'}>✔ ผ่าน</option>
          <option value="ไม่ผ่าน" ${(qIdx===7 && !onTime)?'selected':''}>✗ ไม่ผ่าน</option>
          <option value="N/A">- ไม่เกี่ยวข้อง</option>
        </select></td></tr>`;
      qIdx++;
    });
  });

  const vTypes = ['ตัวแทนจำหน่าย', 'ผู้ผลิตและจัดจำหน่าย', 'ตัวแทนจำหน่ายแต่ผู้เดียว', 'ผู้รับจ้าง'];
  const curType = v.type || 'ตัวแทนจำหน่าย';
  document.getElementById('modalBody').innerHTML = `
    <h3 style="margin-top:0">⭐ ประเมินผู้ขายรายเก่า (F-LAB-91): ${d.vendor}</h3>
    <p>รอบส่งวันที่ <b>${toThaiShort(d.recDate)}</b> | บิล: <b>${d.invoiceNo}</b> | รายการ: ${d.items.join(', ')}</p>
    <div class="toolbar">
      <div class="field"><label>เลขที่บิล (Invoice)</label><input id="fInv" value="${d.invoiceNo}"></div>
      <div class="field"><label>ประเภทผู้ขาย</label><select id="fVType">${vTypes.map(t => `<option ${curType===t?'selected':''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label>ผู้ประเมิน (ฟิกชื่อหัวหน้า)</label><input id="fUser" value="${HEAD_FIXED_NAME}" readonly style="background:#f1f5f9"></div>
    </div>
    <div class="toolbar">
      <div class="field" style="flex:2"><label>ที่อยู่ผู้ขาย</label><input id="fVAddr" value="${v.addr && v.addr !== '-' ? v.addr : ''}" placeholder="ระบุที่อยู่ผู้ขาย"></div>
      <div class="field"><label>โทรศัพท์ผู้ขาย</label><input id="fVTel" value="${v.tel && v.tel !== '-' ? v.tel : ''}" placeholder="เบอร์โทรบริษัท"></div>
      <div class="field"><label>ชื่อผู้แทนจำหน่าย</label><input id="fVRep" value="${v.rep && v.rep !== '-' ? v.rep : ''}" placeholder="ชื่อผู้แทน"></div>
      <div class="field"><label>โทรผู้แทนจำหน่าย</label><input id="fVRepTel" value="${v.repTel && v.repTel !== '-' ? v.repTel : ''}" placeholder="เบอร์โทรผู้แทน"></div>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:8px">
      <button type="button" class="btn btn-green" style="padding:6px 14px;font-size:13.5px" onclick="document.querySelectorAll('.f91-sel').forEach(s=>s.value='ผ่าน')">✔ ผ่านทั้งหมด (14 ข้อ)</button>
    </div>
    <table><tr><th>หมวด</th><th>รายการตรวจสอบ</th><th>ผลประเมิน</th></tr>${rows}</table><br>
    <div style="display:flex;gap:8px;justify-content:flex-end">
      <button class="btn btn-outline" onclick="closeModal()">ยกเลิก</button>
      <button class="btn btn-green" onclick="saveEval(${delivIdx})">บันทึกผลประเมิน F-LAB-91</button>
    </div>`;
  document.getElementById('modalBackdrop').style.display = 'flex';
}

function saveEval(delivIdx) {
  const d = window._pendingDeliveries[delivIdx];
  let v = STATE.vendors.find(x => x.name === d.vendor || x.vendorId === d.vendor);
  if (!v) {
    v = { vendorId: 'V-' + String(STATE.vendors.length + 1).padStart(3, '0'), name: d.vendor, addr: '', tel: '', rep: '', repTel: '', type: 'ตัวแทนจำหน่าย' };
    STATE.vendors.push(v);
  }
  const fAddr = document.getElementById('fVAddr').value.trim();
  const fTel = document.getElementById('fVTel').value.trim();
  const fRep = document.getElementById('fVRep').value.trim();
  const fRepTel = document.getElementById('fVRepTel').value.trim();
  const fType = document.getElementById('fVType').value;
  if (fAddr) v.addr = fAddr;
  if (fTel) v.tel = fTel;
  if (fRep) v.rep = fRep;
  if (fRepTel) v.repTel = fRepTel;
  if (fType) v.type = fType;

  const crit = Array.from(document.querySelectorAll('.f91-sel')).map(s => s.value);
  const passCount = crit.filter(x => x === 'ผ่าน').length;
  const failCount = crit.filter(x => x === 'ไม่ผ่าน').length;
  const pct = (passCount + failCount) > 0 ? ((passCount / (passCount + failCount)) * 100).toFixed(2) : '0.00';
  const result = Number(pct) > 80 ? 'ผ่าน' : 'ไม่ผ่าน';
  const evalId = 'EV-2570-' + String(STATE.evals.length + 1).padStart(3, '0');

  const evalObj = {
    evalId, deliveryKey: d.deliveryKey, poId: d.poId, vendorId: v.vendorId || 'V-001', vendorName: d.vendor,
    vendorAddr: fAddr || v.addr || '-', vendorTel: fTel || v.tel || '-', vendorRep: fRep || v.rep || '-',
    vendorRepTel: fRepTel || v.repTel || '-', vendorType: fType || v.type || 'ตัวแทนจำหน่าย',
    invoiceNo: document.getElementById('fInv').value, orderDate: d.orderDate, recDate: d.recDate,
    criteria: crit, passCount, failCount, pct, result,
    evaluator: document.getElementById('fUser').value, evalDate: todayIso()
  };
  STATE.evals.push(evalObj);
  addLog('EVAL_FLAB91', `${evalId} (${d.vendor} / บิล ${d.invoiceNo}) ได้ ${pct}% -> ${result}`);
  saveState();
  syncToApi('saveEval', evalObj);
  closeModal();
  renderEvalTab();
}

function openEditEvalModal(evalIdx) {
  const e = STATE.evals[evalIdx];
  const vObj = STATE.vendors.find(x => x.name === e.vendorName || x.vendorId === e.vendorName) || {};
  const vDisp = vObj.name || e.vendorName;
  const curAddr = (e.vendorAddr && e.vendorAddr !== '-') ? e.vendorAddr : (vObj.addr && vObj.addr !== '-' ? vObj.addr : '');
  const curTel = (e.vendorTel && e.vendorTel !== '-') ? e.vendorTel : (vObj.tel && vObj.tel !== '-' ? vObj.tel : '');
  const curRep = (e.vendorRep && e.vendorRep !== '-') ? e.vendorRep : (vObj.rep && vObj.rep !== '-' ? vObj.rep : '');
  const curRepTel = (e.vendorRepTel && e.vendorRepTel !== '-') ? e.vendorRepTel : (vObj.repTel && vObj.repTel !== '-' ? vObj.repTel : '');
  const curType = e.vendorType || vObj.type || 'ตัวแทนจำหน่าย';
  const vTypes = ['ตัวแทนจำหน่าย', 'ผู้ผลิตและจัดจำหน่าย', 'ตัวแทนจำหน่ายแต่ผู้เดียว', 'ผู้รับจ้าง'];

  let qIdx = 0, rows = '';
  FLAB91_CRITERIA.forEach(grp => {
    grp.items.forEach((txt, i) => {
      const curVal = e.criteria[qIdx] || 'ผ่าน';
      rows += `<tr>${i===0?`<td rowspan="${grp.items.length}"><b>${grp.cat}</b></td>`:''}
        <td>${txt}</td>
        <td class="center"><select class="f91-edit-sel" data-idx="${qIdx}">
          <option value="ผ่าน" ${curVal==='ผ่าน'?'selected':''}>✔ ผ่าน</option>
          <option value="ไม่ผ่าน" ${curVal==='ไม่ผ่าน'?'selected':''}>✗ ไม่ผ่าน</option>
          <option value="N/A" ${curVal==='N/A'?'selected':''}>- ไม่เกี่ยวข้อง</option>
        </select></td></tr>`;
      qIdx++;
    });
  });
  document.getElementById('modalBody').innerHTML = `
    <h3 style="margin-top:0">แก้ไขแบบประเมินผู้ขาย (${e.evalId}): ${vDisp}</h3>
    <div class="toolbar">
      <div class="field"><label>เลขที่บิล (Invoice)</label><input id="feInv" value="${e.invoiceNo || ''}"></div>
      <div class="field"><label>ประเภทผู้ขาย</label><select id="feVType">${vTypes.map(t => `<option ${curType===t?'selected':''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label>ผู้ประเมิน</label><input value="${HEAD_FIXED_NAME}" readonly style="background:#f1f5f9"></div>
    </div>
    <div class="toolbar">
      <div class="field" style="flex:2"><label>ที่อยู่ผู้ขาย</label><input id="feVAddr" value="${curAddr}" placeholder="ระบุที่อยู่ผู้ขาย"></div>
      <div class="field"><label>โทรศัพท์ผู้ขาย</label><input id="feVTel" value="${curTel}" placeholder="เบอร์โทรบริษัท"></div>
      <div class="field"><label>ชื่อผู้แทนจำหน่าย</label><input id="feVRep" value="${curRep}" placeholder="ชื่อผู้แทน"></div>
      <div class="field"><label>โทรผู้แทนจำหน่าย</label><input id="feVRepTel" value="${curRepTel}" placeholder="เบอร์โทรผู้แทน"></div>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:8px">
      <button type="button" class="btn btn-green" style="padding:6px 14px;font-size:13.5px" onclick="document.querySelectorAll('.f91-edit-sel').forEach(s=>s.value='ผ่าน')">✔ ผ่านทั้งหมด (14 ข้อ)</button>
    </div>
    <table><tr><th>หมวด</th><th>รายการตรวจสอบ</th><th>ผลประเมิน</th></tr>${rows}</table><br>
    <div style="display:flex;gap:8px;justify-content:flex-end">
      <button class="btn btn-outline" onclick="closeModal()">ยกเลิก</button>
      <button class="btn btn-green" onclick="saveEditEval(${evalIdx})">บันทึกการแก้ไข F-LAB-91</button>
    </div>`;
  document.getElementById('modalBackdrop').style.display = 'flex';
}

function saveEditEval(evalIdx) {
  if (!confirm('ยืนยันการบันทึกแก้ไขผลประเมิน F-LAB-91 ใช่หรือไม่?')) return;
  const e = STATE.evals[evalIdx];
  const crit = Array.from(document.querySelectorAll('.f91-edit-sel')).map(s => s.value);
  const passCount = crit.filter(x => x === 'ผ่าน').length;
  const failCount = crit.filter(x => x === 'ไม่ผ่าน').length;
  const pct = (passCount + failCount) > 0 ? ((passCount / (passCount + failCount)) * 100).toFixed(2) : '0.00';
  const result = Number(pct) > 80 ? 'ผ่าน' : 'ไม่ผ่าน';

  const feAddr = document.getElementById('feVAddr').value.trim();
  const feTel = document.getElementById('feVTel').value.trim();
  const feRep = document.getElementById('feVRep').value.trim();
  const feRepTel = document.getElementById('feVRepTel').value.trim();
  const feType = document.getElementById('feVType').value;

  e.invoiceNo = document.getElementById('feInv').value.trim() || '-';
  e.vendorAddr = feAddr || '-';
  e.vendorTel = feTel || '-';
  e.vendorRep = feRep || '-';
  e.vendorRepTel = feRepTel || '-';
  e.vendorType = feType;
  e.criteria = crit;
  e.passCount = passCount;
  e.failCount = failCount;
  e.pct = pct;
  e.result = result;
  e.evaluator = HEAD_FIXED_NAME;
  e.evalDate = todayIso();

  const vObj = STATE.vendors.find(x => x.name === e.vendorName || x.vendorId === e.vendorName);
  if (vObj) {
    if (feAddr) vObj.addr = feAddr;
    if (feTel) vObj.tel = feTel;
    if (feRep) vObj.rep = feRep;
    if (feRepTel) vObj.repTel = feRepTel;
    if (feType) vObj.type = feType;
  }

  addLog('EDIT_FLAB91', `แก้ไข ${e.evalId} (${e.vendorName}) -> ${pct}% (${result})`);
  saveState();
  syncToApi('editEval', e);
  closeModal();
  renderEvalTab();
}

function printFLab91(idx) {
  const e = STATE.evals[idx];
  const box = (checked) => `<span style="display:inline-block;width:14px;height:14px;border:1.5px solid #000;text-align:center;line-height:13px;font-size:12px;vertical-align:middle;margin-right:4px;font-weight:bold">${checked ? '✔' : '&nbsp;'}</span>`;

  let i = 0, rows = '';
  FLAB91_CRITERIA.forEach(grp => {
    grp.items.forEach((txt, j) => {
      const val = e.criteria[i++];
      rows += `<tr>
        ${j === 0 ? `<td rowspan="${grp.items.length}" style="border:1px solid #000;padding:6px;vertical-align:top;width:110px"><b>${grp.cat}</b></td>` : ''}
        <td style="border:1px solid #000;padding:4px 8px">${txt}</td>
        <td style="border:1px solid #000;padding:4px;text-align:center;width:48px">${box(val === 'ผ่าน')}</td>
        <td style="border:1px solid #000;padding:4px;text-align:center;width:54px">${box(val === 'ไม่ผ่าน')}</td>
      </tr>`;
    });
  });

  const vObj = STATE.vendors.find(x => x.name === e.vendorName || x.vendorId === e.vendorName) || {};
  const vAddr = (e.vendorAddr && e.vendorAddr !== '-') ? e.vendorAddr : (vObj.addr || '-');
  const vTel = (e.vendorTel && e.vendorTel !== '-') ? e.vendorTel : (vObj.tel || '-');
  const vRep = (e.vendorRep && e.vendorRep !== '-') ? e.vendorRep : (vObj.rep || '-');
  const vRepTel = (e.vendorRepTel && e.vendorRepTel !== '-') ? e.vendorRepTel : (vObj.repTel || '-');

  const vTypes = ['ผู้ผลิตและจัดจำหน่าย', 'ตัวแทนจำหน่าย', 'ตัวแทนจำหน่ายแต่ผู้เดียว', 'ผู้รับจ้าง'];
  const typeBoxes = vTypes.map(t => `<div style="margin-bottom:3px">${box(e.vendorType === t)} ${t}</div>`).join('');

  const area = document.getElementById('flabPrintArea');
  area.style.display = 'block';
  area.innerHTML = `
    <div style="font-family:'Sarabun',sans-serif;color:#000;font-size:13.5px;line-height:1.45;padding:10px 14px">
      <div style="text-align:right;font-size:12px;line-height:1.2">F-LAB-91<br>00/01/10/2566</div>
      <div style="text-align:center;font-size:16px;font-weight:700;margin-bottom:10px">
        แบบฟอร์มประเมินผู้ขายรายเก่า<br>โรงพยาบาลโนนสะอาด จังหวัดอุดรธานี
      </div>

      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:6px">
        <div style="flex:1">
          <div><b>บริษัทผู้ขาย :</b> &nbsp; ${e.vendorName}</div>
          <div><b>ที่อยู่ :</b> &nbsp; ${vAddr}</div>
          <div><b>โทรศัพท์ :</b> &nbsp; ${vTel} &nbsp;&nbsp; <b>ผู้แทนจำหน่าย :</b> &nbsp; ${vRep} &nbsp;&nbsp; <b>โทรศัพท์ :</b> &nbsp; ${vRepTel}</div>
          <div><b>ประเภทสินค้า/ บริการ :</b> &nbsp; วัสดุวิทยาศาสตร์</div>
        </div>
        <div style="min-width:180px;font-size:13px">${typeBoxes}</div>
      </div>

      <div style="display:flex;justify-content:space-between;margin:6px 0 6px 0">
        <span><b>วันที่สั่งสินค้า</b> &nbsp; ${toThaiShort(e.orderDate)}</span>
        <span><b>วันที่รับสินค้า</b> &nbsp; ${toThaiShort(e.recDate)}</span>
        <span><b>เลขที่บิล</b> &nbsp; ${e.invoiceNo}</span>
      </div>

      <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;font-size:13px">
        <thead>
          <tr>
            <th rowspan="2" style="border:1px solid #000;background:#fff;color:#000;padding:6px;text-align:center">หมวด</th>
            <th rowspan="2" style="border:1px solid #000;background:#fff;color:#000;padding:6px;text-align:center">รายการตรวจสอบ</th>
            <th colspan="2" style="border:1px solid #000;background:#fff;color:#000;padding:4px;text-align:center">ผลการประเมิน</th>
          </tr>
          <tr>
            <th style="border:1px solid #000;background:#fff;color:#000;padding:3px;text-align:center">ผ่าน</th>
            <th style="border:1px solid #000;background:#fff;color:#000;padding:3px;text-align:center">ไม่ผ่าน</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div style="margin-top:8px"><b>บันทึกเพิ่มเติม</b> ...............................................................................................................................................................</div>
      <div style="border-top:1px dotted #000;margin:8px 0"></div>

      <table style="width:100%;border:none;border-collapse:collapse;font-size:13.5px">
        <tr>
          <td style="border:none;padding:2px 0;width:160px"><b>เกณฑ์การประเมิน :</b></td>
          <td style="border:none;padding:2px 0">ได้รับคะแนนการประเมินมากกว่าร้อยละ 80</td>
        </tr>
        <tr>
          <td style="border:none;padding:2px 0"><b>ผลการประเมิน :</b></td>
          <td style="border:none;padding:2px 0">ผ่าน &nbsp;&nbsp; <b>${e.passCount}</b> &nbsp;&nbsp; ข้อ &nbsp;&nbsp;&nbsp;&nbsp; ไม่ผ่าน &nbsp;&nbsp; <b>${e.failCount}</b> &nbsp;&nbsp; ข้อ</td>
        </tr>
        <tr>
          <td style="border:none;padding:2px 0"></td>
          <td style="border:none;padding:2px 0">ร้อยละผลการประเมิน &nbsp;&nbsp;&nbsp; <b>${e.pct}%</b></td>
        </tr>
        <tr>
          <td style="border:none;padding:2px 0"></td>
          <td style="border:none;padding:2px 0">* สรุปผลการประเมิน &nbsp;&nbsp;&nbsp; ${box(e.result === 'ผ่าน')} ผ่าน &nbsp;&nbsp;&nbsp;&nbsp; ${box(e.result === 'ไม่ผ่าน')} ไม่ผ่าน</td>
        </tr>
      </table>

      <div style="margin-top:18px;text-align:center">
        <div>ผู้ประเมิน ................................................................. (หัวหน้าห้องปฏิบัติการ)</div>
        <div style="margin-top:4px">( ${HEAD_FIXED_NAME} )</div>
        <div style="margin-top:4px">ตำแหน่ง ${HEAD_FIXED_POS}</div>
        <div style="margin-top:4px">วันที่ &nbsp; ${toThaiLong(e.evalDate)}</div>
      </div>
    </div>
    <div class="no-print" style="margin-top:12px;text-align:right"><button class="btn" onclick="window.print()">🖨️ สั่งพิมพ์หน้านี้ (A4)</button></div>`;
  area.scrollIntoView({ behavior: 'smooth' });
}

// ============================================================================
// TAB 5: AUDIT LOG, ROLE/PIN MODAL & SETTINGS
// ============================================================================
function renderAuditTab() {
  const rows = STATE.logs.map(l => `<tr>
    <td>${l.id}</td><td>${toThaiShort(l.ts)} ${new Date(l.ts).toLocaleTimeString('th-TH')}</td>
    <td>${l.user}</td><td><span class="badge b-blue">${l.action}</span></td><td>${l.detail}</td>
  </tr>`).join('');
  document.getElementById('mainContent').innerHTML = `
    <div class="card">
      <h3 style="margin-top:0">ประวัติการทำงานย้อนหลัง (Immutable Audit Log)</h3>
      <table><tr><th>Log ID</th><th>วันเวลา (พ.ศ.)</th><th>ผู้ทำรายการ</th><th>การกระทำ</th><th>รายละเอียด</th></tr>${rows}</table>
    </div>`;
}

// ============================================================================
// LOGIN GATE, 10-MIN IDLE TIMEOUT, 5-FAIL 3-MIN LOCKOUT & USER MANAGEMENT
// ============================================================================
const IDLE_LIMIT_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MS = 3 * 60 * 1000; // 3 minutes
const LOCK_KEY = 'lab_login_lock';
let _idleTimer = null;
let _lockInterval = null;

function getLockState() {
  try { return JSON.parse(localStorage.getItem(LOCK_KEY)) || { fails: 0, lockUntil: 0 }; }
  catch (e) { return { fails: 0, lockUntil: 0 }; }
}
function setLockState(obj) { localStorage.setItem(LOCK_KEY, JSON.stringify(obj)); }

function updateLockUI() {
  const ls = getLockState();
  const alertEl = document.getElementById('loginAlert');
  const pinEl = document.getElementById('loginPin');
  const btnEl = document.getElementById('loginSubmitBtn');
  if (!alertEl || !pinEl || !btnEl) return;

  const remMs = ls.lockUntil - Date.now();
  if (remMs > 0) {
    const sec = Math.ceil(remMs / 1000);
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, '0');
    alertEl.style.display = 'block';
    alertEl.innerText = `🔒 ใส่รหัสผิดเกิน ${MAX_PIN_ATTEMPTS} ครั้ง ระบบล็อกชั่วคราว กรุณารอ ${m}:${s} นาที`;
    pinEl.disabled = true;
    btnEl.disabled = true;
    btnEl.style.opacity = '0.5';
    btnEl.style.cursor = 'not-allowed';
  } else {
    if (ls.lockUntil > 0) setLockState({ fails: 0, lockUntil: 0 });
    pinEl.disabled = false;
    btnEl.disabled = false;
    btnEl.style.opacity = '1';
    btnEl.style.cursor = 'pointer';
    if (_lockInterval) { clearInterval(_lockInterval); _lockInterval = null; }
    if (ls.fails === 0 && !alertEl.dataset.keepMsg) alertEl.style.display = 'none';
  }
}

function resetIdleTimer() {
  if (!sessionStorage.getItem('lab_logged_in')) return;
  if (_idleTimer) clearTimeout(_idleTimer);
  _idleTimer = setTimeout(() => {
    if (sessionStorage.getItem('lab_logged_in')) {
      addLog('AUTO_TIMEOUT', 'ออกจากระบบอัตโนมัติ (ไม่มีการใช้งานเกิน 10 นาที)');
      saveState();
      logout('⏱️ ระบบออกจากระบบอัตโนมัติเนื่องจากไม่มีการใช้งานเกิน 10 นาที');
    }
  }, IDLE_LIMIT_MS);
}

['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'].forEach(evt => {
  window.addEventListener(evt, resetIdleTimer, { passive: true });
});

function initLoginGate() {
  const sel = document.getElementById('loginUserSelect');
  sel.innerHTML = STATE.users.map((u, i) => `<option value="${i}">${u.name} (${roleLabel(u.role)})</option>`).join('');
  onSelectLoginUser();
  if (sessionStorage.getItem('lab_logged_in') && STATE.currentUser) {
    document.getElementById('loginGate').style.display = 'none';
    document.getElementById('appShell').style.display = 'block';
    resetIdleTimer();
    render();
    if (STATE.apiUrl) loadFromGoogleSheets();
  } else {
    document.getElementById('loginGate').style.display = 'flex';
    document.getElementById('appShell').style.display = 'none';
    updateLockUI();
    if (getLockState().lockUntil > Date.now() && !_lockInterval) {
      _lockInterval = setInterval(updateLockUI, 1000);
    }
  }
}

function onSelectLoginUser() {
  const idx = document.getElementById('loginUserSelect').value;
  const u = STATE.users[idx];
  if (u) document.getElementById('loginPosition').value = `${u.position || '-'} (${u.systemRole || roleLabel(u.role)})`;
}

async function submitLogin() {
  const ls = getLockState();
  if (ls.lockUntil > Date.now()) { updateLockUI(); return; }

  const idx = document.getElementById('loginUserSelect').value;
  const u = STATE.users[idx];
  const pin = document.getElementById('loginPin').value.trim();
  const alertEl = document.getElementById('loginAlert');
  delete alertEl.dataset.keepMsg;

  let verifiedOk = false;
  if (u && u.pinHash && window.crypto && window.crypto.subtle) {
    const h = await sha256Hex(pin);
    verifiedOk = (h === u.pinHash);
  } else if (STATE.apiUrl && u && !u.pin) {
    const btn = document.getElementById('loginSubmitBtn');
    if (btn) { btn.disabled = true; btn.innerText = 'กำลังตรวจสอบ...'; }
    try {
      const r = await fetch(STATE.apiUrl, {
        method: 'POST',
        body: JSON.stringify({ action: 'login', payload: { userId: u.id, name: u.name, pin }, actor: u.name, secret: STATE.apiSecret || '' })
      });
      const res = await r.json();
      if (res && res.ok && res.user) {
        verifiedOk = true;
      } else if (res && res.ok && !res.user) {
        if (u.pin && pin === u.pin) {
          verifiedOk = true;
        } else {
          alertEl.style.display = 'block';
          alertEl.innerText = '⚠️ กรุณาอัปเดต Code.gs ใน Apps Script และกด Deploy (New version) ก่อนเข้าใช้งาน';
          if (btn) { btn.disabled = false; btn.innerText = 'เข้าสู่ระบบ'; }
          return;
        }
      } else if (res && res.error && res.error !== 'PIN_INVALID') {
        alertEl.style.display = 'block';
        alertEl.innerText = '⚠️ ' + res.error;
        if (btn) { btn.disabled = false; btn.innerText = 'เข้าสู่ระบบ'; }
        return;
      }
    } catch (e) {
      if (u.pin && pin === u.pin) verifiedOk = true;
    }
    if (btn) { btn.disabled = false; btn.innerText = 'เข้าสู่ระบบ'; }
  } else {
    verifiedOk = Boolean(u && pin === u.pin);
  }

  if (!u || !verifiedOk) {
    const newFails = ls.fails + 1;
    if (newFails >= MAX_PIN_ATTEMPTS) {
      setLockState({ fails: newFails, lockUntil: Date.now() + LOCKOUT_MS });
      document.getElementById('loginPin').value = '';
      updateLockUI();
      if (!_lockInterval) _lockInterval = setInterval(updateLockUI, 1000);
    } else {
      setLockState({ fails: newFails, lockUntil: 0 });
      alertEl.style.display = 'block';
      alertEl.innerText = `รหัสผ่าน (PIN) ไม่ถูกต้อง (เหลือโอกาสอีก ${MAX_PIN_ATTEMPTS - newFails} ครั้ง)`;
    }
    return;
  }

  setLockState({ fails: 0, lockUntil: 0 });
  alertEl.style.display = 'none';
  STATE.currentUser = { id: u.id, name: u.name, position: u.position, role: u.role };
  sessionStorage.setItem('lab_logged_in', '1');
  document.getElementById('loginPin').value = '';
  addLog('LOGIN', `เข้าสู่ระบบ: ${u.name} (${u.position})`);
  saveState();
  document.getElementById('loginGate').style.display = 'none';
  document.getElementById('appShell').style.display = 'block';
  resetIdleTimer();
  render();
  if (STATE.apiUrl) loadFromGoogleSheets();
}

function logout(timeoutMsg) {
  if (_idleTimer) { clearTimeout(_idleTimer); _idleTimer = null; }
  sessionStorage.removeItem('lab_logged_in');
  STATE.currentUser = null;
  initLoginGate();
  if (timeoutMsg) {
    const alertEl = document.getElementById('loginAlert');
    alertEl.dataset.keepMsg = '1';
    alertEl.style.display = 'block';
    alertEl.innerText = timeoutMsg;
  }
}

function openSettings() {
  if (!isHeadOrAdmin()) return alert('🔒 เฉพาะหัวหน้า หรือ Admin เท่านั้นที่เข้าถึงการตั้งค่าและจัดการผู้ใช้ได้');
  const userRows = STATE.users.map((u, i) => `
    <tr>
      <td>${u.name}</td>
      <td>${u.position}</td>
      <td class="center"><span class="badge ${u.role==='admin'?'b-admin':(u.role==='head'?'b-ok':'b-warn')}">${roleLabel(u.role)}</span></td>
      <td class="center"><input id="upin_${i}" value="${STATE.apiUrl ? '' : (u.pin || '')}" placeholder="${STATE.apiUrl ? 'เว้นว่าง=ไม่เปลี่ยน' : ''}" style="width:105px;text-align:center"></td>
      <td class="center">${STATE.users.length > 1 && u.role !== 'admin' ? `<button class="btn btn-red" style="padding:4px 8px" onclick="deleteUser(${i})">ลบ</button>` : '-'}</td>
    </tr>`).join('');

  document.getElementById('modalBody').innerHTML = `
    <h3 style="margin-top:0">ตั้งค่าเชื่อมต่อ Google Sheets & จัดการผู้ใช้งาน</h3>
    <div class="toolbar">
      <div class="field" style="flex:2"><label>Apps Script Web App URL (เว้นว่าง = โหมดทดลอง Local)</label>
        <input id="sApi" value="${STATE.apiUrl || ''}" placeholder="https://script.google.com/macros/s/.../exec">
      </div>
      <div class="field"><label>API Secret (ถ้าตั้งใน B5)</label>
        <input id="sSec" value="${STATE.apiSecret || ''}" placeholder="เว้นว่างถ้าไม่ได้ตั้ง">
      </div>
      <div class="field"><label>Gemini API Key (สำหรับอ่านรูปใบส่งของ)</label>
        <input id="sGem" type="password" value="${STATE.geminiKey || ''}" placeholder="AIza... (ไม่บังคับ)">
      </div>
    </div>
    <div class="toolbar">
      <div class="field" style="flex:2"><label>LINE OA Channel Access Token (แจ้งเตือน PR ใหม่เข้า LINE)</label>
        <input id="sLineToken" type="password" value="" placeholder="${(STATE.notifyCfg && STATE.notifyCfg.hasLineCfg) ? '•••• (ตั้งค่าไว้แล้ว — เว้นว่างถ้าไม่เปลี่ยน)' : 'วาง Channel access token จาก LINE Developers (ไม่บังคับ)'}">
      </div>
      <div class="field"><label>LINE User ID / Group ID (ใส่หลาย ID คั่นด้วย , )</label>
        <input id="sLineToId" value="${(STATE.notifyCfg && STATE.notifyCfg.lineToId) || ''}" placeholder="เช่น Uxxx, Uyyy หรือ Cxxx (กลุ่ม)">
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <button type="button" class="btn btn-outline" onclick="testApiConnection()">🔍 ทดสอบการเชื่อมต่อ Apps Script</button>
      ${STATE.apiUrl ? `<button type="button" class="btn btn-outline" onclick="copyMobileSyncLink()">📋 คัดลอกลิงก์เปิดในมือถือ (เชื่อมชีต + Gemini อัตโนมัติ)</button>` : ''}
      ${STATE.apiUrl ? `<button type="button" class="btn btn-outline" onclick="testLineNotify()">🔔 ทดสอบส่ง LINE OA</button>` : ''}
    </div>
    <div id="apiTestResult" style="display:none;margin-bottom:10px;padding:10px 12px;border-radius:8px;font-size:13px"></div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0">
    <h4 style="margin:0 0 8px 0">รายชื่อผู้ใช้งาน & เปลี่ยนรหัส PIN</h4>
    <table><tr><th>ชื่อ-นามสกุล</th><th>ตำแหน่ง</th><th>บทบาท</th><th>PIN</th><th>จัดการ</th></tr>${userRows}</table>
    <div style="background:#f8fafc;padding:12px;border-radius:12px;margin-top:12px;border:1px solid #e2e8f0">
      <div style="font-weight:700;margin-bottom:8px">+ เพิ่มผู้ใช้งานใหม่</div>
      <div class="toolbar" style="margin-bottom:0">
        <div class="field"><label>ชื่อ-นามสกุล</label><input id="newUName" placeholder="เช่น นายสมชาย ใจดี"></div>
        <div class="field"><label>ตำแหน่ง</label><input id="newUPos" placeholder="เช่น นักเทคนิคการแพทย์"></div>
        <div class="field" style="min-width:130px"><label>บทบาท</label>
          <select id="newURole"><option value="staff">ผู้รับผิดชอบ</option><option value="head">หัวหน้า</option><option value="admin">Admin</option></select>
        </div>
        <div class="field" style="min-width:90px"><label>PIN 4 หลัก</label><input id="newUPin" placeholder="เช่น 2222"></div>
        <button class="btn btn-green" onclick="addUser()">+ เพิ่มผู้ใช้</button>
      </div>
    </div>
    <div style="display:flex;gap:8px;justify-content:space-between;margin-top:16px">
      <button class="btn btn-red" onclick="if(confirm('รีเซ็ตข้อมูลทดลองทั้งหมด?')){localStorage.removeItem('${STORE_KEY}');sessionStorage.removeItem('lab_logged_in');location.reload();}">รีเซ็ตข้อมูลทดลอง</button>
      <div style="display:flex;gap:8px">
        <button class="btn btn-outline" onclick="closeModal()">ปิด</button>
        <button class="btn btn-green" onclick="saveSettings()">บันทึกทั้งหมด</button>
      </div>
    </div>`;
  document.getElementById('modalBackdrop').style.display = 'flex';
}

function addUser() {
  const name = document.getElementById('newUName').value.trim();
  const position = document.getElementById('newUPos').value.trim();
  const role = document.getElementById('newURole').value;
  const pin = document.getElementById('newUPin').value.trim();
  if (!name || !pin) return alert('กรุณากรอกชื่อ-นามสกุล และรหัส PIN');
  STATE.users.push({ id: 'U-' + String(STATE.users.length + 1).padStart(2, '0'), name, position, role, pin });
  saveState();
  openSettings();
}

function deleteUser(idx) {
  if (!confirm(`ต้องการลบผู้ใช้ "${STATE.users[idx].name}" ใช่หรือไม่?`)) return;
  STATE.users.splice(idx, 1);
  saveState();
  openSettings();
}

function onReceiveSearch(val) {
  window._rcvSearch = val;
  renderReceiveTab();
  const inp = document.getElementById('rcvSearchInput');
  if (inp) {
    inp.focus();
    const len = inp.value.length;
    inp.setSelectionRange(len, len);
  }
}

function openChangePinModal() {
  if (!STATE.currentUser) return;
  document.getElementById('modalBody').innerHTML = `
    <h3 style="margin-top:0">🔑 เปลี่ยนรหัส PIN ของฉัน</h3>
    <p style="color:#475569;margin-top:0">ผู้ใช้งาน: <b>${STATE.currentUser.name}</b> (${roleLabel(STATE.currentUser.role)})</p>
    <div class="login-field"><label>รหัส PIN เดิม</label><input id="cpOld" type="password" placeholder="กรอก PIN เดิม"></div>
    <div class="login-field"><label>รหัส PIN ใหม่ (อย่างน้อย 4 หลัก)</label><input id="cpNew1" type="password" placeholder="กรอก PIN ใหม่"></div>
    <div class="login-field"><label>ยืนยันรหัส PIN ใหม่</label><input id="cpNew2" type="password" placeholder="กรอก PIN ใหม่อีกครั้ง"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
      <button class="btn btn-outline" onclick="closeModal()">ยกเลิก</button>
      <button class="btn btn-green" onclick="saveMyPin()">✔ บันทึกรหัส PIN ใหม่</button>
    </div>`;
  document.getElementById('modalBackdrop').style.display = 'flex';
}

async function saveMyPin() {
  const oldP = document.getElementById('cpOld').value.trim();
  const new1 = document.getElementById('cpNew1').value.trim();
  const new2 = document.getElementById('cpNew2').value.trim();
  const u = STATE.users.find(x => x.id === STATE.currentUser.id || x.name === STATE.currentUser.name);
  if (!u) return alert('ไม่พบข้อมูลผู้ใช้');
  if (!oldP) return alert('❌ กรุณากรอกรหัส PIN เดิม');
  if (new1.length < 4) return alert('❌ รหัส PIN ใหม่ต้องมีอย่างน้อย 4 ตัวอักษร/ตัวเลข');
  if (new1 !== new2) return alert('❌ รหัส PIN ใหม่ทั้ง 2 ช่องไม่ตรงกัน');

  if (STATE.apiUrl) {
    const ok = await syncToApi('changePin', { userId: u.id, name: u.name, oldPin: oldP, newPin: new1 });
    if (!ok) return;
  } else {
    if (oldP !== String(u.pin)) return alert('❌ รหัส PIN เดิมไม่ถูกต้อง');
    u.pin = new1;
  }
  saveState();
  closeModal();
  alert('✅ เปลี่ยนรหัส PIN เรียบร้อยแล้ว');
}

function copyMobileSyncLink() {
  const base = window.location.origin + window.location.pathname;
  const link = `${base}?api=${encodeURIComponent(STATE.apiUrl)}${STATE.apiSecret ? '&sec=' + encodeURIComponent(STATE.apiSecret) : ''}${STATE.geminiKey ? '&gk=' + encodeURIComponent(STATE.geminiKey) : ''}`;
  navigator.clipboard.writeText(link).then(() => alert('คัดลอกลิงก์สำหรับเปิดในมือถือแล้ว! (รวมการเชื่อม Google Sheets และ Gemini Key อัตโนมัติ) ส่งลิงก์นี้เข้า LINE ได้เลยครับ'));
}

async function testLineNotify() {
  if (!STATE.apiUrl) return;
  const lineToken = document.getElementById('sLineToken') ? document.getElementById('sLineToken').value.trim() : '';
  const lineToId = document.getElementById('sLineToId') ? document.getElementById('sLineToId').value.trim() : '';
  if (!lineToId || (!lineToken && !(STATE.notifyCfg && STATE.notifyCfg.hasLineCfg))) {
    return alert('⚠️ กรุณากรอก LINE OA Channel Access Token และ LINE User/Group ID ก่อนกดทดสอบ');
  }
  if (await syncToApi('testLineNotify', { lineToken, lineToId })) {
    alert('✅ ส่งข้อความทดสอบเข้า LINE OA เรียบร้อยแล้ว! (เช็กในแชท/กลุ่ม LINE ได้เลยครับ)');
  }
}

async function testApiConnection() {
  const urlInp = (document.getElementById('sApi') ? document.getElementById('sApi').value.trim() : STATE.apiUrl) || '';
  const secInp = (document.getElementById('sSec') ? document.getElementById('sSec').value.trim() : STATE.apiSecret) || '';
  const box = document.getElementById('apiTestResult');
  if (!box) return;
  box.style.display = 'block';
  if (!urlInp) {
    box.style.background = '#fef2f2'; box.style.border = '1px solid #fecaca'; box.style.color = '#991b1b';
    box.innerHTML = '⚠️ กรุณาวาง URL ของ Apps Script Web App ก่อนกดทดสอบ';
    return;
  }
  if (!urlInp.startsWith('https://script.google.com/macros/') || !urlInp.endsWith('/exec')) {
    box.style.background = '#fef2f2'; box.style.border = '1px solid #fecaca'; box.style.color = '#991b1b';
    box.innerHTML = '❌ <b>URL ไม่ถูกต้อง:</b> ลิงก์ Web App ต้องขึ้นต้นด้วย <code>https://script.google.com/macros/s/...</code> และลงท้ายด้วย <code>/exec</code> เท่านั้น (ห้ามใช้ลิงก์ <code>/edit</code> หรือ <code>/dev</code>)';
    return;
  }
  box.style.background = '#eff6ff'; box.style.border = '1px solid #bfdbfe'; box.style.color = '#1e40af';
  box.innerHTML = '⏳ กำลังทดสอบเชื่อมต่อ Google Apps Script...';
  try {
    const sep = urlInp.includes('?') ? '&' : '?';
    const full = secInp ? `${urlInp}${sep}secret=${encodeURIComponent(secInp)}` : urlInp;
    const r = await fetch(full);
    const data = await r.json();
    if (data && data.ok) {
      box.style.background = '#ecfdf5'; box.style.border = '1px solid #a7f3d0'; box.style.color = '#065f46';
      box.innerHTML = `✅ <b>เชื่อมต่อสำเร็จ!</b> พบข้อมูลวัสดุ ${data.items ? data.items.length : 0} รายการ, ผู้ใช้ ${data.users ? data.users.length : 0} บัญชี`;
    } else {
      box.style.background = '#fef2f2'; box.style.border = '1px solid #fecaca'; box.style.color = '#991b1b';
      box.innerHTML = `⚠️ เชื่อมต่อถึง Apps Script แล้ว แต่ระบบแจ้งเตือน: <b>${(data && data.error) || 'Unknown error'}</b>`;
    }
  } catch (e) {
    box.style.background = '#fef2f2'; box.style.border = '1px solid #fecaca'; box.style.color = '#991b1b';
    box.innerHTML = `❌ <b>เชื่อมต่อไม่สำเร็จ (${e.message})</b><br>
      สาเหตุที่พบบ่อย:<br>
      1. ใน Apps Script → <b>Deploy → Manage deployments</b> ยังไม่ได้ตั้ง <b>ผู้มีสิทธิ์เข้าถึง (Who has access) = "ทุกคน (Anyone)"</b><br>
      2. ยังไม่ได้กด <b>Deploy เวอร์ชันใหม่ (New version)</b> และกด <b>ให้สิทธิ์ (Authorize access)</b> หลังวางโค้ด <code>Code.gs</code><br>
      3. ลอง <a href="${urlInp}" target="_blank" style="color:#1d4ed8;text-decoration:underline">คลิกเปิดลิงก์นี้ในแท็บใหม่</a> เพื่อดูว่า Google แจ้ง Error หรือถามให้ Login หรือไม่`;
  }
}

async function saveSettings() {
  const api = document.getElementById('sApi').value.trim();
  if (api && (!api.startsWith('https://script.google.com/macros/') || !api.endsWith('/exec'))) {
    alert('❌ URL ของ Apps Script Web App ไม่ถูกต้อง\nต้องขึ้นต้นด้วย https://script.google.com/macros/s/... และลงท้ายด้วย /exec');
    return;
  }
  STATE.apiUrl = api;
  STATE.apiSecret = document.getElementById('sSec').value.trim();
  STATE.geminiKey = document.getElementById('sGem').value.trim();
  STATE.notifyCfg = {
    lineToken: document.getElementById('sLineToken') ? document.getElementById('sLineToken').value.trim() : '',
    lineToId: document.getElementById('sLineToId') ? document.getElementById('sLineToId').value.trim() : ''
  };
  STATE.users.forEach((u, i) => {
    const inp = document.getElementById('upin_' + i);
    if (inp && inp.value.trim()) u.pin = inp.value.trim();
    else if (STATE.apiUrl) u.pin = '';
  });
  saveState();
  await syncToApi('saveUsers', { users: STATE.users });
  await syncToApi('saveAppSettings', {
    geminiKey: STATE.geminiKey,
    lineToken: STATE.notifyCfg.lineToken,
    lineToId: STATE.notifyCfg.lineToId
  });
  closeModal();
  if (STATE.apiUrl) loadFromGoogleSheets();
  else render();
}

function closeModal() {
  document.body.classList.remove('print-modal-only');
  document.getElementById('modalBackdrop').style.display = 'none';
}

async function syncToApi(action, payload) {
  if (!STATE.apiUrl) return false;
  const actor = STATE.currentUser ? `${STATE.currentUser.name} (${STATE.currentUser.position || ''})` : 'WebApp';
  const connEl = document.getElementById('connStatus');
  if (connEl) connEl.innerText = '⏳ กำลังบันทึก...';
  try {
    const r = await fetch(STATE.apiUrl, {
      method: 'POST',
      body: JSON.stringify({ action, payload, actor, secret: STATE.apiSecret || '' })
    });
    const res = await r.json();
    if (!res || !res.ok) {
      if (connEl) connEl.innerText = 'เชื่อม Google Sheets แล้ว';
      alert('⚠️ แจ้งเตือนจาก Google Sheets: ' + ((res && res.error) || 'ไม่สามารถบันทึกได้'));
      return false;
    }
    if (connEl) {
      const hm = new Date().toTimeString().slice(0, 5);
      connEl.innerText = `✔ บันทึกแล้ว (${hm})`;
    }
    return true;
  } catch (e) {
    console.warn('API sync:', e);
    const noQueue = ['login', 'changePin', 'testLineNotify'];
    if (!noQueue.includes(action)) {
      STATE.offlineQueue = STATE.offlineQueue || [];
      STATE.offlineQueue.push({ action, payload, actor, ts: new Date().toISOString() });
      saveState();
      if (connEl) connEl.innerText = `⚠️ ค้างส่ง ${STATE.offlineQueue.length} รายการ`;
      alert(`⚠️ อินเทอร์เน็ตขัดข้อง (${e.message})\nระบบบันทึกข้อมูลค้างส่งไว้ในเครื่องแล้ว (${STATE.offlineQueue.length} รายการ) และจะส่งเข้า Google Sheets ให้อัตโนมัติเมื่อกด "ดึงข้อมูลล่าสุด" หรือเปิดเว็บครั้งถัดไปครับ`);
    } else {
      if (connEl) connEl.innerText = 'เชื่อม Google Sheets แล้ว';
      alert(`⚠️ ไม่สามารถเชื่อมต่อ Google Sheets ได้ (${e.message})`);
    }
    return false;
  }
}

async function flushOfflineQueue() {
  if (!STATE.apiUrl || !Array.isArray(STATE.offlineQueue) || !STATE.offlineQueue.length) return;
  const remaining = [];
  for (let i = 0; i < STATE.offlineQueue.length; i++) {
    const q = STATE.offlineQueue[i];
    try {
      const r = await fetch(STATE.apiUrl, {
        method: 'POST',
        body: JSON.stringify({ action: q.action, payload: q.payload, actor: q.actor, secret: STATE.apiSecret || '' })
      });
      const res = await r.json();
      if (!res || !res.ok) remaining.push(q);
    } catch (e) {
      remaining.push(...STATE.offlineQueue.slice(i));
      break;
    }
  }
  STATE.offlineQueue = remaining;
  saveState();
}

async function loadFromGoogleSheets(forceSync) {
  if (!STATE.apiUrl) return;
  const connEl = document.getElementById('connStatus');
  if (connEl) connEl.innerText = '⏳ กำลังซิงก์...';
  try {
    await flushOfflineQueue();
    const sep = STATE.apiUrl.includes('?') ? '&' : '?';
    const params = [];
    if (STATE.apiSecret) params.push('secret=' + encodeURIComponent(STATE.apiSecret));
    if (forceSync) params.push('forceSync=1');
    const url = params.length ? `${STATE.apiUrl}${sep}${params.join('&')}` : STATE.apiUrl;
    const r = await fetch(url);
    const data = await r.json();
    if (data && data.ok) {
      if (data.items && data.items.length) STATE.items = data.items.filter(x => x.group && x.group.trim() !== '');
      if (data.users && data.users.length) STATE.users = data.users;
      if (data.vendors && data.vendors.length) {
        data.vendors.forEach(sv => {
          const lv = STATE.vendors.find(x => x.vendorId === sv.vendorId || x.name === sv.name);
          if (lv) {
            if (sv.addr) lv.addr = sv.addr;
            if (sv.tel) lv.tel = sv.tel;
            if (sv.rep) lv.rep = sv.rep;
            if (sv.repTel) lv.repTel = sv.repTel;
            if (sv.type) lv.type = sv.type;
          } else {
            STATE.vendors.push(sv);
          }
        });
      }
      if (data.prs) STATE.prs = data.prs;
      if (data.pos) STATE.pos = data.pos;
      if (data.receives) STATE.receives = data.receives;
      if (data.evals) STATE.evals = data.evals;
      if (data.logs && data.logs.length) STATE.logs = data.logs;
      if (data.geminiKey && !STATE.geminiKey) STATE.geminiKey = data.geminiKey;
      if (data.notifyCfg) STATE.notifyCfg = data.notifyCfg;
      saveState();
      render();
      const connAfter = document.getElementById('connStatus');
      if (connAfter) {
        const hm = new Date().toTimeString().slice(0, 5);
        const qCnt = (STATE.offlineQueue || []).length;
        connAfter.innerText = qCnt ? `⚠️ ค้างส่ง ${qCnt} รายการ` : `✔ ซิงก์แล้ว (${hm})`;
      }
    } else if (data && data.error) {
      if (connEl) connEl.innerText = 'เชื่อม Google Sheets แล้ว';
      alert('⚠️ Google Sheets แจ้งเตือน: ' + data.error);
    }
  } catch (e) {
    const qCnt = (STATE.offlineQueue || []).length;
    if (connEl) connEl.innerText = qCnt ? `⚠️ ค้างส่ง ${qCnt} รายการ` : 'เชื่อม Google Sheets แล้ว';
    alert('ไม่สามารถดึงข้อมูลจาก Google Sheets ได้: ' + e.message);
  }
}

initLoginGate();

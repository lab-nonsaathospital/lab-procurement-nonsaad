/**
 * 🛒 ระบบจัดซื้อ-ติดตามรับเข้า-ประเมินผู้ขาย (V3 - แยกไฟล์เฉพาะหัวหน้า & ผู้รับผิดชอบ 2 คน)
 * เชื่อมต่อกับไฟล์คลังหลัก (รับ / เบิก / คงคลัง) อัตโนมัติ | รายงานทุกฉบับแสดงวันที่เป็น พ.ศ.
 */

var SHEETS = SHEETS || {
  DASH: '00_หน้าหลัก_จัดซื้อ',
  PR: '01_เสนอซื้อ_PR',
  PO: '02_ติดตาม_PO',
  RCV: '03_ตรวจรับ_Partial',
  VENDOR: '04_ประเมินผู้ขาย_F-LAB-91',
  AUDIT: '05_Audit_Log',
  SYNC: '06_ฐานข้อมูลวัสดุ_Sync',
  CFG: '99_ตั้งค่า_เชื่อมไฟล์คลัง'
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🛒 ระบบจัดซื้อ & ติดตาม LAB')
    .addItem('🔄 0. ดึงยอดคงคลังล่าสุดจากไฟล์คลังหลัก', 'syncStockFromMainFile')
    .addSeparator()
    .addItem('🖨️ 1. พิมพ์รายงานคงคลัง & เสนอซื้อ (พ.ศ. / A4)', 'openStockReportDialog')
    .addItem('✅ 2. หัวหน้า: อนุมัติใบขอซื้อ (PR) & ออกเลข PO', 'openApproveDialog')
    .addItem('📄 3. พิมพ์ใบสั่งน้ำยาประจำเดือน (พ.ศ. / แยกบริษัท)', 'openMonthlyOrderPrintDialog')
    .addSeparator()
    .addItem('📦 4. ผู้รับผิดชอบ: บันทึกตรวจรับสินค้า (Partial/Full)', 'openReceiveDialog')
    .addItem('🧪 5. ปล่อยของจาก Quarantine -> พร้อมใช้ (Auto-Post ไฟล์คลัง)', 'openQcReleaseDialog')
    .addItem('⭐ 6. ประเมินผู้ขายตามแบบฟอร์ม F-LAB-91', 'openVendorEvalDialog')
    .addItem('🖨️ 7. พิมพ์แบบฟอร์ม F-LAB-91 (พ.ศ. / A4)', 'openPrintFLab91Dialog')
    .addItem('🖨️ 8. พิมพ์รายงานตรวจรับประจำเดือน (พ.ศ. / A4)', 'openMonthlyReceivePrintDialog')
    .addSeparator()
    .addItem('⚠️ เช็ก PO เลยกำหนดส่ง (Overdue)', 'checkOverduePOs')
    .addToUi();
}

function openStockReportDialog() { showDialog('stock_report', '🖨️ รายงานคงคลังวัสดุวิทยาศาสตร์ & เสนอจัดซื้อ (พ.ศ. / A4)', 980, 660); }
function openApproveDialog() { showDialog('approve', '✅ หัวหน้าอนุมัติใบขอซื้อ (PR) & ออกเลข PO', 860, 600); }
function openMonthlyOrderPrintDialog() { showDialog('po_print', '📄 พิมพ์ใบสั่งน้ำยาประจำเดือน (พ.ศ. / แยกบริษัท)', 860, 640); }
function openReceiveDialog() { showDialog('receive', '📦 บันทึกตรวจรับสินค้า (รองรับแบ่งส่ง Partial)', 840, 600); }
function openQcReleaseDialog() { showDialog('qc', '🧪 ปล่อยสินค้า Quarantine ขึ้นคลังพร้อมใช้', 800, 520); }
function openVendorEvalDialog() { showDialog('eval', '⭐ ประเมินผู้ขายรายเก่า (F-LAB-91)', 880, 660); }
function openPrintFLab91Dialog() { showDialog('print_flab91', '🖨️ พิมพ์แบบฟอร์ม F-LAB-91 (พ.ศ. / A4)', 920, 680); }

function getMonthlyReceivesReport(ymStr) {
  const ss = SpreadsheetApp.getActive();
  const wsRcv = ss.getSheetByName(SHEETS.RCV);
  const wsPo = ss.getSheetByName(SHEETS.PO);
  const poMap = {};
  if (wsPo) {
    const poData = wsPo.getDataRange().getValues();
    for (let i = 1; i < poData.length; i++) {
      if (poData[i][0]) {
        poMap[`${poData[i][0]}__${poData[i][6]}`] = { vendor: poData[i][5] || poData[i][4] || '-', unitPrice: Number(poData[i][9] || 0) };
      }
    }
  }
  const rows = [];
  if (wsRcv) {
    const rcvData = wsRcv.getDataRange().getValues();
    for (let i = 1; i < rcvData.length; i++) {
      const r = rcvData[i];
      if (!r[0]) continue;
      const iso = formatIsoDate(r[3]);
      if (ymStr && !String(iso).startsWith(ymStr)) continue;
      const meta = poMap[`${r[1]}__${r[6]}`] || { vendor: '-', unitPrice: 0 };
      const qty = Number(r[10] || 0);
      const isFree = String(r[17] || '').indexOf('[ของแถม]') !== -1;
      const total = isFree ? 0 : (qty * meta.unitPrice);
      rows.push({
        rcvId: r[0], poId: r[1], recDateBE: formatThaiDate(r[3]), invoiceNo: r[4] || '-',
        name: r[7] || r[6], qty, lot: r[8] || '-', expDateBE: formatThaiDate(r[9]),
        vendor: meta.vendor, unitPrice: meta.unitPrice, total, releaseStatus: r[15] || '-', receiver: r[16] || '-'
      });
    }
  }
  return rows;
}

function openMonthlyReceivePrintDialog() {
  const now = new Date();
  const ymNow = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM');
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    body{font-family:'Sarabun',sans-serif;margin:16px;color:#0f172a;font-size:13px}
    .bar{display:flex;gap:10px;align-items:center;margin-bottom:14px;background:#f1f5f9;padding:10px 14px;border-radius:10px}
    button{background:#0d9488;color:#fff;border:none;padding:7px 16px;border-radius:8px;cursor:pointer;font-weight:700}
    input{padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px}
    table{width:100%;border-collapse:collapse;margin-top:8px}
    th,td{border:1px solid #334155;padding:5px 7px;font-size:12px}
    th{background:#f1f5f9;text-align:center}
    .r{text-align:right}.c{text-align:center}
    @media print{.no-print{display:none!important}body{margin:0}}
  </style></head><body>
    <div class="bar no-print">
      <label><b>เลือกเดือนที่ตรวจรับ:</b></label>
      <input type="month" id="ym" value="${ymNow}" onchange="loadData()">
      <button onclick="window.print()">🖨️ สั่งพิมพ์ A4</button>
    </div>
    <div style="text-align:center;margin-bottom:10px">
      <h3 style="margin:0">รายงานสรุปการตรวจรับวัสดุวิทยาศาสตร์การแพทย์ประจำเดือน</h3>
      <div id="subTitle" style="color:#475569;margin-top:4px"></div>
    </div>
    <table>
      <thead><tr><th>ลำดับ</th><th>วันที่รับ</th><th>เลขรับ / บิล</th><th>รายการน้ำยา/วัสดุ</th><th>จำนวน</th><th>Lot No.</th><th>หมดอายุ</th><th>บริษัทผู้ขาย</th><th>มูลค่า (บาท)</th><th>สถานะ</th></tr></thead>
      <tbody id="tb"><tr><td colspan="10" class="c">กำลังโหลด...</td></tr></tbody>
    </table>
    <div style="margin-top:26px;display:flex;justify-content:space-between;padding:0 24px">
      <div>ลงชื่อ...................................................... ผู้ตรวจรับ/จัดทำรายงาน</div>
      <div>ลงชื่อ...................................................... หัวหน้ากลุ่มงานเทคนิคการแพทย์</div>
    </div>
    <script>
      const MONTHS=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
      function loadData(){
        const ym=document.getElementById('ym').value;
        const [y,m]=ym.split('-');
        document.getElementById('subTitle').innerText='ประจำเดือน '+MONTHS[Number(m)-1]+' พ.ศ. '+(Number(y)+543);
        google.script.run.withSuccessHandler(rows=>{
          let sum=0;
          const html=rows.map((r,i)=>{sum+=Number(r.total||0);return '<tr><td class="c">'+(i+1)+'</td><td class="c">'+r.recDateBE+'</td><td><b>'+r.rcvId+'</b><br><small>'+r.invoiceNo+'</small></td><td>'+r.name+'</td><td class="c"><b>'+r.qty+'</b></td><td>'+r.lot+'</td><td class="c">'+r.expDateBE+'</td><td>'+r.vendor+'</td><td class="r">'+Number(r.total||0).toLocaleString('th-TH',{minimumFractionDigits:2})+'</td><td class="c">'+r.releaseStatus+'</td></tr>';}).join('');
          document.getElementById('tb').innerHTML=(html||'<tr><td colspan="10" class="c">ไม่พบรายการตรวจรับในเดือนที่เลือก</td></tr>')+(rows.length?'<tr><td colspan="8" class="r"><b>รวมมูลค่าตรวจรับทั้งสิ้น ('+rows.length+' รายการ)</b></td><td class="r"><b>'+sum.toLocaleString('th-TH',{minimumFractionDigits:2})+'</b></td><td></td></tr>':'');
        }).getMonthlyReceivesReport(ym);
      }
      loadData();
    </script></body></html>`;
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(980).setHeight(640), '🖨️ รายงานตรวจรับประจำเดือน (พ.ศ. / A4)');
}

function showDialog(mode, title, w, h) {
  const tpl = HtmlService.createTemplateFromFile('AppDialog');
  tpl.mode = mode;
  const html = tpl.evaluate().setWidth(w || 860).setHeight(h || 620);
  SpreadsheetApp.getUi().showModalDialog(html, title);
}

// ============================================================================
// CROSS-FILE SYNC WITH MAIN STOCK FILE (ไฟล์ที่ 1)
// ============================================================================

function getMainFileConfig() {
  const wsCfg = SpreadsheetApp.getActive().getSheetByName(SHEETS.CFG);
  return {
    mainId: String(wsCfg.getRange('B2').getValue()).trim(),
    stockSheetName: String(wsCfg.getRange('B3').getValue()).trim() || 'คงคลัง',
    recSheetName: String(wsCfg.getRange('B4').getValue()).trim() || 'รับ'
  };
}

function syncStockFromMainFile() {
  const cfg = getMainFileConfig();
  const mainSs = SpreadsheetApp.openById(cfg.mainId);
  const wsMainStock = mainSs.getSheetByName(cfg.stockSheetName);
  const mainData = wsMainStock.getDataRange().getValues();

  // Map by clean item name -> stock qty (col I in original คงคลัง, or col J in V2)
  const stockByName = {};
  const headers = mainData[2] || mainData[0];
  let nameCol = 1, stockCol = 8, minCol = 10, maxCol = 11; // default for original คงคลัง (row 3 header: B=1, I=8, K=10, L=11)
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c]);
    if (h.includes('ชื่อน้ำยา')) nameCol = c;
    if (h === 'คงเหลือ') stockCol = c;
    if (h === 'Min') minCol = c;
    if (h === 'MAX') maxCol = c;
  }

  for (let r = 3; r < mainData.length; r++) {
    const nm = String(mainData[r][nameCol] || '').trim().replace(/\s+/g, ' ');
    if (nm) {
      stockByName[nm] = {
        stock: Number(mainData[r][stockCol] || 0),
        min: Number(mainData[r][minCol] || 0),
        max: Number(mainData[r][maxCol] || 0)
      };
    }
  }

  const wsSync = SpreadsheetApp.getActive().getSheetByName(SHEETS.SYNC);
  const syncRows = wsSync.getDataRange().getValues();
  let updated = 0;
  for (let i = 1; i < syncRows.length; i++) {
    const nm = String(syncRows[i][2] || '').trim().replace(/\s+/g, ' ');
    if (stockByName[nm]) {
      wsSync.getRange(i + 1, 5, 1, 3).setValues([[stockByName[nm].stock, stockByName[nm].min, stockByName[nm].max]]);
      updated++;
    }
  }
  logAudit('SYNC_STOCK', SHEETS.SYNC, cfg.mainId, `ซิงค์ยอดคงคลังจากไฟล์หลัก ${updated} รายการ`);
  SpreadsheetApp.getUi().alert(`✅ ซิงค์ยอดคงคลังล่าสุดจากไฟล์คลังหลักเรียบร้อยแล้ว (${updated} รายการ)`);
}

// ============================================================================
// DATA FETCHERS (ALL DISPLAY DATES IN พ.ศ.)
// ============================================================================

function getAllStockForReport() {
  const ws = SpreadsheetApp.getActive().getSheetByName(SHEETS.SYNC);
  const data = ws.getDataRange().getValues();
  const res = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (!r[0]) continue;
    res.push({
      itemId: r[0], group: r[1] || 'อื่นๆ', name: r[2], spec: r[3] || '',
      stock: Number(r[4] || 0), min: Number(r[5] || 0), max: Number(r[6] || 0),
      onOrder: Number(r[7] || 0), net: Number(r[8] || 0),
      status: String(r[9] || 'OK'), suggested: Number(r[10] || 0)
    });
  }
  return res;
}

function getPendingPRs() {
  const ws = SpreadsheetApp.getActive().getSheetByName(SHEETS.PR);
  const data = ws.getDataRange().getValues();
  const res = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (r[0] && r[14] === 'รออนุมัติ') {
      res.push({
        rowIndex: i + 1, prId: r[0], dateBE: formatThaiDate(r[1]), requester: r[2],
        itemId: r[3], name: r[4], stock: Number(r[6] || 0), onOrder: Number(r[7] || 0),
        reqQty: Number(r[9] || 0), estTotal: Number(r[11] || 0), urgency: r[12], note: r[13]
      });
    }
  }
  return res;
}

function getAllPOsForPrint() {
  const ss = SpreadsheetApp.getActive();
  const ws = ss.getSheetByName(SHEETS.PO);
  const syncData = ss.getSheetByName(SHEETS.SYNC).getDataRange().getValues();
  const groupMap = {};
  for (let i = 1; i < syncData.length; i++) { if (syncData[i][0]) groupMap[syncData[i][0]] = syncData[i][1] || 'อื่นๆ'; }
  const data = ws.getDataRange().getValues();
  const res = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (!r[0]) continue;
    res.push({
      poId: r[0], orderDateBE: formatThaiDate(r[3]), vendorName: r[5] || r[4],
      group: groupMap[r[6]] || 'อื่นๆ', itemId: r[6], name: r[7],
      ordered: Number(r[8] || 0), received: Number(r[12] || 0), remaining: Number(r[13] || 0), status: r[14]
    });
  }
  return res;
}

function getOpenPOs() {
  const ws = SpreadsheetApp.getActive().getSheetByName(SHEETS.PO);
  const data = ws.getDataRange().getValues();
  const res = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    const remaining = Number(r[13] || 0);
    if (r[0] && remaining > 0) {
      res.push({
        rowIndex: i + 1, poId: r[0], prId: r[1], govPoNo: r[2],
        orderDateBE: formatThaiDate(r[3]), vendorId: r[4], vendorName: r[5],
        itemId: r[6], name: r[7], ordered: Number(r[8] || 0), received: Number(r[12] || 0),
        remaining: remaining, dueDateBE: formatThaiDate(r[11]), status: r[14]
      });
    }
  }
  return res;
}

function getQuarantineReceives() {
  const ws = SpreadsheetApp.getActive().getSheetByName(SHEETS.RCV);
  const data = ws.getDataRange().getValues();
  const res = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (r[0] && r[15] === 'Quarantine (รอผล QC)') {
      res.push({
        rowIndex: i + 1, rcvId: r[0], poId: r[1], recDateBE: formatThaiDate(r[3]),
        itemId: r[6], name: r[7], lot: r[8], expDateBE: formatThaiDate(r[9]), qty: Number(r[10] || 0)
      });
    }
  }
  return res;
}

function getCompletedPOsForEval() {
  const ss = SpreadsheetApp.getActive();
  const wsPo = ss.getSheetByName(SHEETS.PO);
  const wsEval = ss.getSheetByName(SHEETS.VENDOR);
  const wsRcv = ss.getSheetByName(SHEETS.RCV);
  const evaluatedSet = new Set(wsEval.getRange('O2:O150').getValues().flat().filter(Boolean));
  const rcvData = wsRcv.getDataRange().getValues();
  const poData = wsPo.getDataRange().getValues();

  const res = [];
  for (let i = 1; i < poData.length; i++) {
    const r = poData[i];
    if (r[0] && String(r[14]).includes('รับครบแล้ว') && !evaluatedSet.has(r[0])) {
      let lastInv = '', lastRecIso = '', onTime = true;
      const orderDt = r[3] instanceof Date ? r[3] : null;
      for (let j = 1; j < rcvData.length; j++) {
        if (rcvData[j][1] === r[0]) {
          lastInv = rcvData[j][4] || '';
          lastRecIso = formatIsoDate(rcvData[j][3]);
          if (orderDt && rcvData[j][3] instanceof Date && ((rcvData[j][3] - orderDt) / 86400000) > 14) onTime = false;
        }
      }
      res.push({
        poId: r[0], vendorId: r[4], vendorName: r[5], itemId: r[6], name: r[7],
        orderDateIso: formatIsoDate(r[3]), recDateIso: lastRecIso, invoiceNo: lastInv, onTime14Days: onTime
      });
    }
  }
  return res;
}

function getEvaluatedListForPrint() {
  const ws = SpreadsheetApp.getActive().getSheetByName(SHEETS.VENDOR);
  const vRows = ws.getRange('A2:G100').getValues();
  const vMap = {};
  vRows.forEach(v => { if (v[0]) vMap[v[0]] = { name: v[1], addr: v[2], tel: v[3], rep: v[4], repTel: v[5], type: v[6] }; });

  const evalRows = ws.getRange('N2:AM150').getValues();
  const res = [];
  evalRows.forEach(e => {
    if (!e[0]) return;
    const vInfo = vMap[e[2]] || {};
    res.push({
      evalId: e[0], poId: e[1], vendorId: e[2],
      vendorName: vInfo.name || e[2], vendorAddr: vInfo.addr || '-', vendorTel: vInfo.tel || '-',
      vendorRep: vInfo.rep || '-', vendorRepTel: vInfo.repTel || '-', vendorType: vInfo.type || 'ตัวแทนจำหน่าย',
      invoiceNo: e[3] || '-', orderDateBE: formatThaiDate(e[4]), recDateBE: formatThaiDate(e[5]),
      criteria: e.slice(6, 20), passCount: e[20], failCount: e[21],
      pct: (Number(e[22] || 0) * 100).toFixed(2), result: e[23],
      evaluator: e[24] || 'นางสาวมาริณี วัยอุดานนท์', evalDateBE: formatThaiLongDate(e[25])
    });
  });
  return res;
}

// ============================================================================
// ACTIONS
// ============================================================================

function submitPRs(items, requester, urgency, note) {
  if (!items || items.length === 0) throw new Error('กรุณาเลือกอย่างน้อย 1 รายการ');
  const ws = SpreadsheetApp.getActive().getSheetByName(SHEETS.PR);
  const nextRow = getNextEmptyRow(ws, 1);
  const now = new Date();
  const prNo = generateNextId(ws, 1, 'PR-2570-');

  items.forEach((it, idx) => {
    const r = nextRow + idx;
    const qty = Number(it.qty);
    if (qty <= 0) throw new Error('จำนวนเสนอซื้อต้องมากกว่า 0');
    ws.getRange(r, 1, 1, 4).setValues([[prNo, now, requester || getCurrentUser(), it.itemId]]);
    ws.getRange(r, 10).setValue(qty);
    ws.getRange(r, 13, 1, 3).setValues([[urgency || 'ปกติ', note || '', 'รออนุมัติ']]);
    logAudit('CREATE_PR', SHEETS.PR, prNo, `${it.itemId} จำนวนเสนอซื้อ=${qty}`);
  });
  return `บันทึกใบขอซื้อ ${prNo} จำนวน ${items.length} รายการเรียบร้อยแล้ว`;
}

function approvePR(rowIndex, decision, approvedQty, approverName, comment, govPoNo, dueDateStr) {
  const ss = SpreadsheetApp.getActive();
  const wsPr = ss.getSheetByName(SHEETS.PR);
  const rowVals = wsPr.getRange(rowIndex, 1, 1, 20).getValues()[0];
  if (rowVals[14] !== 'รออนุมัติ') throw new Error('รายการนี้ถูกดำเนินการไปแล้ว ไม่สามารถแก้ซ้ำได้');

  const now = new Date();
  const finalQty = Number(approvedQty || rowVals[9]);
  if (decision === 'อนุมัติ' && finalQty <= 0) throw new Error('จำนวนที่อนุมัติต้องมากกว่า 0');

  wsPr.getRange(rowIndex, 15, 1, 5).setValues([[decision, finalQty, approverName || getCurrentUser(), now, comment || '']]);

  let poId = '';
  if (decision === 'อนุมัติ') {
    const wsPo = ss.getSheetByName(SHEETS.PO);
    const poRow = getNextEmptyRow(wsPo, 1);
    poId = generateNextId(wsPo, 1, 'PO-2570-');
    const itemId = rowVals[3];
    const unitPrice = Number(rowVals[10] || 0);
    const vendorId = findVendorIdByItem(itemId) || 'V-001';
    const dueDate = dueDateStr ? new Date(dueDateStr) : new Date(now.getTime() + 14 * 86400000);

    wsPo.getRange(poRow, 1, 1, 5).setValues([[poId, rowVals[0], govPoNo || '-', now, vendorId]]);
    wsPo.getRange(poRow, 7).setValue(itemId);
    wsPo.getRange(poRow, 9, 1, 2).setValues([[finalQty, unitPrice]]);
    wsPo.getRange(poRow, 12).setValue(dueDate);
    wsPo.getRange(poRow, 16).setValue(rowVals[2]);
    wsPr.getRange(rowIndex, 20).setValue(poId);
    logAudit('APPROVE_PR_CREATE_PO', SHEETS.PO, poId, `อนุมัติ ${rowVals[0]} (${itemId} x ${finalQty})`);
  } else {
    logAudit('REJECT_PR', SHEETS.PR, rowVals[0], `${decision}: ${comment}`);
  }
  try { wsPr.getRange(rowIndex, 1, 1, 20).protect().setDescription(`Locked ${rowVals[0]}`); } catch (e) {}
  return decision === 'อนุมัติ' ? `อนุมัติเรียบร้อย ออกเลข ${poId} แล้ว` : `บันทึกสถานะ ${decision} เรียบร้อย`;
}

function submitReceiving(payload) {
  const ss = SpreadsheetApp.getActive();
  const wsPo = ss.getSheetByName(SHEETS.PO);
  const wsRcv = ss.getSheetByName(SHEETS.RCV);
  const poRow = wsPo.getRange(payload.poRowIndex, 1, 1, 16).getValues()[0];
  const remaining = Number(poRow[13] || 0);
  const qty = Number(payload.qty);

  if (qty <= 0 || qty > remaining) throw new Error(`จำนวนรับ (${qty}) เกินยอดค้างรับใน PO (${remaining})`);
  const expDate = payload.expDate ? new Date(payload.expDate) : null;
  if (expDate && expDate.getFullYear() > 2050) throw new Error('กรุณาเลือกวันหมดอายุเป็นปี ค.ศ. ในปฏิทิน (ระบบจะแปลงเป็น พ.ศ. ในรายงานให้เอง)');

  const rcvRow = getNextEmptyRow(wsRcv, 1);
  const rcvId = generateNextId(wsRcv, 1, 'RCV-2570-');
  const recDate = payload.recDate ? new Date(payload.recDate) : new Date();
  const batchCount = countReceivesForPO(wsRcv, poRow[0]) + 1;

  wsRcv.getRange(rcvRow, 1, 1, 5).setValues([[rcvId, poRow[0], batchCount, recDate, payload.invoiceNo || '-']]);
  wsRcv.getRange(rcvRow, 7).setValue(poRow[6]);
  wsRcv.getRange(rcvRow, 9, 1, 10).setValues([[
    payload.lotNo, expDate || '', qty, payload.packCond || 'ผ่าน', payload.temp || '',
    payload.coa || 'ครบ', payload.qcStatus || 'ไม่ต้องทำ', payload.releaseStatus || 'พร้อมใช้',
    payload.receiver || getCurrentUser(), payload.note || ''
  ]]);

  let postedMsg = '';
  if (payload.releaseStatus === 'พร้อมใช้') {
    postedMsg = postToMainStockFile(poRow, rcvId, recDate, payload.lotNo, expDate, qty, payload.receiver);
  }
  logAudit('RECEIVE_GOODS', SHEETS.RCV, rcvId, `${poRow[0]} | Lot:${payload.lotNo} | รับ:${qty} | ${payload.releaseStatus}`);
  return `บันทึกตรวจรับ ${rcvId} (ครั้งที่ ${batchCount}) จำนวน ${qty} เรียบร้อย ${postedMsg}`;
}

function releaseFromQuarantine(rowIndex, qcPass, approver) {
  const wsRcv = SpreadsheetApp.getActive().getSheetByName(SHEETS.RCV);
  const r = wsRcv.getRange(rowIndex, 1, 1, 18).getValues()[0];
  if (r[15] !== 'Quarantine (รอผล QC)') throw new Error('รายการนี้ไม่อยู่ในสถานะ Quarantine');

  const newStatus = qcPass ? 'พร้อมใช้' : 'ปฏิเสธรับ';
  wsRcv.getRange(rowIndex, 15, 1, 2).setValues([[qcPass ? 'ผ่าน' : 'ไม่ผ่าน', newStatus]]);
  let postedMsg = '';
  if (qcPass) {
    const poRow = findPoRowById(r[1]);
    postedMsg = postToMainStockFile(poRow, r[0], r[3], r[8], r[9], Number(r[10]), approver || getCurrentUser());
  }
  logAudit('QC_RELEASE', SHEETS.RCV, r[0], `QC=${qcPass ? 'ผ่าน' : 'ไม่ผ่าน'} -> ${newStatus}`);
  return `อัปเดต ${r[0]} เป็น ${newStatus} เรียบร้อย ${postedMsg}`;
}

function submitFLab91(payload) {
  const ws = SpreadsheetApp.getActive().getSheetByName(SHEETS.VENDOR);
  const nextRow = getNextEmptyRow(ws, 14);
  const evalId = generateNextId(ws, 14, 'EV-2570-');
  const rowArr = [
    evalId, payload.poId, payload.vendorId, payload.invoiceNo || '-',
    payload.orderDate ? new Date(payload.orderDate) : '',
    payload.recDate ? new Date(payload.recDate) : ''
  ].concat(payload.criteria);
  ws.getRange(nextRow, 14, 1, 20).setValues([rowArr]);
  ws.getRange(nextRow, 38, 1, 2).setValues([[payload.evaluator || 'นางสาวมาริณี วัยอุดานนท์', new Date()]]);
  logAudit('VENDOR_EVAL_FLAB91', SHEETS.VENDOR, evalId, `PO:${payload.poId} Vendor:${payload.vendorId}`);
  return `บันทึกแบบฟอร์ม F-LAB-91 (${evalId}) เรียบร้อยแล้ว`;
}

function checkOverduePOs() {
  const openPOs = getOpenPOs().filter(p => String(p.status).includes('เลยกำหนด'));
  const ui = SpreadsheetApp.getUi();
  if (openPOs.length === 0) ui.alert('✅ ไม่มีรายการ PO ที่เลยกำหนดส่งมอบครับ');
  else ui.alert(`⚠️ พบ PO เลยกำหนดส่ง ${openPOs.length} รายการ:\n\n` + openPOs.map(p => `• ${p.poId}: ${p.name} (ค้าง ${p.remaining}) กำหนดส่ง ${p.dueDateBE}`).join('\n'));
}

// ============================================================================
// AUTO-POST TO MAIN STOCK FILE (ไฟล์ที่ 1) + HELPERS
// ============================================================================

function postToMainStockFile(poRow, rcvId, recDate, lotNo, expDate, qty, receiver) {
  try {
    const cfg = getMainFileConfig();
    const mainSs = SpreadsheetApp.openById(cfg.mainId);
    const wsRec = mainSs.getSheetByName(cfg.recSheetName);
    const r = getNextEmptyRow(wsRec, 5); // col E = ชื่อวัสดุ
    const unitPrice = poRow ? Number(poRow[9] || 0) : 0;
    const vendorName = poRow ? poRow[5] : '';
    const itemName = poRow ? poRow[7] : '';
    const poId = poRow ? poRow[0] : '';

    // Write matching original 'รับ' columns: B=ปีงบ, C=วันรับ, D=ลำดับ, E=ชื่อวัสดุ, F=รับเข้า, G=Lot, H=Exp, I=ราคา, J=บริษัท, K=ผู้รับ, L=หมายเหตุ
    wsRec.getRange(r, 2, 1, 11).setValues([[
      2570, recDate, r - 1, itemName, qty, lotNo, expDate || '',
      unitPrice * qty, vendorName, receiver || getCurrentUser(), `รับจาก ${poId} (${rcvId})`
    ]]);
    return '(ส่งยอดเข้าไฟล์คลังหลักอัตโนมัติแล้ว ✅)';
  } catch (e) {
    return `(หมายเหตุ: ยังไม่ได้ส่งเข้าไฟล์คลังหลักอัตโนมัติ: ${e.message})`;
  }
}

function findVendorIdByItem(itemId) {
  const ss = SpreadsheetApp.getActive();
  const syncData = ss.getSheetByName(SHEETS.SYNC).getDataRange().getValues();
  let vendorName = '';
  for (let i = 1; i < syncData.length; i++) {
    if (syncData[i][0] === itemId) { vendorName = String(syncData[i][12] || '').trim(); break; }
  }
  if (!vendorName) return '';
  const vData = ss.getSheetByName(SHEETS.VENDOR).getRange('A2:B100').getValues();
  for (let i = 0; i < vData.length; i++) {
    if (String(vData[i][1] || '').trim() === vendorName) return vData[i][0];
  }
  return '';
}

function findPoRowById(poId) {
  const data = SpreadsheetApp.getActive().getSheetByName(SHEETS.PO).getDataRange().getValues();
  for (let i = 1; i < data.length; i++) { if (data[i][0] === poId) return data[i]; }
  return null;
}

function countReceivesForPO(wsRcv, poId) {
  const vals = wsRcv.getRange('B2:B' + Math.max(2, wsRcv.getLastRow())).getValues();
  return vals.filter(r => r[0] === poId).length;
}

function getNextEmptyRow(ws, col) {
  const vals = ws.getRange(1, col, Math.max(1, ws.getLastRow() + 1), 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) { if (vals[i][0] !== '') return i + 2; }
  return 2;
}

function generateNextId(ws, col, prefix) {
  const vals = ws.getRange(1, col, Math.max(1, ws.getLastRow()), 1).getValues().flat();
  let maxNum = 0;
  vals.forEach(v => {
    const s = String(v);
    if (s.startsWith(prefix)) {
      const n = parseInt(s.replace(prefix, ''), 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  });
  return prefix + String(maxNum + 1).padStart(3, '0');
}

function logAudit(action, sheetName, recordId, detail) {
  const ws = SpreadsheetApp.getActive().getSheetByName(SHEETS.AUDIT);
  const r = getNextEmptyRow(ws, 1);
  ws.getRange(r, 1, 1, 7).setValues([[generateNextId(ws, 1, 'LOG-'), new Date(), getCurrentUser(), action, sheetName, recordId, detail]]);
}

function getCurrentUser() {
  try { return Session.getActiveUser().getEmail() || 'LabUser'; } catch (e) { return 'LabUser'; }
}

function formatIsoDate(d) {
  if (!d) return '';
  if (d instanceof Date) return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(d);
}

// แปลงวันที่เป็น พ.ศ. แบบสั้น: 27/11/2569
function formatThaiDate(d) {
  if (!d) return '-';
  const dt = (d instanceof Date) ? d : new Date(d);
  if (isNaN(dt.getTime())) return String(d);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear() + 543;
  return `${dd}/${mm}/${yyyy}`;
}

// แปลงวันที่เป็น พ.ศ. แบบเต็ม: 27 พฤศจิกายน พ.ศ. 2569
function formatThaiLongDate(d) {
  if (!d) return '-';
  const dt = (d instanceof Date) ? d : new Date(d);
  if (isNaN(dt.getTime())) return String(d);
  const months = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  return `${dt.getDate()} ${months[dt.getMonth()]} พ.ศ. ${dt.getFullYear() + 543}`;
}

// ============================================================================
// PR HELPER (สำหรับ Google Sheets Dialog - ไม่ซ้ำกับ WebApp Code.gs)
// ============================================================================
function createPR(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    return { status: 'error', message: 'ระบบกำลังประมวลผลรายการอื่นอยู่ กรุณาลองใหม่อีกครั้ง' };
  }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const prSheet = ss.getSheetByName(SHEETS.PR);
    const stockSheet = ss.getSheetByName(SHEETS.SYNC);
    const logSheet = ss.getSheetByName(SHEETS.AUDIT);
    if (!prSheet) throw new Error('ไม่พบชีต 01_เสนอซื้อ_PR');

    const stockMap = {};
    if (stockSheet) {
      const stockData = stockSheet.getDataRange().getValues();
      for (let i = 1; i < stockData.length; i++) {
        const itemId = String(stockData[i][0]).trim();
        if (itemId) {
          stockMap[itemId] = {
            name: stockData[i][2] || '',
            spec: stockData[i][3] || '',
            currentStock: Number(stockData[i][4]) || 0,
            pendingPo: Number(stockData[i][7]) || 0,
            suggestedQty: Number(stockData[i][10]) || 0,
            unitPrice: Number(stockData[i][11]) || 0
          };
        }
      }
    }

    const prId = generateNextId(prSheet, 1, 'PR-2570-');
    const now = new Date();
    const reqDate = payload.date ? String(payload.date) : Utilities.formatDate(now, 'Asia/Bangkok', 'dd/MM/yyyy');
    const requester = payload.requester || 'ผู้รับผิดชอบคลัง';
    const items = payload.items || [];
    if (items.length === 0) return { status: 'error', message: 'ไม่มีรายการสินค้าที่ต้องการเสนอซื้อ' };

    const rowsToInsert = items.map(item => {
      const itemId = String(item.itemId || item.id || '').trim();
      const master = stockMap[itemId] || {};
      const itemName = item.name || master.name || '';
      const spec = item.spec || master.spec || '';
      const currentStock = item.currentStock !== undefined ? Number(item.currentStock) : (master.currentStock || 0);
      const pendingPo = item.pendingPo !== undefined ? Number(item.pendingPo) : (master.pendingPo || 0);
      const suggestedQty = item.suggestedQty !== undefined ? Number(item.suggestedQty) : (master.suggestedQty || 0);
      const requestQty = Number(item.qty || item.requestQty || 1);
      const unitPrice = item.unitPrice !== undefined ? Number(item.unitPrice) : (master.unitPrice || 0);
      const estTotal = requestQty * unitPrice;
      const urgency = item.urgency || payload.urgency || 'ปกติ';
      const note = item.note || payload.note || '';
      return [prId, reqDate, requester, itemId, itemName, spec, currentStock, pendingPo, suggestedQty, requestQty, unitPrice, estTotal, urgency, note, 'รออนุมัติ', '', '', '', '', ''];
    });

    const targetRow = getNextEmptyRow(prSheet, 1);
    prSheet.getRange(targetRow, 1, rowsToInsert.length, 20).setValues(rowsToInsert);

    if (logSheet) {
      const logTargetRow = getNextEmptyRow(logSheet, 1);
      const logId = 'LOG-' + String(logTargetRow - 1).padStart(4, '0');
      logSheet.getRange(logTargetRow, 1, 1, 7).setValues([[
        logId, Utilities.formatDate(now, 'Asia/Bangkok', 'dd/MM/yyyy HH:mm'), requester, 'CREATE_PR', SHEETS.PR, prId,
        JSON.stringify({ prId: prId, date: reqDate, requester: requester, itemCount: items.length })
      ]]);
    }

    if (typeof sendNotify_ === 'function') {
      const prLines = rowsToInsert.map((r, idx) => `${idx + 1}. ${r[4] || r[3]} (x${r[9]})`);
      sendNotify_(ss, `📋 ขอซื้อ ${prId}`, `ผู้ขอ: ${requester}`, {
        headerBg: '#1D4ED8', accentColor: '#1D4ED8', badgeBg: '#DBEAFE', badgeText: 'รออนุมัติ',
        title: `📋 ขอซื้อ ${prId}`, subtitle: `ผู้ขอ: ${requester}`,
        rows: [
          { label: 'จำนวน', value: `${rowsToInsert.length} รายการ`, bold: true },
          { label: 'รายการ', value: prLines.slice(0, 2).join('\n') + (prLines.length > 2 ? `\n...และอื่นๆ อีก ${prLines.length - 2} รายการ` : '') },
          { label: 'สถานะ', value: 'รออนุมัติ', bold: true, color: '#1D4ED8' }
        ],
        buttonLabel: 'เปิดอนุมัติใบขอซื้อ (PR)'
      });
    }
    return { status: 'success', message: 'บันทึกใบเสนอซื้อสำเร็จ', prId: prId, rowInserted: targetRow, totalItems: rowsToInsert.length };
  } catch (err) {
    return { status: 'error', message: err.toString() };
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function getPRHistory() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const prSheet = ss.getSheetByName(SHEETS.PR);
  if (!prSheet || prSheet.getLastRow() < 2) return { status: 'success', data: [] };
  const values = prSheet.getRange(2, 1, prSheet.getLastRow() - 1, 20).getValues();
  const historyList = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const prId = String(row[0]).trim();
    if (!prId) continue;
    historyList.push({
      rowNumber: i + 2, prId: prId, date: formatThaiDate(row[1]), requester: String(row[2] || ''),
      itemId: String(row[3] || ''), itemName: String(row[4] || ''), spec: String(row[5] || ''),
      currentStock: Number(row[6]) || 0, pendingPo: Number(row[7]) || 0, suggestedQty: Number(row[8]) || 0,
      requestQty: Number(row[9]) || 0, unitPrice: Number(row[10]) || 0, estTotal: Number(row[11]) || 0,
      urgency: String(row[12] || 'ปกติ'), note: String(row[13] || ''), status: String(row[14] || 'รออนุมัติ'),
      approvedQty: row[15] !== '' ? Number(row[15]) : null, approver: String(row[16] || ''),
      approvedDate: formatThaiDate(row[17]), headComment: String(row[18] || ''), poNumber: String(row[19] || '')
    });
  }
  historyList.reverse();
  return { status: 'success', count: historyList.length, data: historyList };
}

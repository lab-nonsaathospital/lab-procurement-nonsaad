/**
 * Google Apps Script Web App API (V3.1 - Enterprise/National-Scale Hardened)
 * - LockService.getScriptLock() ป้องกันเลขชนกันเมื่อใช้งานพร้อมกันหลายเครื่อง
 * - 07_Users sync แชร์รายชื่อผู้ใช้และ PIN ระหว่างเครื่องหัวหน้า & ผู้รับผิดชอบ
 * - Auto-Post กลับไปยังไฟล์คลังหลัก (ชีต 'รับ') เมื่อตรวจรับพร้อมใช้ / ผ่าน QC
 * - รองรับ Force Close PO, ของแถม (Freebie), QC Comparison Note, และ Drive CoA Link
 */

function getDefaultUsers_() {
  return [
    ['U-01', 'นางสาวศิริพร ไพรเขต', 'นักเทคนิคการแพทย์ปฏิบัติการ (ผู้รับผิดชอบคลัง)', 'staff', '1111'],
    ['U-02', 'นางสาวมาริณี วัชรสุตานนท์', 'นักเทคนิคการแพทย์ชำนาญการ (หัวหน้ากลุ่มงานเทคนิคการแพทย์)', 'head', '1234'],
    ['U-00', 'ผู้ดูแลระบบ (Admin)', 'System Administrator (ผู้ดูแลระบบ)', 'admin', '9999']
  ];
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActive();
    const tokenErr = checkSecret(ss, e && e.parameter && e.parameter.secret);
    if (tokenErr) return jsonOut({ ok: false, error: tokenErr });

    const cache = CacheService.getScriptCache();
    const force = e && e.parameter && e.parameter.forceSync === '1';
    if (!force) {
      const cachedB64 = cache.get('full_doget_gz');
      if (cachedB64) {
        try {
          const rawJson = Utilities.gunzip(Utilities.newBlob(Utilities.base64Decode(cachedB64), 'application/x-gzip')).getDataAsString();
          return ContentService.createTextOutput(rawJson).setMimeType(ContentService.MimeType.JSON);
        } catch (ge) {}
      }
    } else {
      cache.remove('full_doget_gz');
    }

    ensureUsersSheet(ss);
    syncFromMainFileNow(ss, force);
    const allItems = readSyncItems(ss, true);
    const appCfg = readAppSettings_(ss);
    const res = {
      ok: true,
      items: allItems,
      users: readUsers(ss),
      vendors: readVendors(ss),
      prs: readPRs(ss, allItems),
      pos: readPOs(ss, allItems),
      receives: readReceives(ss),
      evals: readEvals(ss),
      logs: readLogs(ss),
      geminiKey: appCfg.geminiKey,
      notifyCfg: { hasLineCfg: Boolean(appCfg.lineToken && appCfg.lineToId), lineToId: appCfg.lineToId }
    };
    const jsonStr = JSON.stringify(res);
    try {
      const gzB64 = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(jsonStr, 'application/json')).getBytes());
      if (gzB64.length < 95000) cache.put('full_doget_gz', gzB64, 120);
    } catch (ce) {}
    return ContentService.createTextOutput(jsonStr).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return jsonOut({ ok: false, error: err.message });
  }
}

function syncFromMainFileNow(ss, force) {
  try {
    const cache = CacheService.getScriptCache();
    if (!force && cache.get('last_sync_main')) return;

    const wsCfg = ss.getSheetByName('99_ตั้งค่า_เชื่อมไฟล์คลัง');
    if (!wsCfg) return;
    const mainId = String(wsCfg.getRange('B2').getValue() || '').trim();
    const stockSheetName = String(wsCfg.getRange('B3').getValue() || 'คงคลัง').trim();
    if (!mainId) return;

    const mainSs = SpreadsheetApp.openById(mainId);
    const wsMain = mainSs.getSheetByName(stockSheetName);
    if (!wsMain) return;

    const mainData = wsMain.getDataRange().getValues();
    if (mainData.length < 4) return;

    const headers = mainData[2].map(h => String(h || '').trim());
    const findCol = (names, def) => {
      const idx = headers.findIndex(h => names.some(n => h === n || h.toLowerCase() === n.toLowerCase()));
      return idx !== -1 ? idx : def;
    };
    const grpCol = findCol(['กลุ่มงาน'], 0);
    const nameCol = findCol(['ชื่อน้ำยา', 'ชื่อวัสดุ'], 1);
    const stockCol = findCol(['คงเหลือ'], 8);
    const minCol = findCol(['Min'], 10);
    const maxCol = findCol(['MAX'], 11);

    const mainMap = {};
    for (let r = 3; r < mainData.length; r++) {
      const grp = String(mainData[r][grpCol] || '').trim();
      const nm = String(mainData[r][nameCol] || '').trim().replace(/\s+/g, ' ');
      if (!grp || !nm) continue;
      mainMap[nm] = [Number(mainData[r][stockCol] || 0), Number(mainData[r][minCol] || 0), Number(mainData[r][maxCol] || 0)];
    }

    const wsSync = ss.getSheetByName('06_ฐานข้อมูลวัสดุ_Sync');
    const syncData = wsSync.getDataRange().getValues();
    if (syncData.length > 1) {
      const updatedEfg = [];
      let changed = false;
      for (let i = 1; i < syncData.length; i++) {
        const nm = String(syncData[i][2] || '').trim().replace(/\s+/g, ' ');
        const cur = [Number(syncData[i][4] || 0), Number(syncData[i][5] || 0), Number(syncData[i][6] || 0)];
        if (nm && mainMap[nm]) {
          const m = mainMap[nm];
          if (m[0] !== cur[0] || m[1] !== cur[1] || m[2] !== cur[2]) changed = true;
          updatedEfg.push(m);
        } else {
          updatedEfg.push(cur);
        }
      }
      if (changed) {
        wsSync.getRange(2, 5, updatedEfg.length, 3).setValues(updatedEfg);
      }
    }
    cache.put('last_sync_main', '1', 120);
  } catch (e) {
    Logger.log('syncFromMainFileNow skipped: ' + e.message);
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const body = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActive();
    const tokenErr = checkSecret(ss, body.secret);
    if (tokenErr) return jsonOut({ ok: false, error: tokenErr });

    ensureUsersSheet(ss);
    const action = body.action;
    const p = body.payload || {};
    const actor = body.actor || 'WebApp';

    if (action === 'login') {
      const wsU = ensureUsersSheet(ss);
      const uData = wsU.getDataRange().getValues();
      for (let i = 1; i < uData.length; i++) {
        if (String(uData[i][0]) === String(p.userId) || String(uData[i][1]) === String(p.name)) {
          const storedPin = String(uData[i][4] || '');
          if (!verifyPin_(storedPin, p.pin)) {
            return jsonOut({ ok: false, error: 'PIN_INVALID' });
          }
          if (!storedPin.startsWith('sha256:')) {
            wsU.getRange(i + 1, 5).setValue(hashPin_(p.pin));
            try { CacheService.getScriptCache().remove('full_doget_gz'); } catch (ce) {}
          }
          return jsonOut({
            ok: true,
            user: { id: String(uData[i][0]), name: String(uData[i][1]), position: String(uData[i][2] || ''), role: String(uData[i][3] || 'staff') }
          });
        }
      }
      return jsonOut({ ok: false, error: 'ไม่พบบัญชีผู้ใช้' });
    }
    else if (action === 'changePin') {
      const wsU = ensureUsersSheet(ss);
      const uData = wsU.getDataRange().getValues();
      for (let i = 1; i < uData.length; i++) {
        if (String(uData[i][0]) === String(p.userId) || String(uData[i][1]) === String(p.name)) {
          if (!verifyPin_(String(uData[i][4] || ''), p.oldPin)) {
            return jsonOut({ ok: false, error: 'รหัส PIN เดิมไม่ถูกต้อง' });
          }
          wsU.getRange(i + 1, 5).setValue(hashPin_(p.newPin));
          writeAudit(ss, actor, 'CHANGE_PIN', '07_Users', String(uData[i][0]), 'เปลี่ยนรหัส PIN ของตนเอง');
          try { CacheService.getScriptCache().remove('full_doget_gz'); } catch (ce) {}
          return jsonOut({ ok: true });
        }
      }
      return jsonOut({ ok: false, error: 'ไม่พบบัญชีผู้ใช้' });
    }
    else if (action === 'createPR' && p.items) {
      const ws = ss.getSheetByName('01_เสนอซื้อ_PR');
      const now = new Date();
      p.items.forEach(it => {
        const r = getNextRow(ws, 1);
        ws.getRange(r, 1, 1, 4).setValues([[p.prId, now, p.requester, it.itemId]]);
        ws.getRange(r, 10).setValue(Number(it.qty));
        ws.getRange(r, 15).setValue('รออนุมัติ');
      });
      writeAudit(ss, actor, 'CREATE_PR', '01_เสนอซื้อ_PR', p.prId, `${p.items.length} รายการ`);
      const nmMap = getItemNameMap_(ss);
      const prLines = p.items.map((it, idx) => `${idx + 1}. ${it.name || nmMap[it.itemId] || it.itemId} (x${it.qty})`);
      sendNotify_(ss, `📋 ขอซื้อ ${p.prId} (รอหัวหน้าอนุมัติ)`, `ผู้ขอ: ${p.requester}\nรายการ (${p.items.length} รายการ):\n${formatItemSummary_(prLines, 2)}\nสถานะ: รอหัวหน้าอนุมัติ`, {
        headerBg: '#1D4ED8', accentColor: '#1D4ED8', badgeBg: '#DBEAFE', badgeText: 'รออนุมัติ',
        title: `📋 ขอซื้อ ${p.prId}`, subtitle: `ผู้ขอ: ${p.requester}`,
        rows: [
          { label: 'จำนวน', value: `${p.items.length} รายการ`, bold: true },
          { label: 'รายการ', value: formatItemSummary_(prLines, 2) },
          { label: 'สถานะ', value: 'รอหัวหน้าอนุมัติ', bold: true, color: '#1D4ED8' }
        ],
        buttonLabel: 'เปิดอนุมัติใบขอซื้อ (PR)'
      });
    }
    else if (action === 'approvePR') {
      const wsPr = ss.getSheetByName('01_เสนอซื้อ_PR');
      const wsPo = ss.getSheetByName('02_ติดตาม_PO');
      const prData = wsPr.getDataRange().getValues();
      const now = new Date();
      for (let i = 1; i < prData.length; i++) {
        if (prData[i][0] === p.prId && prData[i][14] === 'รออนุมัติ') {
          const itemId = prData[i][3];
          const qty = (p.qtyMap && p.qtyMap[itemId] !== undefined) ? Number(p.qtyMap[itemId]) : Number(prData[i][9]);
          const dec = qty > 0 ? 'อนุมัติ' : 'ไม่อนุมัติ';
          wsPr.getRange(i + 1, 15, 1, 4).setValues([[dec, qty, p.approver, now]]);
          if (p.poMap && p.poMap[itemId]) wsPr.getRange(i + 1, 20).setValue(p.poMap[itemId]);
        }
      }
      if (p.createdPOs) {
        p.createdPOs.forEach(po => {
          const r = getNextRow(wsPo, 1);
          wsPo.getRange(r, 1, 1, 5).setValues([[po.poId, p.prId, '-', now, po.vendorId || 'V-001']]);
          wsPo.getRange(r, 7).setValue(po.itemId);
          wsPo.getRange(r, 9, 1, 2).setValues([[po.ordered, po.unitPrice || 0]]);
          wsPo.getRange(r, 12).setValue(po.dueDate ? new Date(po.dueDate) : now);
          wsPo.getRange(r, 16).setValue(po.requester || actor);
        });
      }
      writeAudit(ss, actor, 'APPROVE_PR', '01_เสนอซื้อ_PR', p.prId, `อนุมัติโดย ${p.approver}`);
      const nmMap = getItemNameMap_(ss);
      const poArr = p.createdPOs || [];
      const poLines = poArr.map((po, idx) => `${idx + 1}. ${po.poId}: ${po.name || nmMap[po.itemId] || po.itemId} (x${po.ordered})`);
      const appShort = String(p.approver || '').split(' (')[0];
      sendNotify_(ss, `✅ อนุมัติ ${p.prId} (รอรับของ)`, `ผู้อนุมัติ: ${appShort}${poLines.length ? `\nรายการ (${poLines.length} รายการ):\n` + formatItemSummary_(poLines, 2) : ''}\nสถานะ: รอรับของ`, {
        headerBg: '#047857', accentColor: '#047857', badgeBg: '#D1FAE5', badgeText: 'อนุมัติแล้ว',
        title: `✅ อนุมัติ ${p.prId}`, subtitle: `ผู้อนุมัติ: ${appShort}`,
        rows: [
          { label: 'รายการที่สั่ง', value: poLines.length ? formatItemSummary_(poLines, 2) : 'อัปเดตสถานะแล้ว' },
          { label: 'สถานะ', value: 'รอรับของเข้าคลัง', bold: true, color: '#047857' }
        ],
        buttonLabel: 'เปิดติดตามใบสั่งซื้อ (PO)'
      });
    }
    else if (action === 'rejectPR') {
      const wsPr = ss.getSheetByName('01_เสนอซื้อ_PR');
      const prData = wsPr.getDataRange().getValues();
      for (let i = 1; i < prData.length; i++) {
        if (prData[i][0] === p.prId && prData[i][14] === 'รออนุมัติ') {
          wsPr.getRange(i + 1, 15).setValue('ไม่อนุมัติ');
          wsPr.getRange(i + 1, 17, 1, 2).setValues([[p.approver, new Date()]]);
        }
      }
      writeAudit(ss, actor, 'REJECT_PR', '01_เสนอซื้อ_PR', p.prId, `ไม่อนุมัติโดย ${p.approver}`);
      const appShort = String(p.approver || '').split(' (')[0];
      sendNotify_(ss, `❌ ไม่อนุมัติ ${p.prId}`, `ผู้พิจารณา: ${appShort}\nสถานะ: ยกเลิกรายการขอซื้อ`, {
        headerBg: '#B91C1C', accentColor: '#B91C1C', badgeBg: '#FEE2E2', badgeText: 'ไม่อนุมัติ',
        title: `❌ ไม่อนุมัติ ${p.prId}`, subtitle: `ผู้พิจารณา: ${appShort}`,
        rows: [{ label: 'สถานะ', value: 'ยกเลิกรายการขอซื้อ', bold: true, color: '#B91C1C' }],
        buttonLabel: 'เปิดดูรายการ'
      });
    }
    else if (action === 'forceClosePO') {
      const wsPo = ss.getSheetByName('02_ติดตาม_PO');
      const data = wsPo.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] === p.poId && data[i][6] === p.itemId) {
          // Set ordered = received so Remaining = 0 and status updates cleanly, log reason
          const rec = Number(data[i][12] || 0);
          wsPo.getRange(i + 1, 9).setValue(rec);
          wsPo.getRange(i + 1, 15).setValue('ปิดยอดแล้ว');
        }
      }
      writeAudit(ss, actor, 'FORCE_CLOSE_PO', '02_ติดตาม_PO', p.poId, `${p.itemId} เหตุผล: ${p.reason || '-'}`);
    }
    else if (action === 'receive') {
      const ws = ss.getSheetByName('03_ตรวจรับ_Partial');
      const r = getNextRow(ws, 1);
      const note = [p.isFreebie ? '[ของแถม]' : '', p.docLink ? `CoA:${p.docLink}` : '', p.note || ''].filter(Boolean).join(' ');
      ws.getRange(r, 1, 1, 5).setValues([[p.rcvId, p.poId, p.batchNo || 1, new Date(p.recDate), p.invoiceNo || '-']]);
      ws.getRange(r, 7).setValue(p.itemId);
      ws.getRange(r, 9, 1, 10).setValues([[
        p.lot, p.expDate ? new Date(p.expDate) : '', Number(p.qty),
        p.packCond || 'ผ่าน', p.temp || '', p.coa || 'ครบ',
        p.releaseStatus === 'Quarantine (รอผล QC)' ? 'รอทำ QC' : 'ไม่ต้องทำ',
        p.releaseStatus, actor, note
      ]]);
      if (p.releaseStatus === 'พร้อมใช้') {
        postToMainStockFile(ss, p.poId, p.rcvId, p.recDate, p.itemId, p.name, p.lot, p.expDate, p.qty, p.isFreebie ? 0 : null, actor);
      }
      if (p.vendorInfo) upsertVendorInfo_(ss, p.vendorInfo);
      writeAudit(ss, actor, 'RECEIVE', '03_ตรวจรับ_Partial', p.rcvId, `${p.poId} รับ ${p.qty} (${p.releaseStatus})`);
      const nmMap = getItemNameMap_(ss);
      const itemTitle = p.name || nmMap[p.itemId] || p.itemId;
      const actShort = String(actor || '').split(' (')[0];
      const isQ = String(p.releaseStatus || '').indexOf('Quarantine') !== -1;
      sendNotify_(ss, `📦 ตรวจรับ ${p.rcvId} (${p.poId})`, `ผู้รับ: ${actShort} | บิล: ${p.invoiceNo || '-'}\n${itemTitle} (x${p.qty}) | Lot: ${p.lot || '-'}\nสถานะ: ${p.releaseStatus} (รอประเมิน F-LAB-91)`, {
        headerBg: isQ ? '#6D28D9' : '#0F766E', accentColor: isQ ? '#6D28D9' : '#0F766E',
        badgeBg: isQ ? '#EDE9FE' : '#CCFBF1', badgeText: isQ ? 'รอผล QC' : 'พร้อมใช้',
        title: `📦 ตรวจรับ ${p.rcvId}`, subtitle: `อ้างอิง ${p.poId} | ผู้รับ: ${actShort}`,
        rows: [
          { label: 'น้ำยา', value: `${itemTitle} (x${p.qty})`, bold: true },
          { label: 'บิล / Lot', value: `${p.invoiceNo || '-'} | ${p.lot || '-'}` },
          { label: 'สถานะ', value: `${p.releaseStatus} (รอประเมิน F-LAB-91)`, bold: true, color: isQ ? '#6D28D9' : '#0F766E' }
        ],
        buttonLabel: isQ ? 'เปิดหน้าปล่อยผล QC' : 'เปิดประเมิน F-LAB-91'
      });
    }
    else if (action === 'editReceive') {
      const ws = ss.getSheetByName('03_ตรวจรับ_Partial');
      const data = ws.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] === p.rcvId) {
          ws.getRange(i + 1, 4, 1, 2).setValues([[p.recDate ? new Date(p.recDate) : data[i][3], p.invoiceNo || '-']]);
          ws.getRange(i + 1, 9, 1, 10).setValues([[
            p.lot, p.expDate ? new Date(p.expDate) : '', Number(p.qty),
            p.packCond || 'ผ่าน', p.temp || '', p.coa || 'ครบ',
            data[i][14], p.releaseStatus || data[i][15], actor, p.note || ''
          ]]);
          break;
        }
      }
      writeAudit(ss, actor, 'EDIT_RECEIVE', '03_ตรวจรับ_Partial', p.rcvId, `แก้ไขข้อมูลตรวจรับ (บิล:${p.invoiceNo}, Lot:${p.lot}, จำนวน:${p.qty})`);
    }
    else if (action === 'editEval') {
      const ws = ss.getSheetByName('04_ประเมินผู้ขาย_F-LAB-91');
      const data = ws.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (data[i][13] === p.evalId) {
          ws.getRange(i + 1, 17).setValue(p.invoiceNo || '-');
          ws.getRange(i + 1, 20, 1, 14).setValues([p.criteria]);
          ws.getRange(i + 1, 34, 1, 6).setValues([[
            Number(p.passCount || 0), Number(p.failCount || 0), Number(p.pct || 0) / 100,
            p.result || 'ผ่าน', p.evaluator, new Date()
          ]]);
          break;
        }
      }
      upsertVendorInfo_(ss, {
        vendorId: p.vendorId, name: p.vendorName,
        addr: p.vendorAddr, tel: p.vendorTel, rep: p.vendorRep, repTel: p.vendorRepTel, type: p.vendorType
      });
      writeAudit(ss, actor, 'EDIT_FLAB91', '04_ประเมินผู้ขาย_F-LAB-91', p.evalId, `แก้ไขผลประเมิน (${p.pct}%)`);
    }
    else if (action === 'qcRelease') {
      const ws = ss.getSheetByName('03_ตรวจรับ_Partial');
      const data = ws.getDataRange().getValues();
      let qcItemName = '';
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] === p.rcvId) {
          qcItemName = data[i][7] || data[i][6] || '';
          ws.getRange(i + 1, 15, 1, 2).setValues([[p.pass ? 'ผ่าน' : 'ไม่ผ่าน', p.pass ? 'พร้อมใช้' : 'ปฏิเสธรับ']]);
          if (p.qcNote) ws.getRange(i + 1, 18).setValue(`QC: ${p.qcNote}`);
          if (p.pass) {
            postToMainStockFile(ss, data[i][1], p.rcvId, data[i][3], data[i][6], data[i][7], data[i][8], data[i][9], Number(data[i][10] || 0), null, actor);
          }
          break;
        }
      }
      writeAudit(ss, actor, 'QC_RELEASE', '03_ตรวจรับ_Partial', p.rcvId, `${p.pass ? 'ผ่าน QC' : 'ไม่ผ่าน QC'} ${p.qcNote || ''}`);
      const actShort = String(actor || '').split(' (')[0];
      sendNotify_(ss, `🧪 ผล QC ${p.rcvId}: ${p.pass ? 'ผ่าน (ขึ้นคลังแล้ว)' : 'ไม่ผ่าน'}`, `ผู้บันทึก: ${actShort}${qcItemName ? '\nน้ำยา: ' + qcItemName : ''}${p.qcNote ? '\nหมายเหตุ: ' + p.qcNote : ''}`, {
        headerBg: p.pass ? '#047857' : '#B91C1C', accentColor: p.pass ? '#047857' : '#B91C1C',
        badgeBg: p.pass ? '#D1FAE5' : '#FEE2E2', badgeText: p.pass ? 'ผ่าน QC' : 'ไม่ผ่าน',
        title: `🧪 ผลทวนสอบ QC (${p.rcvId})`, subtitle: `ผู้บันทึก: ${actShort}`,
        rows: [
          { label: 'น้ำยา', value: qcItemName || '-', bold: true },
          { label: 'ผล QC', value: p.pass ? 'ผ่าน (พร้อมใช้แล้ว)' : 'ไม่ผ่าน (ปฏิเสธรับ)', bold: true, color: p.pass ? '#047857' : '#B91C1C' },
          ...(p.qcNote ? [{ label: 'หมายเหตุ', value: p.qcNote }] : [])
        ],
        buttonLabel: 'เปิดดูรายการ'
      });
    }
    else if (action === 'saveEval') {
      const ws = ss.getSheetByName('04_ประเมินผู้ขาย_F-LAB-91');
      const r = getNextRow(ws, 14);
      const rowArr = [
        p.evalId, p.poId, p.vendorId || 'V-001', p.invoiceNo || '-',
        p.orderDate ? new Date(p.orderDate) : '', p.recDate ? new Date(p.recDate) : ''
      ].concat(p.criteria);
      ws.getRange(r, 14, 1, 20).setValues([rowArr]);
      ws.getRange(r, 34, 1, 6).setValues([[
        Number(p.passCount || 0), Number(p.failCount || 0), Number(p.pct || 0) / 100,
        p.result || 'ผ่าน', p.evaluator, new Date()
      ]]);
      upsertVendorInfo_(ss, {
        vendorId: p.vendorId, name: p.vendorName,
        addr: p.vendorAddr, tel: p.vendorTel, rep: p.vendorRep, repTel: p.vendorRepTel, type: p.vendorType
      });
      writeAudit(ss, actor, 'EVAL_FLAB91', '04_ประเมินผู้ขาย_F-LAB-91', p.evalId, `${p.vendorName} (${p.pct}%)`);
    }
    else if (action === 'saveUsers' && Array.isArray(p.users)) {
      const wsU = ensureUsersSheet(ss);
      const oldData = wsU.getDataRange().getValues();
      const oldPinMap = {};
      for (let i = 1; i < oldData.length; i++) {
        if (oldData[i][0]) oldPinMap[String(oldData[i][0])] = String(oldData[i][4] || '');
      }
      wsU.getRange(2, 1, Math.max(1, wsU.getLastRow()), 5).clearContent();
      if (p.users.length > 0) {
        const rows = p.users.map(u => {
          const rawPin = String(u.pin || '').trim();
          const finalPin = rawPin ? (rawPin.startsWith('sha256:') ? rawPin : hashPin_(rawPin)) : (oldPinMap[String(u.id)] || hashPin_('1111'));
          return [u.id, u.name, u.position || '', u.role, finalPin];
        });
        wsU.getRange(2, 1, rows.length, 5).setValues(rows);
      }
      writeAudit(ss, actor, 'UPDATE_USERS', '07_Users', '-', `อัปเดตผู้ใช้ ${p.users.length} บัญชี`);
    }
    else if (action === 'saveAppSettings') {
      const wsCfg = ss.getSheetByName('99_ตั้งค่า_เชื่อมไฟล์คลัง');
      if (wsCfg) {
        const curToken = String(wsCfg.getRange('B7').getValue() || '').trim();
        const nextToken = p.lineToken ? String(p.lineToken).trim() : curToken;
        wsCfg.getRange('A6:B8').setValues([
          ['Gemini API Key', p.geminiKey || ''],
          ['LINE OA Channel Access Token', nextToken],
          ['LINE User / Group ID', p.lineToId || '']
        ]);
      }
      writeAudit(ss, actor, 'UPDATE_SETTINGS', '99_ตั้งค่า_เชื่อมไฟล์คลัง', '-', 'อัปเดต Gemini Key / LINE OA');
    }
    else if (action === 'testLineNotify') {
      const curCfg = readAppSettings_(ss);
      const ov = (p.lineToken || p.lineToId) ? { lineToken: p.lineToken || curCfg.lineToken, lineToId: p.lineToId || curCfg.lineToId } : null;
      const r = sendNotify_(ss, '✅ ทดสอบเชื่อมต่อ LINE OA สำเร็จ!', 'ระบบคลัง & จัดซื้อ LAB โรงพยาบาลโนนสะอาด พร้อมส่งแจ้งเตือนแล้วครับ', {
        _override: ov,
        headerBg: '#0D9488', accentColor: '#0D9488', badgeBg: '#CCFBF1', badgeText: 'ทดสอบสำเร็จ',
        title: '✅ ทดสอบเชื่อมต่อ LINE OA', subtitle: 'ระบบคลัง & จัดซื้อ LAB รพ.โนนสะอาด',
        rows: [{ label: 'สถานะ', value: 'พร้อมส่งแจ้งเตือนแบบ Flex Card แล้วครับ', bold: true, color: '#0D9488' }],
        buttonLabel: 'เปิดระบบจัดซื้อ LAB'
      });
      if (!r.ok) return jsonOut({ ok: false, error: r.error || 'ส่ง LINE OA ไม่สำเร็จ กรุณาตรวจสอบ Token หรือ User/Group ID' });
    }

    try { CacheService.getScriptCache().remove('full_doget_gz'); } catch (ce) {}
    return jsonOut({ ok: true });
  } catch (err) {
    return jsonOut({ ok: false, error: err.message });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function postToMainStockFile(ss, poId, rcvId, recDate, itemId, itemName, lotNo, expDate, qty, overridePrice, receiver) {
  try {
    const wsCfg = ss.getSheetByName('99_ตั้งค่า_เชื่อมไฟล์คลัง');
    if (!wsCfg) return;
    const mainId = String(wsCfg.getRange('B2').getValue()).trim();
    const recSheetName = String(wsCfg.getRange('B4').getValue()).trim() || 'รับ';
    if (!mainId) return;

    const mainSs = SpreadsheetApp.openById(mainId);
    const wsRec = mainSs.getSheetByName(recSheetName);
    if (!wsRec) return;

    // Lookup vendor & unitPrice from PO
    let vendorName = '', unitPrice = 0;
    const poData = ss.getSheetByName('02_ติดตาม_PO').getDataRange().getValues();
    for (let i = 1; i < poData.length; i++) {
      if (poData[i][0] === poId && poData[i][6] === itemId) {
        vendorName = poData[i][5] || '';
        unitPrice = Number(poData[i][9] || 0);
        break;
      }
    }
    const totalPrice = overridePrice !== null ? overridePrice : (unitPrice * qty);
    const r = getNextRow(wsRec, 5);
    wsRec.getRange(r, 2, 1, 11).setValues([[
      2570, recDate ? new Date(recDate) : new Date(), r - 1, itemName, qty, lotNo,
      expDate ? new Date(expDate) : '', totalPrice, vendorName, receiver, `รับจาก ${poId} (${rcvId})`
    ]]);
  } catch (e) {
    Logger.log('postToMainStockFile skipped: ' + e.message);
  }
}

function ensureUsersSheet(ss) {
  let ws = ss.getSheetByName('07_Users');
  if (!ws) {
    ws = ss.insertSheet('07_Users');
    ws.getRange(1, 1, 1, 5).setValues([['User_ID', 'ชื่อ-นามสกุล', 'ตำแหน่ง', 'บทบาท', 'PIN']]);
    const defUsers = getDefaultUsers_();
    ws.getRange(2, 1, defUsers.length, 5).setValues(defUsers);
  }
  return ws;
}

function hashPin_(pin) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(pin || ''), Utilities.Charset.UTF_8);
  return 'sha256:' + bytes.map(b => ('0' + (b & 0xFF).toString(16)).slice(-2)).join('');
}

function verifyPin_(stored, provided) {
  const s = String(stored || '').trim();
  const p = String(provided || '').trim();
  if (!s || !p) return false;
  if (s.startsWith('sha256:')) return hashPin_(p) === s;
  return s === p;
}

function readUsers(ss) {
  const ws = ensureUsersSheet(ss);
  const data = ws.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i]; if (!r[0] || !r[1]) continue;
    const raw = String(r[4] || '1111').trim();
    const pinHash = raw.startsWith('sha256:') ? raw : hashPin_(raw);
    out.push({ id: String(r[0]), name: String(r[1]), position: String(r[2] || ''), role: String(r[3] || 'staff'), pinHash });
  }
  return out;
}

function readVendors(ss) {
  const ws = ss.getSheetByName('04_ประเมินผู้ขาย_F-LAB-91');
  if (!ws) return [];
  const data = ws.getRange('A2:G100').getValues();
  const out = [];
  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    if (!r[0] && !r[1]) continue;
    out.push({
      vendorId: String(r[0] || '').trim(),
      name: String(r[1] || '').trim(),
      addr: String(r[2] || '').trim(),
      tel: String(r[3] || '').trim(),
      rep: String(r[4] || '').trim(),
      repTel: String(r[5] || '').trim(),
      type: String(r[6] || 'ตัวแทนจำหน่าย').trim()
    });
  }
  return out;
}

function upsertVendorInfo_(ss, v) {
  if (!v || (!v.vendorId && !v.name)) return;
  const ws = ss.getSheetByName('04_ประเมินผู้ขาย_F-LAB-91');
  if (!ws) return;
  const data = ws.getRange('A2:G100').getValues();
  let rowIdx = -1;
  let firstEmpty = -1;
  for (let i = 0; i < data.length; i++) {
    const id = String(data[i][0] || '').trim();
    const nm = String(data[i][1] || '').trim();
    if (!id && !nm && firstEmpty === -1) firstEmpty = i + 2;
    if ((v.vendorId && id === v.vendorId) || (v.name && nm === v.name)) {
      rowIdx = i + 2;
      break;
    }
  }
  const clean = (x) => (x && x !== '-' ? String(x).trim() : '');
  if (rowIdx !== -1) {
    const cur = data[rowIdx - 2];
    const next = [
      cur[0] || v.vendorId || '',
      cur[1] || v.name || '',
      clean(v.addr) || cur[2] || '',
      clean(v.tel) || cur[3] || '',
      clean(v.rep) || cur[4] || '',
      clean(v.repTel) || cur[5] || '',
      clean(v.type) || cur[6] || 'ตัวแทนจำหน่าย'
    ];
    ws.getRange(rowIdx, 1, 1, 7).setValues([next]);
  } else if (firstEmpty !== -1 && v.name) {
    ws.getRange(firstEmpty, 1, 1, 7).setValues([[
      v.vendorId || ('V-' + String(firstEmpty - 1).padStart(3, '0')),
      v.name,
      clean(v.addr), clean(v.tel), clean(v.rep), clean(v.repTel), clean(v.type) || 'ตัวแทนจำหน่าย'
    ]]);
  }
}

function checkSecret(ss, provided) {
  const wsCfg = ss.getSheetByName('99_ตั้งค่า_เชื่อมไฟล์คลัง');
  if (!wsCfg) return null;
  const expected = String(wsCfg.getRange('B5').getValue() || '').trim();
  if (expected && expected !== String(provided || '').trim()) return 'รหัส API Secret ไม่ถูกต้อง';
  return null;
}

function readAppSettings_(ss) {
  const wsCfg = ss.getSheetByName('99_ตั้งค่า_เชื่อมไฟล์คลัง');
  if (!wsCfg) return { geminiKey: '', lineToken: '', lineToId: 'U4cf27e428a4666f102548bf0ff361a38' };
  const vals = wsCfg.getRange('B6:B8').getValues();
  return {
    geminiKey: String(vals[0][0] || '').trim(),
    lineToken: String(vals[1][0] || '').trim(),
    lineToId: String(vals[2][0] || '').trim() || 'U4cf27e428a4666f102548bf0ff361a38'
  };
}

function buildLabFlex_(opts, webUrl) {
  const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'dd/MM/yyyy HH:mm') + ' น.';
  const infoBoxes = (opts.rows || []).map((r, idx) => ({
    type: 'box',
    layout: 'horizontal',
    margin: idx === 0 ? 'none' : 'sm',
    contents: [
      { type: 'text', text: String(r.label), size: 'xs', color: '#64748B', flex: 3 },
      { type: 'text', text: String(r.value), size: 'xs', weight: r.bold ? 'bold' : 'regular', color: r.color || '#0F172A', align: 'end', flex: 6, wrap: true }
    ]
  }));
  return {
    type: 'bubble',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: opts.headerBg || '#0F766E',
      paddingAll: '14px',
      contents: [
        { type: 'text', text: opts.title || 'แจ้งเตือนระบบคลัง LAB', weight: 'bold', size: 'md', color: '#FFFFFF', wrap: true },
        ...(opts.subtitle ? [{ type: 'text', text: opts.subtitle, size: 'xs', color: '#E2E8F0', margin: 'xs', wrap: true }] : [])
      ]
    },
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '14px',
      spacing: 'xs',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          alignItems: 'center',
          contents: [
            { type: 'text', text: 'กลุ่มงานเทคนิคการแพทย์', size: 'xs', weight: 'bold', color: opts.accentColor || '#0F766E', flex: 3 },
            {
              type: 'box', layout: 'vertical', backgroundColor: opts.badgeBg || '#CCFBF1', cornerRadius: '4px',
              paddingStart: '8px', paddingEnd: '8px', paddingTop: '2px', paddingBottom: '2px', flex: 0,
              contents: [{ type: 'text', text: opts.badgeText || 'แจ้งเตือน', size: 'xxs', weight: 'bold', color: opts.accentColor || '#0F766E' }]
            }
          ]
        },
        { type: 'separator', margin: 'sm', color: '#E2E8F0' },
        { type: 'box', layout: 'vertical', margin: 'sm', contents: infoBoxes }
      ]
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      paddingStart: '14px', paddingEnd: '14px', paddingBottom: '14px', paddingTop: '0px', spacing: 'sm',
      contents: [
        { type: 'button', style: 'primary', color: opts.headerBg || '#0F766E', height: 'sm', action: { type: 'uri', label: opts.buttonLabel || 'เปิดระบบจัดซื้อ LAB', uri: webUrl } },
        { type: 'text', text: `รพ.โนนสะอาด · ${nowStr}`, size: 'xxs', color: '#94A3B8', align: 'center' }
      ]
    }
  };
}

function sendNotify_(ss, title, message, flexOpts) {
  try {
    const cfg = (flexOpts && flexOpts._override) || readAppSettings_(ss);
    if (!cfg.lineToken || !cfg.lineToId) return { ok: false, error: 'ยังไม่ได้กรอก LINE Channel Access Token หรือ User/Group ID' };
    const targets = String(cfg.lineToId).split(',').map(s => s.trim()).filter(Boolean);
    if (!targets.length) return { ok: false, error: 'ไม่พบ User/Group ID ปลายทาง' };
    let webUrl = 'https://lab-nonsaathospital.github.io/lab-procurement-nonsaad/webapp/';
    try {
      const apiUrl = ScriptApp.getService().getUrl();
      if (apiUrl) {
        const wsCfg = ss.getSheetByName('99_ตั้งค่า_เชื่อมไฟล์คลัง');
        const sec = wsCfg ? String(wsCfg.getRange('B5').getValue() || '').trim() : '';
        webUrl += `?api=${encodeURIComponent(apiUrl)}${sec ? '&sec=' + encodeURIComponent(sec) : ''}`;
      }
    } catch (e) {}
    const fullText = `${title}\n\n${message}\nเปิดระบบ: ${webUrl}`;
    const msgPayload = flexOpts && !flexOpts._textOnly
      ? [{ type: 'flex', altText: `${title}`, contents: buildLabFlex_(flexOpts, webUrl) }]
      : [{ type: 'text', text: fullText }];
    let anyOk = false;
    let lastErr = '';
    targets.forEach(toId => {
      const resp = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + String(cfg.lineToken).trim() },
        payload: JSON.stringify({ to: toId, messages: msgPayload }),
        muteHttpExceptions: true
      });
      const code = resp.getResponseCode();
      if (code === 200) {
        anyOk = true;
      } else {
        lastErr = `LINE API (${code}): ${resp.getContentText()}`;
        Logger.log('LINE push fail [' + toId + ']: ' + lastErr);
      }
    });
    return { ok: anyOk, error: anyOk ? '' : lastErr };
  } catch (e) {
    Logger.log('sendNotify_ error: ' + e.message);
    return { ok: false, error: e.message };
  }
}

function getItemNameMap_(ss) {
  const ws = ss.getSheetByName('06_ฐานข้อมูลวัสดุ_Sync');
  if (!ws) return {};
  const data = ws.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] && data[i][2]) map[String(data[i][0]).trim()] = String(data[i][2]).trim();
  }
  return map;
}

function formatItemSummary_(lines, maxShow) {
  const n = maxShow || 2;
  if (lines.length <= n) return lines.join('\n');
  return lines.slice(0, n).join('\n') + `\n...และอื่นๆ อีก ${lines.length - n} รายการ`;
}

function readSyncItems(ss, includeHidden) {
  const ws = ss.getSheetByName('06_ฐานข้อมูลวัสดุ_Sync');
  const data = ws.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    const grp = String(r[1] || '').trim();
    const nm = String(r[2] || '').trim();
    if (!r[0] || !grp || !nm || nm === '-') continue;
    out.push({ itemId: r[0], group: grp, name: nm, spec: r[3], stock: Number(r[4]||0), min: Number(r[5]||0), max: Number(r[6]||0), unitPrice: Number(r[11]||0), vendor: r[12]||'' });
  }
  return out;
}

function readPRs(ss, cachedItems) {
  const syncItems = cachedItems || readSyncItems(ss, true);
  const gMap = {}, vMap = {};
  syncItems.forEach(it => { gMap[it.itemId] = it.group; vMap[it.itemId] = it.vendor; });
  const data = ss.getSheetByName('01_เสนอซื้อ_PR').getDataRange().getValues();
  const out = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i]; if (!r[0]) continue;
    out.push({ prId: r[0], date: toIso(r[1]), requester: r[2], itemId: r[3], name: r[4], group: gMap[r[3]] || 'อื่นๆ', vendor: vMap[r[3]] || '', reqQty: Number(r[9]||0), unitPrice: Number(r[10]||0), status: r[14], appQty: Number(r[15]||r[9]||0) });
  }
  return out;
}

function readPOs(ss, cachedItems) {
  const syncItems = cachedItems || readSyncItems(ss, true);
  const gMap = {};
  syncItems.forEach(it => { gMap[it.itemId] = it.group; });
  const data = ss.getSheetByName('02_ติดตาม_PO').getDataRange().getValues();
  const out = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i]; if (!r[0]) continue;
    out.push({ poId: r[0], prId: r[1], orderDate: toIso(r[3]), vendorId: r[4], vendor: r[5]||r[4], itemId: r[6], name: r[7], group: gMap[r[6]] || 'อื่นๆ', ordered: Number(r[8]||0), unitPrice: Number(r[9]||0), dueDate: toIso(r[11]), received: Number(r[12]||0), status: r[14] });
  }
  return out;
}

function readReceives(ss) {
  const data = ss.getSheetByName('03_ตรวจรับ_Partial').getDataRange().getValues();
  const out = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i]; if (!r[0]) continue;
    out.push({ rcvId: r[0], poId: r[1], recDate: toIso(r[3]), invoiceNo: r[4], itemId: r[6], name: r[7], lot: r[8], expDate: toIso(r[9]), qty: Number(r[10]||0), releaseStatus: r[15], note: r[17] || '' });
  }
  return out;
}

function readEvals(ss) {
  const ws = ss.getSheetByName('04_ประเมินผู้ขาย_F-LAB-91');
  if (!ws) return [];
  const vRows = ws.getRange('A2:B100').getValues();
  const vMap = {};
  vRows.forEach(v => { if (v[0]) vMap[String(v[0]).trim()] = String(v[1] || v[0]).trim(); });

  const data = ws.getRange('N2:AM200').getValues();
  const out = [];
  data.forEach(e => {
    if (!e[0]) return;
    const crit = e.slice(6, 20);
    const pCnt = (e[20] !== '' && e[20] !== null) ? Number(e[20]) : crit.filter(x => x === 'ผ่าน').length;
    const fCnt = (e[21] !== '' && e[21] !== null) ? Number(e[21]) : crit.filter(x => x === 'ไม่ผ่าน').length;
    const pctNum = (pCnt + fCnt) > 0 ? ((pCnt / (pCnt + fCnt)) * 100) : (Number(e[22] || 0) * 100);
    const pctStr = pctNum.toFixed(2);
    const resStr = e[23] ? String(e[23]) : (pctNum > 80 ? 'ผ่าน' : 'ไม่ผ่าน');
    const vid = String(e[2] || '').trim();
    out.push({
      evalId: e[0], poId: e[1], vendorId: vid, vendorName: vMap[vid] || vid,
      invoiceNo: e[3], orderDate: toIso(e[4]), recDate: toIso(e[5]),
      criteria: crit, passCount: pCnt, failCount: fCnt, pct: pctStr, result: resStr,
      evaluator: e[24], evalDate: toIso(e[25]), deliveryKey: `${e[1]}__${toIso(e[5])}__${e[3]}`
    });
  });
  return out;
}

function readLogs(ss) {
  const data = ss.getSheetByName('05_Audit_Log').getDataRange().getValues();
  const out = [];
  for (let i = data.length - 1; i >= 1 && out.length < 50; i--) {
    const r = data[i]; if (!r[0]) continue;
    out.push({ id: r[0], ts: r[1] instanceof Date ? r[1].toISOString() : String(r[1]), user: r[2], action: r[3], detail: r[6] });
  }
  return out;
}

function writeAudit(ss, user, action, sheet, recId, detail) {
  const ws = ss.getSheetByName('05_Audit_Log');
  const r = getNextRow(ws, 1);
  ws.getRange(r, 1, 1, 7).setValues([['LOG-' + String(r).padStart(4, '0'), new Date(), user, action, sheet, recId, detail]]);
}

function getNextRow(ws, col) {
  const vals = ws.getRange(1, col, Math.max(1, ws.getLastRow() + 1), 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) { if (vals[i][0] !== '') return i + 2; }
  return 2;
}

function toIso(d) {
  if (!d) return '';
  if (d instanceof Date) return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(d);
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

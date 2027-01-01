
  const fmt = d => d.toLocaleDateString('ko-KR', {year:'numeric',month:'long',day:'numeric',weekday:'long'});
  const esc = v => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const safeUrl = v => { try { const u = new URL(String(v || '')); return (u.protocol === 'http:' || u.protocol === 'https:') ? esc(u.href) : '#'; } catch (e) { return '#'; } };
  const fetchJson = async (url, ms, opts) => {
    opts = opts || {};
    const c = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; c.abort(); }, ms || 25000);
    const onExtAbort = () => c.abort();
    if (opts.signal) { if (opts.signal.aborted) c.abort(); else opts.signal.addEventListener('abort', onExtAbort, { once: true }); }
    try {
      const r = await fetch(url, { signal: c.signal });
      const text = await r.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) {
        const err = new Error('JSON 파싱 오류'); err.status = r.status; err.retryable = !(r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429); throw err;
      }
      if (!r.ok) {
        const err = new Error('HTTP ' + r.status); err.status = r.status; err.data = data;
        err.retryable = r.status === 408 || r.status === 429 || r.status >= 500;
        const ra = r.headers.get('Retry-After');
        if (ra) err.retryAfterMs = Math.min(15000, (parseInt(ra, 10) || 0) * 1000);
        throw err;
      }
      return data;
    } catch (e) {
      if (e && e.name === 'AbortError') {
        if (timedOut) { const err = new Error('응답시간 초과'); err.isTimeout = true; err.retryable = true; throw err; }
        const err = new Error('cancelled'); err.isCancelled = true; throw err;
      }
      if (e && e.retryable == null && e.status == null) e.retryable = true; // 네트워크 오류
      throw e;
    } finally { clearTimeout(timer); if (opts.signal) opts.signal.removeEventListener('abort', onExtAbort); }
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const periodAddMonths = (d, m) => { const r = new Date(d); const day0 = r.getDate(); r.setDate(1); r.setMonth(r.getMonth() + m); const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate(); r.setDate(Math.min(day0, last)); return r; };
  const periodDateInput = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // 개월수 처분 종료일: 초일 산입이면 시작일 전날을 기산점으로 개월을 더한 날(예: 1/15 시작 2개월 -> 3/14, 1/31 시작 1개월 -> 2월 말일),
  // 초일 불산입이면 시작일에 개월을 더한 해당일(해당일이 없으면 말일, 민법 제160조).
  function periodEndFromMonths(sd, months, includeFirst) {
    if (includeFirst) { const base = new Date(sd); base.setDate(base.getDate() - 1); return periodAddMonths(base, months); }
    return periodAddMonths(sd, months);
  }
  function applyPeriodMonths() {
    const sel = document.getElementById('periodMonths');
    const months = sel ? parseInt(sel.value, 10) : NaN;
    if (!months) return false;
    const s = document.getElementById('startDate').value;
    const out = document.getElementById('periodResult');
    if (!s) { out.textContent = '시작일을 먼저 선택하세요. 개월수에 맞춰 종료일이 자동 계산됩니다.'; return true; }
    const sd = new Date(s + 'T00:00:00');
    const includeFirst = document.querySelector('input[name="firstDay"]:checked').value === 'include';
    document.getElementById('endDate').value = periodDateInput(periodEndFromMonths(sd, months, includeFirst));
    calcPeriod();
    return true;
  }
  function onPeriodMonthsChange() { if (!applyPeriodMonths()) calcPeriod(); }
  function onPeriodStartChange() { if (!applyPeriodMonths() && document.getElementById('endDate').value) calcPeriod(); }
  function onPeriodFirstDayChange() { if (!applyPeriodMonths() && document.getElementById('startDate').value && document.getElementById('endDate').value) calcPeriod(); }
  function onPeriodEndChange() {
    const sel = document.getElementById('periodMonths');
    if (sel) sel.value = '';
    if (document.getElementById('startDate').value && document.getElementById('endDate').value) calcPeriod();
  }
  function calcPeriod() {
    const s = document.getElementById('startDate').value;
    const e = document.getElementById('endDate').value;
    const out = document.getElementById('periodResult');
    if (!s || !e) { out.textContent = '날짜를 모두 선택하세요.'; return; }
    const sd = new Date(s + 'T00:00:00'), ed = new Date(e + 'T00:00:00');
    const includeFirst = document.querySelector('input[name="firstDay"]:checked').value === 'include';
    const diff = Math.round((ed - sd) / 86400000);
    if (diff < 0) { out.textContent = '종료일이 시작일보다 빠릅니다.'; return; }
    const period = diff + (includeFirst ? 1 : 0);
    let weekdays = 0;
    const from = includeFirst ? 0 : 1;
    for (let i = from; i <= diff; i++) {
      const d = new Date(sd); d.setDate(d.getDate() + i);
      if (d.getDay() !== 0 && d.getDay() !== 6) weekdays++;
    }
    const effStart = new Date(sd); if (!includeFirst) effStart.setDate(effStart.getDate() + 1);
    const endEx = new Date(ed); endEx.setDate(endEx.getDate() + 1);
    const addMonths = periodAddMonths;
    let months = 0;
    while (addMonths(effStart, months + 1) <= endEx) months++;
    const remDays = Math.round((endEx - addMonths(effStart, months)) / 86400000);
    const mdText = months > 0 ? months + '개월 ' + remDays + '일' : remDays + '일';
    const selMonths = parseInt((document.getElementById('periodMonths') || {}).value, 10);
    const head = selMonths ? '행정처분 <b>' + selMonths + '개월</b>: ' + fmt(sd) + ' ~ ' + fmt(ed) + '<br>' : '';
    const mdLabel = selMonths ? selMonths + '개월' : mdText;
    out.innerHTML = head + (includeFirst ? '초일 산입' : '초일 불산입') + ' 기준 기간: <b>' + period + '일</b> (' + mdLabel + ')<br>주말 제외: 약 <b>' + weekdays + '일</b> (공휴일 미반영)';
  }
  function addDays() {
    const b = document.getElementById('baseDate').value;
    const n = parseInt(document.getElementById('days').value, 10);
    const out = document.getElementById('addResult');
    if (!b || isNaN(n)) { out.textContent = '기준일과 일수를 입력하세요.'; return; }
    const includeFirst = document.querySelector('input[name="firstDayAdd"]:checked').value === 'include';
    const offset = includeFirst && n !== 0 ? n - Math.sign(n) : n;
    const d = new Date(b + 'T00:00:00'); d.setDate(d.getDate() + offset);
    out.innerHTML = (includeFirst ? '초일 산입' : '초일 불산입') + ' 기준 ' +
      (n >= 0 ? n + '일 후: ' : Math.abs(n) + '일 전: ') + '<b>' + fmt(d) + '</b>';
  }


  function addStayRow() {
    const row = document.createElement('div');
    row.className = 'stay-row';
    row.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px';
    row.innerHTML = '<div class="form-field" style="grid-column:1/-1"><label class="form-label">① 집행정지 결정일</label><input class="form-input stay-start" type="date" max="9999-12-31"></div>' +
      '<div class="form-field"><label class="form-label">② 재결일·선고일</label><input class="form-input stay-jaegyeol" type="date" max="9999-12-31"></div>' +
       '<div class="form-field"><label class="form-label">③ 재개까지 일수 (결정문 참조)</label><input class="form-input stay-days" type="number" min="0" value="30"></div>';
    document.getElementById('stayRows').appendChild(row);
  }
  function calcSuspension() {
    const out = document.getElementById('susResult');
    const parse = v => v ? new Date(v + 'T00:00:00') : null;
    const day = 86400000;
    const start = parse(document.getElementById('susStart').value);
    const end = parse(document.getElementById('susEnd').value);
    if (!start || !end || end < start) { out.textContent = '원래 영업정지 시작일·종료일을 확인하세요.'; return; }
    const total = Math.round((end - start) / day) + 1;
    const stays = [];
    const stayNotes = [];
    document.querySelectorAll('.stay-row').forEach(r => {
      const a = parse(r.querySelector('.stay-start').value);
      const jaegyeol = parse(r.querySelector('.stay-jaegyeol').value);
      const daysIn = parseInt(r.querySelector('.stay-days').value, 10);
      if (!a || !jaegyeol) return;
      const add = isNaN(daysIn) ? 0 : Math.max(0, daysIn);
      const b = new Date(jaegyeol.getTime() + add * day);
      if (b < a) return;
      stayNotes.push('결정일 ' + fmt(a) + ' 정지 → 재결일·선고일 ' + fmt(jaegyeol) + (add > 0 ? '부터 ' + add + '일(초일불산입)' : '') + ' 효력 마지막 날 ' + fmt(b) + ', 재개 ' + fmt(new Date(b.getTime() + day)));
      stays.push([a, b]);
    });
    if (!stays.length) { out.textContent = '① 집행정지 결정일과 ② 재결일·선고일을 입력하세요.'; return; }
    stays.sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const [a, b] of stays) {
      const last = merged[merged.length - 1];
      if (last && a <= new Date(last[1].getTime() + day)) { if (b > last[1]) last[1] = b; }
      else merged.push([a, b]);
    }
    const resume = new Date(merged[merged.length - 1][1].getTime() + day);
    // 재개일 전날까지, 집행정지 구간을 제외하고 실제 집행된 일수
    let executed = 0;
    const until = new Date(resume.getTime() - day);
    if (until >= start) {
      executed = Math.round((until - start) / day) + 1;
      for (const [a, b] of merged) {
        const lo = a > start ? a : start, hi = b < until ? b : until;
        if (hi >= lo) executed -= Math.round((hi - lo) / day) + 1;
      }
    }
    executed = Math.max(0, Math.min(total, executed));
    const remaining = total - executed;
    if (remaining <= 0) { out.innerHTML = '총 <b>' + total + '일</b> 중 이미 <b>' + executed + '일</b> 집행되어 남은 기간이 없습니다.'; return; }
    const newEnd = new Date(resume.getTime() + (remaining - 1) * day);
    out.innerHTML = '총 영업정지 <b>' + total + '일</b> · 이미 집행 <b>' + executed + '일</b> · 남은 기간 <b>' + remaining + '일</b><br>' +
      '효력 재개일 <b>' + fmt(resume) + '</b> → 종료일 <b>' + fmt(newEnd) + '</b>' +
      (stayNotes.length ? '<br><span class="note-small">' + stayNotes.join('<br>') + '</span>' : '');
  }
  function fromPyeong() {
    const v = parseFloat(document.getElementById('pyeong').value);
    document.getElementById('sqm').value = isNaN(v) ? '' : (v * 3.305785).toFixed(2);
  }
  function fromSqm() {
    const v = parseFloat(document.getElementById('sqm').value);
    document.getElementById('pyeong').value = isNaN(v) ? '' : (v / 3.305785).toFixed(2);
  }

  let coPage = 1;
  function openKisconDetail(code) {
    const f = document.createElement('form');
    f.method = 'post';
    f.action = 'https://www.kiscon.net/gongsi/basicInfo_total_info.asp';
    f.target = '_blank';
    for (const [k, v] of [['NCR_NUM', code], ['CHECK_NCR_NUM', code], ['flag', ''], ['content', '']]) {
      const inp = document.createElement('input');
      inp.type = 'hidden'; inp.name = k; inp.value = v;
      f.appendChild(inp);
    }
    document.body.appendChild(f);
    f.submit();
    f.remove();
  }

  async function searchCompany(page) {
    coPage = page || 1;
    const name = document.getElementById('coName').value.trim();
    const ceo = document.getElementById('coCeo').value.trim();
    const area = document.getElementById('coArea').value;
    const out = document.getElementById('coResult');
    if (!name && !ceo) { out.textContent = '업체명 또는 대표자를 입력하세요.'; return; }
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>조회 중입니다...</span></div>';
    try {
      const q = new URLSearchParams({ name, ceo, area, page: coPage });
      let data = null;
      for (let i = 0; i < 2; i++) {
        if (i > 0) out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>원본 서버 응답이 느려 다시 시도 중입니다 (' + (i + 1) + '/2)...</span></div>';
        try {
          const d = await fetchJson('https://cons-gg.porscher7791.workers.dev/?' + q, 50000);
          if (d.rows && d.rows.length) { data = d; break; }
          if (!d.failed) { data = d; break; } // 정상 0건 확정 — 재시도 실패로 덮지 않음
          if (!data) data = d;
        } catch (e) { if (!data) data = null; }
      }
      if (!data) throw new Error('no response');
      if (!data.rows || data.rows.length === 0) {
        out.innerHTML = '<div class="state-box empty">' + (data.failed ? '원본 서버 응답이 끊겼습니다. 업체가 없는 것이 아니니 잠시 후 다시 조회하세요.' : (coPage > 1 ? '더 이상 결과가 없습니다.' : '검색된 결과가 없습니다. 업체명·대표자를 확인하세요.')) + '</div>';
        return;
      }
      let html = '<div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th>상호</th><th>대표자</th><th>영업소재지</th><th class="text-center">업체상태</th><th>등록업종</th><th>전화번호</th></tr></thead><tbody>';
      for (const r of data.rows) {
        const m = (r[r.length - 1] || '').match(/send\('([^']+)'\)/);
        const nameCell = m ? '<a href="#" onclick="openKisconDetail(\'' + esc(m[1]) + '\');return false;" style="color:#1565c0;font-weight:700;text-decoration:underline">' + esc(r[1]) + '</a>' : '<b>' + esc(r[1]) + '</b>';
        html += '<tr><td>' + nameCell + '</td><td>' + esc(r[3]) + '</td><td>' + esc(r[4]) +
          '</td><td>' + esc(r[5]) + '</td><td>' + esc(r[6]) + '</td><td>' + esc(r[7]) + '</td></tr>';
      }
      html += '</tbody></table></div>';
      html += '<nav class="pagination">';
      html += '<button type="button" class="page-btn" ' + (coPage <= 1 ? 'disabled' : 'onclick="searchCompany(' + (coPage - 1) + ')"') + '>이전</button>';
      html += '<span class="page-info"><strong>' + coPage + '</strong> 페이지</span>';
      html += '<button type="button" class="page-btn" ' + (!data.hasNext ? 'disabled' : 'onclick="searchCompany(' + (coPage + 1) + ')"') + '>다음</button>';
      html += '</nav>';
      html += '<p style="margin:8px 0 0;font-size:13px;color:var(--muted);text-align:center;">' +
        '업체명을 누르면 키스콘 업체정보 페이지가 새 창으로 열립니다.' +
        (data.checkedAt ? ' 조회 시각: ' + new Date(data.checkedAt).toLocaleString('ko-KR') : '') + '</p>';
      out.innerHTML = html;
    } catch (e) {
      out.innerHTML = '<div class="state-box error">응답없음</div>';
    }
  }

  async function searchGris() {
    const addr = document.getElementById('grisAddr').value.trim();
    const out = document.getElementById('grisResult');
    if (!addr) { out.textContent = '주소를 입력하세요.'; return; }
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>조회 중입니다...</span></div>';
    try {
      const data = await fetchJson('https://cons-gg.porscher7791.workers.dev/gris?addr=' + encodeURIComponent(addr), 30000);
      if (data.error) { out.innerHTML = '<div class="state-box error">' + esc(data.error) + '</div>'; return; }
      if (!data.items || data.items.length === 0) {
        out.innerHTML = '<div class="state-box empty">검색된 결과가 없습니다. 주소를 확인하세요.</div>';
        return;
      }
      let html = '<div class="table-wrap"><table class="data-table"><thead><tr><th>주소</th><th>지목</th><th>용도지역</th><th>면적</th><th>개별공시지가</th><th>종합정보</th><th>지도</th></tr></thead><tbody>';
      for (const it of data.items) {
        const addr = esc(it.jibun) + (it.building ? ' (' + esc(it.building) + ')' : '') +
          (it.road ? '<br>' + esc(it.road) : '');
        const pnu = String(it.pnu || '').replace(/[^A-Za-z0-9]/g, '');
        html += '<tr><td>' + addr + '</td><td>' + esc(it.jimok) + '</td><td>' + esc(it.useRegion) + '</td>' +
          '<td>' + esc(it.area) + '</td><td>' + esc(it.jiga) + '</td>' +
          '<td><button type="button" class="btn btn-outline btn-sm" onclick="toggleGrisDetail(this, \'' + pnu + '\')">건축물정보 보기</button></td>' +
          '<td><a class="map-link" href="' + safeUrl(it.map) + '" target="_blank" rel="noopener">지도 보기 ↗</a></td></tr>' +
          '<tr class="gris-detail" style="display:none;"><td colspan="7"></td></tr>';
      }
      html += '</tbody></table></div>';
      out.innerHTML = html;
    } catch (e) {
      out.innerHTML = '<div class="state-box error">응답없음</div>';
    }
  }






  let bldSeq = 0, bldCandidates = [], bldSelected = null, bldFloorsData = [];
  const validPnu = v => /^[0-9]{19}$/.test(String(v || '').replace(/[^0-9]/g, ''));
  async function searchBld() {
    const addr = document.getElementById('bldAddr').value.trim();
    const out = document.getElementById('bldResult');
    const btn = document.getElementById('bldBtn');
    if (!addr) { out.textContent = '주소를 입력하세요.'; return; }
    const seq = ++bldSeq; bldCandidates = []; bldSelected = null; bldFloorsData = [];
    btn.disabled = true;
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>주소 검색 중입니다...</span></div>';
    try {
      const g = await fetchJson('https://cons-gg.porscher7791.workers.dev/gris?addr=' + encodeURIComponent(addr), 30000);
      if (seq !== bldSeq) return;
      if (!g || !Array.isArray(g.items)) { out.innerHTML = '<div class="state-box error">데이터 형식 오류입니다. <button type="button" class="btn btn-outline btn-sm" onclick="searchBld()">다시 조회하기</button></div>'; return; }
      if (g.error) { out.innerHTML = '<div class="state-box error">' + esc(g.error) + '</div>'; return; }
      if (!g.items.length) { out.innerHTML = '<div class="state-box empty">주소 검색 결과가 없습니다. 주소를 확인하세요.</div>'; return; }
      const seen = new Set();
      bldCandidates = g.items.filter(it => { const k = String(it.pnu || ''); if (seen.has(k)) return false; seen.add(k); return true; });
      if (bldCandidates.length === 1) { await selectBldCandidate(0, seq); return; }
      let html = '<p style="margin:4px 0;"><b>주소 선택이 필요합니다.</b> 정확한 주소를 선택하세요. (중복 PNU 제거 후 ' + bldCandidates.length + '건)</p>';
      html += '<div class="table-wrap"><table class="data-table"><thead><tr><th>지번주소</th><th>도로명주소</th><th>건물명</th><th>지도</th><th>선택</th></tr></thead><tbody>';
      bldCandidates.forEach((it, i) => {
        const ok = validPnu(it.pnu);
        html += '<tr><td>' + esc(it.jibun || '미제공') + '</td><td>' + esc(it.road || '미제공') + '</td><td>' + esc(it.building || '미제공') + '</td>' +
          '<td>' + (it.map ? '<a class="map-link" href="' + safeUrl(it.map) + '" target="_blank" rel="noopener">지도 보기 ↗</a>' : '미제공') + '</td>' +
          '<td><button type="button" class="btn btn-outline btn-sm" ' + (ok ? 'onclick="selectBldCandidate(' + i + ')"' : 'disabled title="PNU 누락·유효하지 않음"') + '>' + (ok ? '선택' : '조회 불가(PNU 없음)') + '</button></td></tr>';
      });
      html += '</tbody></table></div>';
      out.innerHTML = html;
    } catch (e) {
      if (seq !== bldSeq) return;
      out.innerHTML = '<div class="state-box error">' + (e && e.name === 'AbortError' ? '서버 응답시간 초과입니다.' : '네트워크 오류 또는 응답없음입니다.') + ' <button type="button" class="btn btn-outline btn-sm" onclick="searchBld()">다시 조회하기</button></div>';
    } finally { if (seq === bldSeq) btn.disabled = false; }
  }
  async function selectBldCandidate(i, seqArg) {
    const seq = seqArg || ++bldSeq;
    const it = bldCandidates[i]; const out = document.getElementById('bldResult');
    if (!it || !validPnu(it.pnu)) { out.innerHTML = '<div class="state-box error">PNU가 누락되었거나 유효하지 않아 조회할 수 없습니다.</div>'; return; }
    bldSelected = it;
    const pnu = String(it.pnu).replace(/[^0-9]/g, '');
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>건축물대장 조회 중입니다... (' + esc(it.jibun || '') + ')</span></div>';
    try {
      const data = await fetchJson('https://cons-gg.porscher7791.workers.dev/bld?pnu=' + encodeURIComponent(pnu), 30000);
      if (seq !== bldSeq) return;
      if (!data || !Array.isArray(data.items)) { out.innerHTML = '<div class="state-box error">건축물대장 API 데이터 형식 오류입니다. <button type="button" class="btn btn-outline btn-sm" onclick="selectBldCandidate(' + i + ')">다시 조회하기</button></div>'; return; }
      const when = new Date().toLocaleString('ko-KR');
      let html = '<p style="margin:4px 0;"><b>선택 주소:</b> ' + esc(it.jibun || '미제공') + (it.road ? ' · ' + esc(it.road) : '') + '<br><span class="note-small">조회일시: ' + esc(when) + ' · 자료 출처: 국토교통부 건축HUB 건축물대장정보(공공데이터포털), 주소 후보: 경기부동산포털(GRIS)</span></p>';
      if (data.error) { out.innerHTML = html + '<div class="state-box error">' + esc(data.error) + '</div>'; return; }
      if (!data.items.length) {
        html += '<div class="state-box empty">건축물대장 정보가 없습니다.</div>';
        out.innerHTML = html; return;
      }
      html += '<div class="table-wrap"><table class="data-table"><thead><tr><th>건물명</th><th>동명</th><th>주용도</th><th>기타 용도</th><th>구조</th><th>대지면적(㎡)</th><th>건축면적(㎡)</th><th>연면적(㎡)</th><th>건폐율(%)</th><th>용적률(%)</th><th>층수(지상/지하)</th><th>세대/가구/호</th><th>주차</th><th>사용승인일</th><th>위반건축물</th></tr></thead><tbody>';
      for (const b of data.items) {
        const viol = (b.violBldYn != null && b.violBldYn !== '') ? esc(b.violBldYn) : '위반건축물 여부 미확인';
        html += '<tr><td>' + esc(b.bldNm || '-') + '</td><td>' + esc(b.dongNm || '-') + '</td><td>' + esc(b.mainPurpsCdNm) + '</td><td>' + esc(b.etcPurps || '-') + '</td><td>' + esc(b.strctCdNm) + '</td><td>' + esc(b.platArea) + '</td><td>' + esc(b.archArea) + '</td><td>' + esc(b.totArea) + '</td><td>' + esc(b.bcRat) + '</td><td>' + esc(b.vlRat) + '</td><td>' + esc(b.grndFlrCnt) + '/' + esc(b.ugrndFlrCnt) + '</td><td>' + esc(b.hhldCnt) + '/' + esc(b.fmlyCnt) + '/' + esc(b.hoCnt) + '</td><td>' + esc(b.totPkngCnt) + '</td><td>' + esc(b.useAprDay) + '</td><td>' + viol + '</td></tr>';
      }
      html += '</tbody></table></div>';
      html += '<div class="result-box" style="margin-top:10px"><b>사무실 적정성 점검 (현장확인 대상 표시)</b><br>';
      for (const b of data.items) { const c = officeUseCheck(b.mainPurpsCdNm, b.etcPurps, b.violBldYn); html += (c.level==='warn'?'⚠️ ':c.level==='ok'?'○ ':'? ') + esc((b.bldNm||'')+' '+(b.dongNm||'')) + ' ' + esc(c.msg) + '<br>'; }
      html += '<span class="note-small">자동 부적합 판정이 아닙니다. 건축법령상 사용 가능 여부, 실제 사용현황 및 사무실 독립성 등은 현장에서 별도로 확인하여야 합니다. 층별 용도도 함께 확인하세요.</span></div>';
      html += '<p style="margin:8px 0;"><button type="button" class="btn btn-outline btn-sm" onclick="searchBldFloors(this, \'' + pnu + '\')">층별 용도 보기</button></p><div id="bldFloors"></div>';
      out.innerHTML = html;
    } catch (e) {
      if (seq !== bldSeq) return;
      out.innerHTML = '<div class="state-box error">' + (e && e.name === 'AbortError' ? '건축물대장 API 응답시간 초과입니다.' : '건축물대장 API 오류 또는 네트워크 오류입니다.') + ' <button type="button" class="btn btn-outline btn-sm" onclick="selectBldCandidate(' + i + ')">다시 조회하기</button></div>';
    }
  }

  // 사무실 적정성 점검: 자동 부적합 판정 금지, 현장확인 대상 표시만
  function officeUseCheck(mainPurps, etcPurps, violYn) {
    const t = ((mainPurps||'') + ' ' + (etcPurps||'')).trim();
    const bad = ['단독주택','공동주택','아파트','연립주택','다세대주택','다가구주택','공장','창고','축사','동물','식물관련','위험물','자동차관련','분뇨','쓰레기','교정','군사','발전시설','묘지','장례','야영장','관광휴게'];
    const good = ['업무시설','사무소','사무실','근린생활시설','판매시설','교육연구시설','의료시설','숙박시설'];
    if (violYn === 'Y' || violYn === '위반') return {level:'warn', msg:'위반건축물 표시 — 현장확인 대상'};
    const b = bad.find(k => t.includes(k));
    if (b) return {level:'warn', msg:'용도(' + t + ')가 사무실로 부적합해 보임 — 현장확인 대상 (자동 부적합 판정 아님)'};
    const g = good.find(k => t.includes(k));
    if (g) return {level:'ok', msg:'용도상 사무실 사용이 가능해 보임 — 실제 사용현황·독립성은 별도 확인'};
    return {level:'unknown', msg:'용도만으로 판단 어려움 — 현장확인 대상'};
  }
  async function searchBldFloors(btn, pnu) {
    const out = document.getElementById('bldFloors'); const seq = bldSeq;
    btn.disabled = true;
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>층별 용도 불러오는 중입니다...</span></div>';
    try {
      const data = await fetchJson('https://cons-gg.porscher7791.workers.dev/bld?op=floors&pnu=' + encodeURIComponent(pnu), 30000);
      if (seq !== bldSeq) return;
      if (!data || !Array.isArray(data.items)) { out.innerHTML = '<div class="state-box error">층별 정보 데이터 형식 오류입니다.</div>'; return; }
      if (!data.items.length) { out.innerHTML = '<div class="state-box empty">층별 정보가 없습니다.</div>'; return; }
      bldFloorsData = data.items;
      const dongs = [...new Set(data.items.map(f => (f.bldNm || '') + '|' + (f.dongNm || '')))];
      let html = '';
      if (dongs.length > 1) html += '<div class="form-field" style="max-width:320px;margin:8px 0"><label class="form-label" for="bldDongFilter">건물·동 필터</label><select id="bldDongFilter" class="form-select" onchange="renderBldFloors()"><option value="">전체</option>' + dongs.map(d => '<option value="' + esc(d) + '">' + esc(d.replace('|', ' / ') || '-') + '</option>').join('') + '</select></div>';
      html += '<div id="bldFloorsTable"></div>';
      out.innerHTML = html; renderBldFloors();
    } catch (e) {
      if (seq !== bldSeq) return;
      out.innerHTML = '<div class="state-box error">' + (e && e.name === 'AbortError' ? '층별 정보 응답시간 초과입니다.' : '층별 정보 조회 오류입니다.') + '</div>';
    } finally { btn.disabled = false; }
  }
  function renderBldFloors() {
    const sel = document.getElementById('bldDongFilter');
    const key = sel ? sel.value : '';
    const rows = bldFloorsData.filter(f => !key || ((f.bldNm || '') + '|' + (f.dongNm || '')) === key);
    let html = '<div class="table-wrap"><table class="data-table"><thead><tr><th>건물명</th><th>동명</th><th>층</th><th>주용도</th><th>기타 용도</th><th>면적(㎡)</th><th>사무실 점검</th></tr></thead><tbody>';
    for (const f of rows) { const c = officeUseCheck(f.mainPurpsCdNm, f.etcPurps, null); html += '<tr' + (c.level==='warn'?' style="background:#fff3cd"':'') + '><td>' + esc(f.bldNm || '-') + '</td><td>' + esc(f.dongNm || '-') + '</td><td>' + esc(f.flrGbCdNm) + ' ' + esc(f.flrNoNm) + '</td><td>' + esc(f.mainPurpsCdNm) + '</td><td>' + esc(f.etcPurps || '-') + '</td><td>' + esc(f.area) + '</td><td>' + (c.level==='warn'?'⚠️ 현장확인 대상':c.level==='ok'?'○ 가능해 보임':'? 확인 필요') + '</td></tr>'; }
    html += '</tbody></table></div>';
    document.getElementById('bldFloorsTable').innerHTML = html;
  }




  async function searchG2b() {
    const bno = document.getElementById('g2bBno').value.replace(/[^0-9]/g,'');
    const out = document.getElementById('g2bResult');
    if (bno.length !== 10) { out.innerHTML = '<div class="state-box error">사업자등록번호 10자리를 입력하세요.</div>'; return; }
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>나라장터 부정당업자 제재 조회 중입니다...</span></div>';
    try {
      const data = await fetchJson('https://cons-gg.porscher7791.workers.dev/g2b?bno=' + bno, 30000);
      if (!data || data.error) { out.innerHTML = '<div class="state-box error">' + esc((data&&data.error)||'조회 실패 — 제재 없음으로 확정할 수 없습니다.') + '</div>'; return; }
      let html = '<p class="note-small">출처: <a href="https://www.data.go.kr/data/15129466/openapi.do" target="_blank" rel="noopener">https://www.data.go.kr/data/15129466/openapi.do</a> (조달청 나라장터 사용자정보 서비스) · 조회일시 ' + esc(new Date().toLocaleString('ko-KR')) + '</p>';
      html += '<div class="result-box" style="margin:8px 0">※ 이 제재는 국가·지방계약법상 <b>입찰참가자격 제한</b>으로, 건설산업기본법상 영업정지와는 별개입니다. 조회시점 현재 유효한 제재만 표시되며, 만료·해제 이력은 포함되지 않습니다.</div>';
      if (!data.items.length) html += '<div class="state-box empty">현재 유효한 부정당업자 제재 기록이 없습니다. (과거 이력 없음 확정 아님)</div>';
      else {
        html += '<div class="state-box error">⚠️ 현재 유효한 부정당업자 제재 ' + data.items.length + '건</div>';
        for (const it of data.items) {
          html += '<div class="table-wrap"><table class="data-table"><tbody>';
          for (const [k,v] of Object.entries(it)) if (v !== '' && v != null) html += '<tr><th style="text-align:left">' + esc(k) + '</th><td>' + esc(v) + '</td></tr>';
          html += '</tbody></table></div>';
        }
      }
      out.innerHTML = html;
    } catch(e) { out.innerHTML = '<div class="state-box error">응답없음 — 제재 없음으로 확정할 수 없습니다.</div>'; }
  }
  async function searchCorp() {
    const name = document.getElementById('corpName').value.trim();
    const out = document.getElementById('corpResult');
    if (!name) { out.textContent = '상호명을 입력하세요.'; return; }
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>조회 중입니다...</span></div>';
    try {
      const [data, db] = await Promise.all([
        fetchJson('https://cons-gg.porscher7791.workers.dev/corp?name=' + encodeURIComponent(name), 30000).catch(() => ({ items: [], error: '금융위원회 조회 응답없음' })),
        fetchJson('https://cons-gg.porscher7791.workers.dev/corpdb?name=' + encodeURIComponent(name), 30000).catch(() => ({ items: [], error: '수집 DB 조회 응답없음' }))
      ]);
      data.items = data.items || [];
      const seenBz = new Set((data.items || []).map(it => String(it.bzno || '').replace(/[^0-9]/g, '')));
      for (const r of (db.items || [])) {
        if (seenBz.has(r.bizno)) continue;
        data.items = data.items || [];
        data.items.push({ corpNm: r.name, enpRprFnm: r.ceo, bzno: r.bizno, crno: '', enpBsadr: r.addr, _src: r.src + (r.detail ? ' · ' + r.detail : '') + ' (2026-12-29 기준, 적재 진행 중' + (db.dbCount ? ' · 현재 ' + Number(db.dbCount).toLocaleString('ko-KR') + '건 적재' : '') + ')' });
      }
      const srcFail = [data.error, db.error].filter(Boolean);
      if (!data.items.length) {
        out.innerHTML = srcFail.length
          ? '<div class="state-box error">조회 실패로 후보를 확인할 수 없습니다: ' + esc(srcFail.join(' / ')) + '. 업체가 없는 것이 아니니 다시 조회하세요.</div>'
          : '<div class="state-box empty">검색된 후보가 없습니다. 법인명 표기를 확인하세요.' + (db.dbCount ? ' (수집 DB는 적재 진행 중, 현재 ' + Number(db.dbCount).toLocaleString('ko-KR') + '건)' : '') + '</div>';
        return;
      }
      const srcLabel = data.items.some(it => !it._src) && data.items.some(it => it._src) ? '금융위원회 기업기본정보 + 수집 DB' : (data.items.some(it => it._src) ? '수집 DB (키스콘·나라장터)' : (data.source || '금융위원회 기업기본정보'));
      let html = (srcFail.length ? '<div class="state-box error">일부 조회 실패: ' + esc(srcFail.join(' / ')) + ' — 아래 결과는 성공한 출처만 표시합니다.</div>' : '') +
        '<div class="table-meta"><span>출처: ' + esc(srcLabel) + ' · 조회일시 ' + esc(new Date(data.checkedAt || Date.now()).toLocaleString('ko-KR')) + '</span></div>';
      html += '<p style="margin:6px 0;">동명 법인이 있을 수 있으니 대표자·주소를 확인하고 선택하세요.</p>';
      html += '<div id="corpList" style="max-height:520px;overflow-y:auto;padding-right:4px;">';
      data.items.forEach((it, idx) => {
        const bzno = String(it.bzno || '').replace(/[^0-9]/g, '');
        const bznoFmt = bzno.length === 10 ? bzno.slice(0,3)+'-'+bzno.slice(3,5)+'-'+bzno.slice(5) : bzno;
        html += '<div class="corp-item" style="border:1px solid #d7e0ec;' + (idx >= 5 ? 'display:none;' : '') + 'border-radius:10px;padding:12px;margin:8px 0;">' +
          '<div style="font-weight:700;font-size:1rem;">' + esc(it.corpNm) + '</div>' +
          '<div style="color:#445;font-size:.9rem;margin-top:4px;line-height:1.5;">대표자 ' + esc(it.enpRprFnm || '-') + ' · 사업자 ' + esc(bznoFmt || '-') + '<br>법인 ' + esc(it.crno || '-') + (it.enpEstbDt ? ' · 설립 ' + esc(it.enpEstbDt) : '') + '<br>' + esc(it.enpBsadr || '') + (it._src ? '<br>출처: ' + esc(it._src) : '') + '</div>' +
          (bzno.length === 10 ? '<button type="button" class="btn btn-primary btn-block" style="margin-top:10px;" onclick="pickCorp(\'' + bzno + '\')">이 업체 상태조회</button>' : '<div style="margin-top:8px;color:#c00;">사업자번호 없음</div>') +
          '</div>';
      });
      html += '</div>';
      if (data.items.length > 5) html += '<button type="button" class="btn btn-outline btn-block" style="margin-top:10px;" onclick="document.querySelectorAll(\'.corp-item\').forEach(el=>el.style.display=\'\');this.remove();">후보 전체 보기 (' + data.items.length + '건)</button>';
      out.innerHTML = html;
    } catch (e) { out.innerHTML = '<div class="state-box error">응답없음</div>'; }
  }
  function pickCorp(bzno) {
    document.getElementById('ntsBno').value = bzno;
    searchNts();
  }
  async function searchNts() {
    const bno = document.getElementById('ntsBno').value.replace(/[^0-9]/g, '');
    const out = document.getElementById('ntsResult');
    if (bno.length !== 10) { out.textContent = '사업자등록번호 10자리를 입력하세요.'; return; }
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>조회 중입니다...</span></div>';
    try {
      const data = await fetchJson('https://cons-gg.porscher7791.workers.dev/nts?bno=' + bno, 30000);
      if (data.error) { out.innerHTML = '<div class="state-box error">' + esc(data.error) + '</div>'; return; }
      if (!data.item) { out.innerHTML = '<div class="state-box empty">조회 결과가 없습니다.</div>'; return; }
      const it = data.item;
      out.innerHTML = '<div class="table-wrap"><table class="data-table"><thead><tr><th>사업자등록번호</th><th>상태</th><th>과세유형</th><th>폐업일자</th></tr></thead><tbody><tr><td>' + esc(it.b_no) + '</td><td><b>' + esc(it.b_stt) + '</b></td><td>' + esc(it.tax_type) + '</td><td>' + esc(it.end_dt) + '</td></tr></tbody></table></div>';
    } catch (e) {
      out.innerHTML = '<div class="state-box error">응답없음</div>';
    }
  }

  async function toggleGrisDetail(btn, pnu) {
    const row = btn.closest('tr').nextElementSibling;
    const cell = row.querySelector('td');
    if (row.style.display !== 'none') { row.style.display = 'none'; btn.textContent = '건축물정보 보기'; return; }
    row.style.display = '';
    btn.textContent = '닫기';
    if (cell.dataset.loaded) return;
    cell.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>불러오는 중입니다...</span></div>';
    try {
      const data = await fetchJson('https://cons-gg.porscher7791.workers.dev/gris/detail?pnu=' + encodeURIComponent(String(pnu).replace(/[^A-Za-z0-9]/g, '')), 30000);
      let html = '';
      if (data.useLand && data.useLand.length) {
        html += '<p style="margin:4px 0;"><b>토지이용계획:</b> ' + data.useLand.map(esc).join(', ') + '</p>';
      }
      if (!data.buildings || data.buildings.length === 0) {
        html += '<p style="margin:4px 0;">건축물 정보가 없습니다.</p>';
      } else {
        html += '<div class="table-wrap"><table class="data-table"><thead><tr><th>대장구분</th><th>주용도</th><th>대지면적</th><th>건축면적</th><th>연면적(㎡)</th><th>용적률</th><th>구조</th><th>층수(지상/지하)</th><th>허가일자</th></tr></thead><tbody>';
        for (const b of data.buildings) {
          html += '<tr><td>' + esc(b.kind) + '</td><td>' + esc(b.use) + '</td><td>' + esc(b.platArea) + '</td><td>' + esc(b.archArea) + '</td><td>' + esc(b.totArea) + '</td><td>' + esc(b.vlRat) + '</td><td>' + esc(b.structure) + '</td><td>' + esc(b.floors) + '</td><td>' + esc(b.permitDay) + '</td></tr>';
        }
        html += '</tbody></table></div>';
      }
      cell.innerHTML = html;
      cell.dataset.loaded = '1';
    } catch (e) {
      cell.innerHTML = '<div class="state-box error">응답없음</div>';
    }
  }


  const BIZ_TYPES = [
    ['etis','엔지니어링'],['ekacem','건설엔지니어링'],['khba','주택건설사업자'],['kica','정보통신공사업'],
    ['keca','전기공사업'],['ekffa','소방공사업'],['reb','부동산개발업 (경기도)'],['fms1','시설물안전진단전문기관'],
    ['fms2','안전점검전문기관'],['kcpra','문화재수리업 (협회 회원사)'],['ftims','산림기술용역업'],['gims','지하수개발 시공업체'],
    ['rnd','기업부설연구소/전담부서'],['publicdesign','공공디자인'],['kidp','산업디자인전문회사'],['mesr','측량업']
  ];
  const BIZ_SOURCE_URLS = {
    etis:'https://www.etis.or.kr/webs/qry/QryChaeList.jsp?topParam=5', ekacem:'https://www.ekacem.or.kr:446/cyber/comp2.asp',
    khba:'https://www.khba.or.kr/user/member/searchCompany.do', kica:'https://ictis.kica.or.kr/construct/assessment/compSearch',
    keca:'https://www.data.go.kr/data/15157295/fileData.do', ekffa:'https://www.ekffa.or.kr/fe/member/NR_listCompany.do?upKindcode=10&_m=41',
    mesr:'https://gris.gg.go.kr/mesr/selectMesurementList.do', ftims:'https://ftims.forest.go.kr/FTIMS/wrkbns/selectWrkBnsList.do',
    rnd:'https://www.rnd.or.kr/user/infoservice/search5.do', publicdesign:'https://publicdesign.kr/crtfExpertCorp/list/menu/885',
    fms1:'https://www.fms.or.kr/com/mainFrame.do', fms2:'https://www.fms.or.kr/com/mainFrame.do',
    gims:'https://www.gims.go.kr/organ.do?org_cate_id=1', reb:'https://www.vworld.kr/dtld/developer/dtld_list_s001.do',
    kcpra:'https://kcpra.or.kr/?act=board&bbs_code=sub0403', kidp:'https://designfirm.kidp.or.kr/search/list'
  };
  const BIZ_HEADS = {
    etis:['[엔업] 신고번호/신고일자/휴업일자','[컨업] 신고번호/신고일자/휴업일자','사업자명','대표자','전화번호','팩스번호'],
    ekacem:['종류','상호','등록일','등록번호','대표자','협회회원 구분/관리번호','기타'],
    khba:['시도','상호명','대표자명','주소','전화번호','비고'],
    kica:['등록번호','상호','대표자','소재지','전화번호','시공능력평가액(천원)','비고'],
    keca:['등록번호','상호','대표자','소재지'],
    ekffa:['번호','상호','대표자','주소','전화번호','등록업종'],
    mesr:['업종','업체명','주소','대표자 (전화번호)'],
    ftims:['연번','업체명','대표자','등록번호','사업종류','지역','주소지','전화번호','업등록일'],
    rnd:['번호','기업명','연구소/전담부서명','규모','연구분야','구분','홍보제품'],
    publicdesign:['NO','회사명','대표자명','소재지','전문인력','전문회사 신고일'],
    fms1:['No','업체명','등록분야','대표자','소재지','전화번호','등록일자','등록상태'],
    fms2:['No','업체명','등록분야','대표자','소재지','전화번호','등록일자','등록상태'],
    gims:['번호','상호명','연락처','주소'],
    reb:['상호','대표자','법인종류','자본금(천원)','전문인력','등록요건상태','영업소소재지','등록일','등록상태'],
    kcpra:['상호','주소','전화번호','등록업종'],
    kidp:['No.','분야','기업명','사업자등록번호','지역','전문인력수','조회수']
  };
  function switchBizTab(which) {
    document.getElementById('bizSinglePanel').style.display = which === 'single' ? '' : 'none';
    document.getElementById('bizAllPanel').style.display = which === 'all' ? '' : 'none';
    document.getElementById('tabSingle').classList.toggle('active', which === 'single');
    document.getElementById('tabAll').classList.toggle('active', which === 'all');
  }
  (function(){ const box=document.getElementById('allBizTypes'); if(box) box.innerHTML=BIZ_TYPES.map(t=>'<label class="fine-check"><input type="checkbox" class="all-biz-type" value="'+t[0]+'" checked> '+esc(t[1])+'</label>').join(''); })();

  /* ===== 2단계: 조회 로그 저장·진단, 결과 저장/복구 =====
     브라우저 IndexedDB(실패 시 localStorage)에 업종조회 시도 로그와
     통합조회 결과를 저장한다. 서버 전송은 하지 않는다.
     로그는 최근 300건, 저장 결과는 24시간까지만 유지한다.
     저장 결과는 새로고침 시 자동 복구하지 않고, 안내에서 불러올 때만 복구한다. */
  const BIZ_LOG_MAX = 300, BIZ_SAVE_TTL_MS = 24 * 60 * 60 * 1000, BIZ_MAX_PAGES = 5;
  let bizLogCache = null;
  function bizDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('no idb'));
      const req = indexedDB.open('cons-gg', 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('kv'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function bizStoreGet(key) {
    try {
      const db = await bizDb();
      return await new Promise((resolve, reject) => {
        const r = db.transaction('kv').objectStore('kv').get(key);
        r.onsuccess = () => resolve(r.result == null ? null : r.result);
        r.onerror = () => reject(r.error);
      });
    } catch (e) {
      try { const v = localStorage.getItem('cons-gg:' + key); return v ? JSON.parse(v) : null; } catch (e2) { return null; }
    }
  }
  async function bizStoreSet(key, value) {
    try {
      const db = await bizDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      });
    } catch (e) {
      try { localStorage.setItem('cons-gg:' + key, JSON.stringify(value)); } catch (e2) {}
    }
  }
  async function bizStoreDel(key) {
    try {
      const db = await bizDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').delete(key);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      });
    } catch (e) { try { localStorage.removeItem('cons-gg:' + key); } catch (e2) {} }
  }
  async function logBizEvent(ev) {
    try {
      if (!bizLogCache) bizLogCache = (await bizStoreGet('bizLog')) || [];
      bizLogCache.push(Object.assign({ ts: new Date().toISOString() }, ev));
      if (bizLogCache.length > BIZ_LOG_MAX) bizLogCache = bizLogCache.slice(-BIZ_LOG_MAX);
      await bizStoreSet('bizLog', bizLogCache);
      renderBizDiag();
    } catch (e) {}
  }
  function bizTypeLabel(t) { return (BIZ_TYPES.find(x => x[0] === t) || [t, t])[1]; }
  async function renderBizDiag() {
    const box = document.getElementById('bizDiagBody'); if (!box) return;
    if (!bizLogCache) bizLogCache = (await bizStoreGet('bizLog')) || [];
    const logs = bizLogCache;
    if (!logs.length) { box.innerHTML = '<p class="note-small">아직 저장된 조회 로그가 없습니다. 업종 조회를 하면 시도별 기록이 여기에 쌓입니다.</p>'; return; }
    const byType = {};
    logs.forEach(l => {
      const b = byType[l.type] || (byType[l.type] = { n: 0, ok: 0, empty: 0, fail: 0, ms: 0, last: null });
      b.n++; b.ms += l.elapsedMs || 0; b.last = l;
      if (l.status === 'ok') b.ok++; else if (l.status === 'empty') b.empty++; else b.fail++;
    });
    let html = '<p class="note-small">최근 로그 ' + logs.length + '건 (이 브라우저에만 저장, 최대 ' + BIZ_LOG_MAX + '건). 서버 로그는 Cloudflare Workers Logs에서 event=biz_lookup 으로 확인합니다.</p>';
    html += '<div class="table-wrap"><table class="data-table"><thead><tr><th>업종</th><th>시도</th><th>성공(결과 있음/없음)</th><th>실패</th><th>평균 응답</th><th>최근 오류</th></tr></thead><tbody>';
    Object.keys(byType).sort().forEach(t => {
      const b = byType[t];
      html += '<tr><td>' + esc(bizTypeLabel(t)) + '</td><td>' + b.n + '</td><td>' + b.ok + ' / ' + b.empty + '</td><td>' + b.fail + '</td><td>' + (b.n ? (b.ms / b.n / 1000).toFixed(1) + '초' : '-') + '</td><td>' + esc(b.last && b.last.errorCode ? b.last.errorCode : '-') + '</td></tr>';
    });
    html += '</tbody></table></div><div class="table-wrap" style="margin-top:8px"><table class="data-table"><thead><tr><th>시각</th><th>업종</th><th>업체명</th><th>페이지·시도</th><th>상태</th><th>건수</th><th>소요</th><th>오류코드</th></tr></thead><tbody>';
    logs.slice(-30).reverse().forEach(l => {
      html += '<tr><td>' + esc(new Date(l.ts).toLocaleString('ko-KR')) + '</td><td>' + esc(bizTypeLabel(l.type)) + '</td><td>' + esc(l.name || '') + '</td><td>' + (l.page || 1) + 'p · ' + (l.attempt || 1) + '회</td><td>' + esc(l.status || '') + '</td><td>' + (l.rowCount == null ? '-' : l.rowCount) + '</td><td>' + (l.elapsedMs == null ? '-' : (l.elapsedMs / 1000).toFixed(1) + '초') + '</td><td>' + esc(l.errorCode || '-') + '</td></tr>';
    });
    html += '</tbody></table></div>';
    box.innerHTML = html;
  }
  async function downloadBizLog() {
    if (!bizLogCache) bizLogCache = (await bizStoreGet('bizLog')) || [];
    const blob = new Blob([JSON.stringify(bizLogCache, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '업종조회-로그.json'; a.click(); URL.revokeObjectURL(a.href);
  }
  async function clearBizLog() { bizLogCache = []; await bizStoreDel('bizLog'); renderBizDiag(); }
  async function saveAllBizState() {
    if (!allState) return;
    try {
      const results = {};
      allState.types.forEach(t => {
        const r = allState.results[t];
        results[t] = { status: r.status, rows: r.rows || [], hasNext: !!r.hasNext, snapDate: r.snapDate || '',
          errorCode: r.errorCode || null, elapsedMs: r.elapsedMs == null ? null : r.elapsedMs,
          checkedAt: r.checkedAt || '', pagesFetched: r.pagesFetched || 1,
          totalCount: r.totalCount == null ? null : r.totalCount, incomplete: !!r.incomplete, attempts: r.attempts || null,
          dataSource: r.dataSource || '', fallback: !!r.fallback };
      });
      await bizStoreSet('allBizState', { savedAt: Date.now(), types: allState.types, q: allState.q, results });
    } catch (e) {}
  }
  // 새로고침 시 저장 결과를 자동으로 불러오지 않는다.
  // (자동 복구하면 업체명·결과가 그대로 남아 새 조회로 오인할 수 있음)
  // 저장본이 있으면 안내만 띄우고, [불러오기]를 눌렀을 때만 복구한다.
  async function checkSavedAllBizState() {
    try {
      // 브라우저가 새로고침 시 입력값을 되살리는 경우까지 막아 빈 칸으로 시작한다.
      ['allName', 'allCeo', 'allAddr', 'allBno'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      const saved = await bizStoreGet('allBizState');
      if (!saved || !saved.types || !saved.q) return;
      if (Date.now() - (saved.savedAt || 0) > BIZ_SAVE_TTL_MS) { await bizStoreDel('allBizState'); return; }
      if (allState) return; // 이미 새 조회를 시작했으면 안내하지 않음
      const note = document.getElementById('allRestoreNote');
      if (note) note.innerHTML = '<p class="note-small">지난 통합조회 결과가 이 브라우저에 저장돼 있습니다 (' +
        esc(new Date(saved.savedAt).toLocaleString('ko-KR')) + ' 저장, 업체명: ' + esc(saved.q.name || '') + ', 24시간 보관). ' +
        '새로고침하면 자동으로 불러오지 않습니다. ' +
        '<button type="button" class="btn btn-outline btn-sm" onclick="loadSavedAllBizState()">저장된 결과 불러오기</button> ' +
        '<button type="button" class="btn btn-outline btn-sm" onclick="clearSavedAllBizState()">저장 결과 지우기</button></p>';
    } catch (e) {}
  }
  async function loadSavedAllBizState() {
    try {
      const saved = await bizStoreGet('allBizState');
      if (!saved || !saved.types || !saved.q) return;
      if (Date.now() - (saved.savedAt || 0) > BIZ_SAVE_TTL_MS) { await bizStoreDel('allBizState'); return; }
      if (allState && allState.controller) allState.controller.abort();
      document.getElementById('allName').value = saved.q.name || '';
      document.getElementById('allCeo').value = saved.q.ceo || '';
      document.getElementById('allAddr').value = saved.q.addr || '';
      document.getElementById('allBno').value = saved.q.bno || '';
      document.querySelectorAll('.all-biz-type').forEach(el => { el.checked = saved.types.includes(el.value); });
      allState = { cancelled: false, runId: (allState ? allState.runId + 1 : 1), controller: new AbortController(), types: saved.types, q: saved.q, results: saved.results, restored: true, startedAt: saved.savedAt };
      const unfinished = saved.types.filter(t => ['조회 오류','서버 응답시간 초과','조회 취소','미조회'].includes((saved.results[t] || {}).status));
      document.getElementById('allRetryBtn').disabled = !unfinished.length;
      document.getElementById('allCsvBtn').disabled = false;
      renderAllBiz();
      const note = document.getElementById('allRestoreNote');
      if (note) note.innerHTML = '<p class="note-small">저장된 조회 결과를 불러왔습니다 (' + esc(new Date(saved.savedAt).toLocaleString('ko-KR')) + ' 저장, 24시간 보관). 실시간 자료가 아니므로 등록 여부는 다시 조회해 확인하세요.' +
        (unfinished.length ? ' 미완료·실패 ' + unfinished.length + '개 업종은 [실패 업종만 다시 조회]로 이어서 조회할 수 있습니다.' : '') + '</p>';
    } catch (e) {}
  }
  async function clearSavedAllBizState() {
    await bizStoreDel('allBizState');
    const note = document.getElementById('allRestoreNote'); if (note) note.innerHTML = '';
  }
  // 통합조회 입력·결과·저장본을 한 번에 비운다.
  async function clearAllBiz() {
    if (allState) { allState.cancelled = true; if (allState.controller) allState.controller.abort(); }
    allState = null;
    ['allName', 'allCeo', 'allAddr', 'allBno'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.querySelectorAll('.all-biz-type').forEach(el => { el.checked = true; });
    const onlyHit = document.getElementById('allOnlyHit'); if (onlyHit) onlyHit.checked = false;
    document.getElementById('allBtn').disabled = false;
    document.getElementById('allCancelBtn').disabled = true;
    document.getElementById('allRetryBtn').disabled = true;
    document.getElementById('allCsvBtn').disabled = true;
    const note = document.getElementById('allRestoreNote'); if (note) note.innerHTML = '';
    const prog = document.getElementById('allProgress'); if (prog) prog.innerHTML = '';
    document.getElementById('allResult').textContent = '업체명을 입력하면 선택한 업종을 한 번에 조회합니다. “검색 결과 없음”은 해당 업종 미등록을 확정하지 않습니다.';
    await bizStoreDel('allBizState');
  }
  const bizInflight = new Map();
  function fetchBizData(type, name, page, opts) {
    page = page || 1; opts = opts || {};
    const key = type + '|' + name + '|' + page;
    if (bizInflight.has(key)) return bizInflight.get(key);
    const promise = fetchBizDataInner(type, name, page, opts).finally(() => bizInflight.delete(key));
    bizInflight.set(key, promise);
    return promise;
  }
  async function fetchBizDataInner(type, name, page, opts) {
    if (type === 'reb') {
      if (!window.__rebData) {
        const loadParts = async base => { const parts = await Promise.all([1,2,3,4,5,6,7,8].map(i => fetchJson(base + 'reb-gg-' + i + '.json', 30000))); return { date: parts[0].date, rows: parts.flatMap(x => x.rows) }; };
        try { window.__rebData = await loadParts(''); } catch (e) { window.__rebData = await loadParts('https://porscher7791.github.io/Cons_gg/'); }
      }
      const q = name.replace(/\s/g, '');
      const matched = window.__rebData.rows.filter(r => String(r[0]).replace(/\s/g, '').includes(q));
      const rebOut = { rows: matched.slice((page - 1) * 10, page * 10), total: String(matched.length), totalCount: matched.length, hasNext: matched.length > page * 10, hasMore: matched.length > page * 10, debug: null, snapDate: window.__rebData.date, status: matched.length ? 'ok' : 'empty', success: true, attempts: 1, requestIds: [] };
      logBizEvent({ type, name, page, attempt: 1, status: rebOut.status, rowCount: rebOut.rows.length, totalCount: matched.length, elapsedMs: 0, errorCode: null, source: 'snapshot' });
      return rebOut;
    }
    const isFms = type === 'fms1' || type === 'fms2';
    // fms는 Worker 내부 재시도가 있어 2회까지, 나머지는 3회.
    const tryCap = isFms ? 2 : 3;
    const maxTry = Math.min(opts.retries != null ? opts.retries : 3, tryCap);
    const backoff = [2000, 5000, 10000];
    const clientRunId = opts.runId || ('r' + Date.now().toString(36));
    const requestIds = [];
    let lastErr = null, attemptsUsed = 0;
    for (let i = 0; i < maxTry; i++) {
      if ((opts.cancelled && opts.cancelled()) || (opts.signal && opts.signal.aborted)) { const e = new Error('cancelled'); e.isCancelled = true; throw e; }
      if (i > 0) {
        if (opts.onRetry) opts.onRetry(i + 1, maxTry, isFms);
        const wait = (lastErr && lastErr.retryAfterMs) || backoff[Math.min(i - 1, backoff.length - 1)] + Math.random() * 500;
        await sleep(wait);
        if ((opts.cancelled && opts.cancelled()) || (opts.signal && opts.signal.aborted)) { const e = new Error('cancelled'); e.isCancelled = true; throw e; }
      }
      attemptsUsed = i + 1;
      const attemptStarted = Date.now();
      try {
        const data = await fetchJson('https://cons-gg.porscher7791.workers.dev/' + type + '?name=' + encodeURIComponent(name) + '&page=' + page + '&attempt=' + (i + 1) + '&run=' + encodeURIComponent(clientRunId), isFms ? 60000 : 45000, { signal: opts.signal });
        if (!data || !Array.isArray(data.rows)) { const e = new Error('응답 데이터 형식 오류'); e.retryable = true; throw e; }
        if (data.status === 'upstream_error' || (data.status == null && data.debug)) {
          const e = new Error(data.errorMessage || '원본 서버 조회 실패');
          e.isUpstream = true; e.retryable = data.retryable !== false; e.errorCode = data.errorCode || null;
          throw e;
        }
        if (data.requestId) requestIds.push(data.requestId);
        data.attempts = i + 1; data.requestIds = requestIds;
        logBizEvent({ type, name, page, attempt: i + 1, status: data.status || (data.rows.length ? 'ok' : 'empty'),
          rowCount: data.rows.length, totalCount: data.totalCount == null ? null : data.totalCount,
          elapsedMs: Date.now() - attemptStarted, errorCode: null, requestId: data.requestId || null, clientRunId });
        return data; // ok 또는 empty(정상 0건) — 재시도하지 않음
      } catch (e) {
        const errData = (e && e.data) || null;
        if (errData && errData.requestId) requestIds.push(errData.requestId);
        logBizEvent({ type, name, page, attempt: i + 1,
          status: e && e.isCancelled ? 'cancelled' : (e && e.isTimeout ? 'timeout' : 'error'),
          rowCount: null, totalCount: null, elapsedMs: Date.now() - attemptStarted,
          errorCode: (e && e.errorCode) || (errData && errData.errorCode) || (e && e.status ? 'HTTP_' + e.status : 'NETWORK'),
          requestId: (errData && errData.requestId) || null, clientRunId });
        if (e && (e.isCancelled || e.message === 'cancelled')) throw e;
        // Worker 502 본문에 상태가 있으면 그 정보를 우선한다
        if (e && e.data && e.data.status === 'upstream_error') { e.isUpstream = true; e.retryable = e.data.retryable !== false; e.errorCode = e.data.errorCode || null; }
        lastErr = e;
        if (e && e.retryable === false) break;
      }
    }
    if (lastErr) { lastErr.attempts = attemptsUsed; lastErr.requestIds = requestIds; }
    throw lastErr || new Error('no response');
  }
  let bizPage = 1;
  let bizReqId = 0;
  async function searchBiz(page) {
    const reqId = ++bizReqId;
    const type = document.getElementById('bizType').value;
    const name = document.getElementById('bizName').value.trim();
    const out = document.getElementById('bizResult'); const pager = document.getElementById('bizPager');
    if (!name) { out.textContent = '업체명을 입력하세요.'; return; }
    bizPage = Math.max(1, page);
    out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>조회 중입니다...</span></div>';
    try {
      const data = await fetchBizData(type, name, bizPage, { onRetry: (n, max) => { if (reqId === bizReqId) out.innerHTML = '<div class="state-box loading"><span class="spinner"></span><span>응답이 지연되어 다시 조회 중입니다 (' + n + '/' + max + ')...</span></div>'; } });
      if (reqId !== bizReqId) return;
      const src = data.dataSource || BIZ_SOURCE_URLS[type];
      const sourceLink = src ? '<div class="table-meta"><span>출처: <a href="' + src + '" target="_blank" rel="noopener">' + src + '</a></span></div>' : '';
      const fbNote = data.fallback ? '<div class="state-box empty">실시간 조회에 실패해 공공데이터 보완 자료로 표시합니다' + (data.snapDate ? ' (' + esc(data.snapDate) + ' 기준)' : '') + '. 최신 등록 여부는 원본에서 다시 확인하세요.</div>' : '';
      if (!data.rows || !data.rows.length) { out.innerHTML = fbNote + '<div class="state-box empty">' + (data.fallback ? '보완자료에 없습니다 — 등록 여부 미확인입니다. 원본에서 다시 확인하세요.' : '정상 조회 완료 — 검색된 결과가 없습니다.') + (data.snapDate ? ' (' + esc(data.snapDate) + ' 기준 자료)' : '') + '</div>' + sourceLink; pager.style.display = 'none'; return; }
      let html = fbNote + sourceLink + (data.total ? '<div class="table-meta"><span>검색 결과 <strong>' + esc(data.total) + '개사</strong>' + (data.snapDate ? ' · ' + esc(data.snapDate) + ' 기준 자료' : '') + '</span></div>' : '') +
        '<div class="table-wrap"><table class="data-table"><thead><tr>' + BIZ_HEADS[type].map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>';
      for (const row of data.rows) html += '<tr>' + row.map((c, ci) => {
        if (type === 'reb' && ci === row.length - 1) return '<td style="color:' + (c === '등록완료' ? '#1565c0' : '#d32f2f') + ';font-weight:600">' + esc(c) + '</td>';
        return '<td>' + esc(c) + '</td>';
      }).join('') + '</tr>';
      html += '</tbody></table></div>';
      out.innerHTML = html; pager.style.display = 'flex';
      document.getElementById('bizPageLabel').textContent = bizPage + '페이지';
      document.getElementById('bizPrev').disabled = bizPage <= 1;
      document.getElementById('bizNext').disabled = !data.hasNext;
    } catch (e) {
      if (reqId !== bizReqId) return;
      const src = BIZ_SOURCE_URLS[type];
      out.innerHTML = '<div class="state-box error">' + esc((e && e.data && e.data.errorMessage) || '응답없음 — 조회에 실패해 등록 여부를 확인할 수 없습니다. 업체가 없는 것이 아니니 잠시 후 다시 조회하세요.') +
        (e && e.errorCode ? ' (' + esc(e.errorCode) + ')' : '') +
        '<br><button type="button" class="btn btn-outline btn-sm" style="margin-top:8px" onclick="searchBiz(bizPage)">다시 조회</button></div>' +
        (src ? '<div class="table-meta"><span>출처: <a href="' + src + '" target="_blank" rel="noopener">' + src + '</a></span></div>' : '');
      pager.style.display = 'none';
    }
  }
  /*PURE-BIZ*/
  const normName = v => String(v || '').replace(/주식회사|\(주\)|㈜|\s/g, '').toLowerCase();
  function normalizeBizRow(type, row) {
    const heads = BIZ_HEADS[type] || [];
    const pick = keys => { const i = heads.findIndex(h => keys.some(k => h.includes(k))); return i >= 0 ? String(row[i] == null ? '' : row[i]) : ''; };
    return { name: pick(['상호','업체명','사업자명','기업명','회사명']), ceo: pick(['대표자']), addr: pick(['소재지','주소']),
      regNo: pick(['등록번호','신고번호']), status: pick(['등록상태','등록요건상태']), bno: pick(['사업자등록번호','사업자 등록 번호']).replace(/[^0-9]/g, ''), raw: row };
  }
  function judgeSameBiz(norm, q) {
    if (q.bno && norm.bno) return q.bno === norm.bno ? '사업자번호 일치' : '정보 불일치';
    const nameEq = normName(norm.name) && normName(norm.name) === normName(q.name);
    const ceoEq = q.ceo && norm.ceo && norm.ceo.replace(/\s/g,'').includes(q.ceo.replace(/\s/g,''));
    const addrEq = q.addr && norm.addr && norm.addr.replace(/\s/g,'').includes(q.addr.replace(/\s/g,''));
    if ((ceoEq || addrEq) && (nameEq || norm.name.includes(q.name))) return '추가 확인 필요';
    if (nameEq || (norm.name && q.name && norm.name.includes(q.name))) return '동명 업체 가능';
    if (!norm.name && !norm.ceo && !norm.addr) return '확인 불가';
    return '추가 확인 필요';
  }
  function csvCell(v) { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }
  /*/PURE-BIZ*/
  let allState = null;
  const BIZ_SERVER_GROUP = { fms1: 'fms', fms2: 'fms' };
  const bizGroupLocks = {};
  async function withBizGroupLock(type, fn) {
    const group = BIZ_SERVER_GROUP[type];
    if (!group) return fn();
    const prev = bizGroupLocks[group] || Promise.resolve();
    let release; const cur = new Promise(r => release = r);
    bizGroupLocks[group] = prev.then(() => cur);
    await prev;
    try { return await fn(); } finally { release(); }
  }

  // 통합조회: 추가 페이지를 최대 BIZ_MAX_PAGES까지 자동 조회해 합친다.
  // 정확히 일치하는 업체명을 찾으면 더 받지 않고, 끝까지 못 받으면 incomplete로 표시한다.
  async function fetchBizAllPages(type, name, opts) {
    const first = await fetchBizData(type, name, 1, opts);
    let rows = (first.rows || []).slice();
    let pagesFetched = 1, incomplete = false, attempts = first.attempts || 1;
    const seen = new Set(rows.map(r => JSON.stringify(r)));
    const hasExact = () => rows.some(r => normName(normalizeBizRow(type, r).name) === normName(name));
    while (first.hasNext && pagesFetched < BIZ_MAX_PAGES && !hasExact()) {
      if ((opts.cancelled && opts.cancelled()) || (opts.signal && opts.signal.aborted)) { incomplete = true; break; }
      let data;
      try {
        data = await fetchBizData(type, name, pagesFetched + 1, Object.assign({}, opts, { retries: 2 }));
      } catch (e) {
        if (e && (e.isCancelled || e.message === 'cancelled')) throw e;
        incomplete = true; break; // 받은 만큼만 표시하고 불완전함을 알린다
      }
      pagesFetched++; attempts += data.attempts || 1;
      (data.rows || []).forEach(r => { const k = JSON.stringify(r); if (!seen.has(k)) { seen.add(k); rows.push(r); } });
      if (!data.hasNext) { first.hasNext = false; break; }
      first.hasNext = true;
    }
    if (first.hasNext && pagesFetched >= BIZ_MAX_PAGES && !hasExact()) incomplete = true;
    return Object.assign({}, first, { rows, pagesFetched, incomplete, attempts });
  }

  async function runAllTypes(types) {
    const st = allState; const runId = st.runId; let idx = 0;
    const worker = async () => {
      while (idx < types.length) {
        if (st.cancelled || st.runId !== runId) return;
        const type = types[idx++];
        st.results[type].status = '조회 중'; renderAllBiz();
        const t0 = Date.now();
        try {
          const data = await withBizGroupLock(type, () => fetchBizAllPages(type, st.q.name, {
            cancelled: () => st.cancelled || st.runId !== runId,
            signal: st.controller ? st.controller.signal : null,
            runId: 'all-' + runId,
            onRetry: (n, max) => { if (st.runId === runId && !st.cancelled) { st.results[type].status = '재시도 중 (' + n + '/' + max + ')'; renderAllBiz(); } }
          }));
          if (st.runId !== runId) return;
          if (st.cancelled) { st.results[type].status = '조회 취소'; continue; }
          st.results[type].data = data; st.results[type].rows = (data.rows || []).map(r => normalizeBizRow(type, r));
          st.results[type].status = st.results[type].rows.length ? '검색 결과 있음' : (data.fallback ? '보완자료에 없음(미확인)' : '검색 결과 없음');
          st.results[type].hasNext = !!data.hasNext; st.results[type].snapDate = data.snapDate || '';
          st.results[type].dataSource = data.dataSource || ''; st.results[type].fallback = !!data.fallback;
          st.results[type].pagesFetched = data.pagesFetched || 1;
          st.results[type].totalCount = data.totalCount == null ? null : data.totalCount;
          st.results[type].incomplete = !!data.incomplete;
          st.results[type].attempts = data.attempts || null;
          st.results[type].errorCode = null;
        } catch (e) {
          if (st.runId !== runId) return;
          st.results[type].status = st.cancelled || (e && (e.isCancelled || e.message === 'cancelled')) ? '조회 취소' : (e && e.isTimeout ? '서버 응답시간 초과' : '조회 오류');
          st.results[type].errorCode = (e && e.errorCode) || null;
          st.results[type].attempts = (e && e.attempts) || null;
        }
        st.results[type].elapsedMs = Date.now() - t0;
        st.results[type].checkedAt = new Date().toLocaleString('ko-KR');
        renderAllBiz();
        saveAllBizState(); // 업종별로 끝나는 즉시 저장 — 새로고침 후 안내에서 불러오기 가능
      }
    };
    await Promise.allSettled([worker(), worker(), worker()]);
    if (st.runId !== runId || allState !== st) return;
    document.getElementById('allBtn').disabled = false;
    document.getElementById('allCancelBtn').disabled = true;
    document.getElementById('allRetryBtn').disabled = !Object.values(st.results).some(r => ['조회 오류','서버 응답시간 초과','조회 취소'].includes(r.status));
    document.getElementById('allCsvBtn').disabled = false;
    renderAllBiz();
  }
  async function retryOneBiz(type) {
    if (!allState || !allState.results[type]) return;
    allState.cancelled = false;
    allState.controller = new AbortController();
    document.getElementById('allBtn').disabled = true; document.getElementById('allCancelBtn').disabled = false;
    await runAllTypes([type]);
  }
  async function searchAllBiz() {
    const name = document.getElementById('allName').value.trim();
    if (!name) { document.getElementById('allResult').textContent = '업체명을 입력하세요.'; return; }
    const types = [...document.querySelectorAll('.all-biz-type:checked')].map(el => el.value);
    if (!types.length) { document.getElementById('allResult').textContent = '조회 대상 업종을 선택하세요.'; return; }
    if (allState && allState.controller) allState.controller.abort();
    allState = { cancelled: false, startedAt: Date.now(), runId: (allState ? allState.runId + 1 : 1), controller: new AbortController(), types, q: { name, ceo: document.getElementById('allCeo').value.trim(), addr: document.getElementById('allAddr').value.trim(), bno: document.getElementById('allBno').value.replace(/[^0-9]/g, '') }, results: {} };
    types.forEach(t => allState.results[t] = { status: '미조회', rows: [] });
    document.getElementById('allBtn').disabled = true;
    document.getElementById('allCancelBtn').disabled = false;
    document.getElementById('allRetryBtn').disabled = true;
    document.getElementById('allCsvBtn').disabled = true;
    const note0 = document.getElementById('allRestoreNote'); if (note0) note0.innerHTML = '';
    renderAllBiz();
    await runAllTypes(types);
  }
  function cancelAllBiz() { if (allState) { allState.cancelled = true; if (allState.controller) allState.controller.abort(); Object.values(allState.results).forEach(r => { if (r.status === '미조회' || r.status === '조회 중') r.status = '조회 취소'; }); renderAllBiz(); } }
  async function retryFailedBiz() {
    if (!allState) return;
    const types = allState.types.filter(t => ['조회 오류','서버 응답시간 초과','조회 취소'].includes(allState.results[t].status));
    if (!types.length) return;
    allState.cancelled = false;
    allState.controller = new AbortController();
    document.getElementById('allBtn').disabled = true; document.getElementById('allCancelBtn').disabled = false;
    await runAllTypes(types);
  }
  function renderAllBiz() {
    if (!allState) return;
    const st = allState, vals = st.types.map(t => st.results[t]);
    const isRunning = r => r.status === '미조회' || r.status === '조회 중' || r.status.indexOf('재시도 중') === 0;
    const done = vals.filter(r => !isRunning(r)).length;
    const hit = vals.filter(r => r.status === '검색 결과 있음').length;
    const none = vals.filter(r => r.status === '검색 결과 없음').length;
    const fail = vals.filter(r => ['조회 오류','서버 응답시간 초과'].includes(r.status)).length;
    const running = vals.filter(isRunning).length;
    const pct = st.types.length ? Math.round(done / st.types.length * 100) : 0;
    const elapsedSec = st.startedAt ? Math.max(0, Math.round((Date.now() - st.startedAt) / 1000)) : null;
    document.getElementById('allProgress').innerHTML = '<p style="margin:4px 0">총 ' + st.types.length + '개 업종 중 ' + done + '개 조회 완료 (' + pct + '%)' + (elapsedSec != null && running ? ' · 경과 ' + elapsedSec + '초' : '') + '<br>검색 결과 있음 ' + hit + '건 / 검색 결과 없음 ' + none + '건 / 조회 실패 ' + fail + '건 / 조회 중·대기 ' + running + '건</p><div class="progress-wrap" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" style="width:' + pct + '%"></div></div>';
    const onlyHit = document.getElementById('allOnlyHit').checked;
    const order = [...st.types].sort((a, b) => (st.results[b].status === '검색 결과 있음') - (st.results[a].status === '검색 결과 있음'));
    let html = '<div class="table-wrap"><table class="data-table"><thead><tr><th>업종</th><th>조회 상태</th><th>검색 결과</th><th>동일 업체 여부</th><th>상세보기</th><th>출처</th></tr></thead><tbody>';
    for (const t of order) {
      const r = st.results[t]; if (onlyHit && r.status !== '검색 결과 있음') continue;
      const label = (BIZ_TYPES.find(x => x[0] === t) || [t, t])[1];
      const judges = r.rows.length ? [...new Set(r.rows.map(n => judgeSameBiz(n, st.q)))].join(', ') : (r.status === '검색 결과 없음' ? '미확인' : '확인 불가');
      html += '<tr><td>' + esc(label) + (r.snapDate ? '<br><span class="note-small">' + esc(r.snapDate) + ' 기준 자료' + (r.fallback ? ' (공공데이터 보완)' : '') + '</span>' : '') + '</td><td>' + esc(r.status) + (r.errorCode ? '<br><span class="note-small">' + esc(r.errorCode) + '</span>' : '') + (r.elapsedMs != null && !isRunning(r) ? '<br><span class="note-small">' + (r.elapsedMs / 1000).toFixed(1) + '초' + (r.attempts ? ' · 시도 ' + r.attempts + '회' : '') + '</span>' : '') + '</td><td>' +
        (r.rows.length ? r.rows.length + '건' + (r.totalCount != null && r.totalCount > r.rows.length ? ' / 전체 ' + r.totalCount + '건' : '') + (r.pagesFetched > 1 ? ' (' + r.pagesFetched + '페이지 조회)' : '') + (r.incomplete ? '<br><span class="note-small" style="color:#d32f2f;font-weight:600">일부만 조회됨 — 전체 확인 필요</span>' : '') : '-') + '</td><td>' + esc(judges) + '</td><td>' +
        (r.rows.length ? '<button type="button" class="btn btn-outline btn-sm" onclick="toggleAllDetail(\'' + t + '\')">보기</button>' : (['조회 오류','서버 응답시간 초과','조회 취소'].includes(r.status) ? '<button type="button" class="btn btn-outline btn-sm" onclick="retryOneBiz(\'' + t + '\')">재조회</button>' : '-')) + '</td>' +
        '<td><a href="' + (r.dataSource || BIZ_SOURCE_URLS[t]) + '" target="_blank" rel="noopener">' + (r.fallback ? '공공데이터 출처' : '원본 사이트') + '</a>' + (r.checkedAt ? '<br><span class="note-small">' + esc(r.checkedAt) + '</span>' : '') + '</td></tr>' +
        '<tr id="allDetail-' + t + '" style="display:none"><td colspan="6"></td></tr>';
    }
    html += '</tbody></table></div>';
    document.getElementById('allResult').innerHTML = html;
  }
  function toggleAllDetail(type) {
    const row = document.getElementById('allDetail-' + type); const r = allState.results[type];
    if (row.style.display !== 'none') { row.style.display = 'none'; return; }
    row.style.display = '';
    let html = '<div class="table-wrap"><table class="data-table"><thead><tr>' + BIZ_HEADS[type].map(h => '<th>' + esc(h) + '</th>').join('') + '<th>동일 업체 검토</th></tr></thead><tbody>';
    r.rows.forEach((n, i) => { html += '<tr>' + n.raw.map(c => '<td>' + esc(c) + '</td>').join('') + '<td>' + esc(judgeSameBiz(n, allState.q)) + '</td></tr>'; });
    html += '</tbody></table></div>';
    if (r.incomplete) html += '<p class="note-small" style="color:#d32f2f;font-weight:600">추가 페이지가 더 있어 일부만 조회된 결과입니다. 전체 확인은 업종별 개별조회에서 다음 페이지를 조회하세요.</p>';
    else if (r.hasNext) html += '<p class="note-small">추가 페이지가 있습니다. 전체 확인은 업종별 개별조회에서 다음 페이지를 조회하세요.</p>';
    row.querySelector('td').innerHTML = html;
  }
  function downloadAllCsv() {
    if (!allState) return;
    const st = allState;
    const lines = [['검색 업체명','조회 업종','조회 상태','검색된 업체명','대표자명','소재지','등록번호','등록 상태','동일 업체 검토 결과','조회일시','자료 출처'].map(csvCell).join(',')];
    for (const t of st.types) {
      const r = st.results[t], label = (BIZ_TYPES.find(x => x[0] === t) || [t, t])[1];
      if (!r.rows.length) lines.push([st.q.name, label, r.status, '', '', '', '', '', '확인 불가', r.checkedAt || '', (r.dataSource || BIZ_SOURCE_URLS[t])].map(csvCell).join(','));
      else r.rows.forEach(n => lines.push([st.q.name, label, r.status, n.name, n.ceo, n.addr, n.regNo, n.status, judgeSameBiz(n, st.q), r.checkedAt || '', (r.dataSource || BIZ_SOURCE_URLS[t])].map(csvCell).join(',')));
    }
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '겸업통합조회.csv'; a.click(); URL.revokeObjectURL(a.href);
  }
  checkSavedAllBizState();
  renderBizDiag();



  /*PURE-FINE*/
  function fineInterpRate(rates, amt) {
    if (rates[0] === rates[1] && rates[1] === rates[2] && rates[2] === rates[3]) return rates[0];
    const bounds = [0, 50000000, 100000000, 500000000, 3000000000];
    if (amt <= bounds[1]) return rates[0];
    if (amt >= bounds[4]) return rates[3];
    let i = 1; for (let k = 1; k < 4; k++) if (amt <= bounds[k + 1]) { i = k; break; }
    const loB = bounds[i], hiB = bounds[i + 1], loR = rates[i - 1], hiR = rates[i];
    const rate = loR + (amt - loB) * (hiR - loR) / (hiB - loB);
    return Math.trunc(rate * 1000) / 1000;
  }
  function fineBase(rates, amt) {
    const rate = fineInterpRate(rates, amt);
    let base = Math.floor(amt * rate / 100 / 1000) * 1000;
    const bounds = [0, 50000000, 100000000, 500000000, 3000000000];
    if (!(rates[0] === rates[3])) {
      let i = 3; for (let k = 0; k < 4; k++) if (amt <= bounds[k + 1]) { i = k; break; }
      const cap = bounds[i + 1] * rates[i] / 100;
      if (base > cap) base = Math.floor(cap / 1000) * 1000;
    }
    return { rate, base };
  }
  function fineAdjust(base, downCnt, upCnt, months, legalCap) {
    const unit = months === 1 ? 10000000 : 20000000;
    const limit = Math.floor(base / 2 / 1000) * 1000;
    const downAmt = Math.min(downCnt * unit, limit);
    const upAmt = Math.min(upCnt * unit, limit);
    let final = base - downAmt + upAmt;
    if (legalCap != null && final > legalCap) final = Math.floor(legalCap / 1000) * 1000;
    if (final < 0) final = 0;
    return { unit, limit, downAmt, upAmt, final };
  }
  function fineVersionForEnd(endDate) {
    if (!endDate) return 'current';
    if (endDate < '2026-06-23') return 'old';
    if (endDate < '2027-01-23') return 'current';
    return 'future';
  }
  /*/PURE-FINE*/
  const FINE_VERSIONS = {
    old: { label: '종전 기준', eff: '2026.6.23. 시행 전 (별표 6 <개정 2025.6.2.>)' },
    current: { label: '현행 기준', eff: '2026.6.23. 시행 (대통령령 제36437호)' },
    future: { label: '개정 예정 기준', eff: '2027.1.23. 시행 (대통령령 제36698호, 2026.9.22. 공포)' }
  };
  // months/rates: [종전, 현행·예정] — 별표 6 제2호나목
  const fineData = [
    { id:'na1', act:'법 제16조를 위반하여 건설공사를 도급 또는 하도급 받은 경우', law:'법 제82조제2항제1호', old:[8,[30,24,16,8]], cur:[8,[30,24,16,8]] },
    { id:'na2', act:'법 제28조의2제1항을 위반하여 건설공사를 직접 시공하지 않은 경우', law:'법 제82조제2항제2호', old:[6,[24,18,12,6]], cur:[6,[24,18,12,6]] },
    { id:'na3a', act:'법 제25조제2항을 위반하여 건설사업자가 아닌 자에게 하도급한 경우', law:'법 제82조제2항제3호', old:[6,[24,18,12,6]], cur:[10,[27,27,27,27]] },
    { id:'na3b', act:'법 제25조제2항을 위반하여 해당 업종을 등록하지 않은 건설사업자에게 하도급한 경우', law:'법 제82조제2항제3호', old:[6,[24,18,12,6]], cur:[8,[24,24,24,24]] },
    { id:'na4', act:'법 제29조제1항을 위반하여 도급받은 건설공사의 전부 또는 주요 부분의 대부분을 하도급한 경우', law:'법 제82조제2항제3호', old:[8,[30,24,16,8]], cur:[12,[30,30,30,30]], note:'종전은 1인 하도급 8개월·2인 이상 6개월로 구분됨(여기서는 1인 기준 표시, 담당자 확인 필요)' },
    { id:'na5', act:'법 제29조제2항을 위반하여 도급받은 전문공사를 하도급한 경우', law:'법 제82조제2항제3호', old:[4,[16,12,8,4]], cur:[8,[24,24,24,24]] },
    { id:'na6a', act:'법 제29조제3항을 위반하여 건설사업자가 아닌 자에게 다시 하도급한 경우', law:'법 제82조제2항제3호', old:[6,[24,18,12,6]], cur:[12,[30,30,30,30]] },
    { id:'na6b', act:'법 제29조제3항을 위반하여 해당 업종을 등록하지 않은 건설사업자에게 다시 하도급한 경우', law:'법 제82조제2항제3호', old:[6,[24,18,12,6]], cur:[10,[27,27,27,27]] },
    { id:'na6c', act:'법 제29조제3항을 위반하여 해당 업종을 등록한 건설사업자에게 다시 하도급한 경우', law:'법 제82조제2항제3호', old:[4,[16,12,8,4]], cur:[8,[24,24,24,24]] },
    { id:'na7', act:'법 제29조제4항을 위반하여 1건 공사금액 10억원 미만 건설공사의 일부를 종합공사업종 등록 건설사업자에게 하도급한 경우', law:'법 제82조제2항제3호', old:[4,[16,12,8,4]], cur:[8,[24,24,24,24]] },
    { id:'na8', act:'법 제29조제5항을 위반하여 도급받은 종합공사를 하도급한 경우', law:'법 제82조제2항제3호', old:[4,[16,12,8,4]], cur:[8,[24,24,24,24]] },
    { id:'na9', act:'법 제47조제2항에 따른 공사금액의 하한에 미달하는 공사를 도급받은 경우', law:'법 제82조제2항제4호', old:[6,[24,18,12,6]], cur:[6,[24,18,12,6]] },
    { id:'na10', act:'법 제29조의2제1항 하수급인 관리의무 미이행 (하수급인 처분 + 지시·공모 확인된 경우)', law:'법 제82조제2항제6호', old:[8,[30,24,16,8]], cur:[8,[30,24,16,8]] },
    { id:'na11', act:'법 제29조의3제5항을 위반하여 하도급 참여제한 중인 건설사업자에게 하도급한 경우', law:'법 제82조제2항제7호', old:[4,[16,12,8,4]], cur:[4,[16,12,8,4]] },
    { id:'na12', act:'법 제29조의3제5항을 위반하여 하도급 참여제한 기간 중에 하도급을 받은 경우', law:'법 제82조제2항제7호', old:[8,[30,24,16,8]], cur:[8,[30,24,16,8]] }
  ];
  const FINE_RESTRICT = [
    '과징금 부과처분을 받은 날부터 3년 이내에 다시 같은 위반행위를 하였는가 (별표 6 제1호라목)',
    '부과받은 과징금을 내지 않은 상태에서 법 제82조 처분 대상 위반행위를 하였는가 (별표 6 제1호라목)',
    '최근 1년 이내 같은 위반행위로 행정처분을 받은 사실이 있는가 (차수 가중 검토, 별표 6 제1호가목)',
    '건설사고·부실시공 등 영업정지 의무처분에 해당하는가 (별표 6 제2호나목 비고 1)',
    '감경 제외 대상인가 (법 제38조의2 위반 등, 별표 6 제1호마목)'
  ];
  let fineVersionManual = false, fineCopyText = ''; const fineRestrictChecked = new Set();
  function buildFineTypes() {
    const sel = document.getElementById('fineType'); const prev = sel.value;
    sel.innerHTML = fineData.map((d, i) => '<option value="' + i + '">' + (i + 1) + '. ' + esc(d.act) + '</option>').join('');
    sel.value = prev !== '' && fineData[Number(prev)] ? prev : 3;
    document.getElementById('fineSelfReport').disabled = document.getElementById('fineVersion').value !== 'future';
    if (document.getElementById('fineSelfReport').disabled) document.getElementById('fineSelfReport').checked = false;
  }
  (function(){
    document.getElementById('fineRestrict').innerHTML = FINE_RESTRICT.map((t, i) =>
      '<div class="form-field" style="margin-top:12px"><label class="form-label">' + esc(t) + '</label>' +
      '<select id="fineR' + i + '" style="display:none"><option value="no" selected>미해당</option><option value="yes">해당</option></select>' +
      '<div class="fine-toggle" id="fineT' + i + '">' +
      '<button type="button" data-v="yes" onclick="setFineR(' + i + ',\'yes\')">해당</button>' +
      '<button type="button" data-v="no" class="on-no" onclick="setFineR(' + i + ',\'no\')">미해당</button></div></div>').join('');
    buildFineTypes();
  })();
  function setFineR(i, v) { fineRestrictChecked.add(i); document.getElementById('fineR' + i).value = v; document.querySelectorAll('#fineT' + i + ' button').forEach(b => b.className = b.dataset.v === v ? 'on-' + v : ''); calcFine(); if (v === 'yes' && (i === 0 || i === 1 || i === 3)) alert('과징금 부과 불가, 영업정지 처분 대상입니다'); }
  function calcFine() {
    const ver = document.getElementById('fineVersion').value;
    const d = fineData[Number(document.getElementById('fineType').value)] || fineData[0];
    const spec = ver === 'old' ? d.old : d.cur;
    const months = spec[0], rates = spec[1];
    const flat = rates[0] === rates[3];
    document.getElementById('fineLaw').innerHTML = '처분 근거: <strong>' + esc(d.law) + '</strong> · 기본 영업정지 <strong>' + months + '개월</strong><br>' +
      (flat ? '과징금 비율: 금액과 관계없이 일률 <strong>' + rates[0] + '%</strong>' : '과징금 비율 — 5천만원 이하 ' + rates[0] + '% · 1억원 ' + rates[1] + '% · 5억원 ' + rates[2] + '% · 30억원 이상 ' + rates[3] + '% (직선보간)') +
      '<br>적용 법령: ' + esc(FINE_VERSIONS[ver].label) + ' · ' + esc(FINE_VERSIONS[ver].eff) + (d.note && ver === 'old' ? '<br>※ ' + esc(d.note) : '');
    const amtInput = document.getElementById('fineAmt');
    const amt = Number(amtInput.value.replace(/[^0-9]/g, ''));
    amtInput.value = amt ? amt.toLocaleString('ko-KR') : '';
    const out = document.getElementById('fineResult');
    const won = n => n.toLocaleString('ko-KR') + '원';
    const r = FINE_RESTRICT.map((_, i) => document.getElementById('fineR' + i).value);
    const restrictUnchecked = FINE_RESTRICT.length - fineRestrictChecked.size;
    const restrictLabel = (r.some(v => v === 'yes') ? '해당' : '미해당') + (restrictUnchecked ? ' (사전판정 ' + restrictUnchecked + '개 항목 미확인 — 확인 전 참고값)' : '');
    const blocked = r[0] === 'yes' || r[1] === 'yes' || r[3] === 'yes';
    if (blocked) { out.innerHTML = '<div class="state-box error">과징금 부과 불가, 영업정지 처분 대상입니다<br><span class="note-small">근거: 시행령 별표 6 제1호라목, 제2호나목 비고 1</span></div>'; fineCopyText = '과징금 부과 불가, 영업정지 처분 대상입니다'; return; }
    if (!amt) { out.textContent = '도급·하도급·재하도급 금액을 입력하세요.'; fineCopyText = ''; return; }
    const fb = fineBase(rates, amt);
    const legalCap = Math.floor(amt * 0.30 / 1000) * 1000;
    const noDown = r[4] === 'yes';
    const downCnt = noDown ? 0 : document.querySelectorAll('.fine-down:checked:not(:disabled)').length;
    const upCnt = document.querySelectorAll('.fine-up:checked').length;
    const adj = fineAdjust(fb.base, downCnt, upCnt, months, legalCap);
    const rows = [
      ['위반행위', d.act], ['적용 법령', FINE_VERSIONS[ver].label + ' (' + FINE_VERSIONS[ver].eff + ')'],
      ['처분 근거', d.law], ['기본 영업정지', months + '개월'],
      ['과징금 부과 제한', restrictLabel + (r[2] === 'yes' ? ' · 최근 1년 동일 위반: 차수 가중 별도 검토' : '') + (noDown ? ' · 감경 제외 적용' : '')],
      ['산정 대상 금액', won(amt)], ['적용 과징금 비율', fb.rate + '%' + (flat ? ' (정률)' : ' (직선보간, 소수 셋째 자리)')],
      ['기본 과징금', won(fb.base)],
      ['감경사유', downCnt + '건 · -' + won(adj.downAmt) + ' (사유당 ' + won(adj.unit) + ', 한도 ' + won(adj.limit) + ')'],
      ['가중사유', upCnt + '건 · +' + won(adj.upAmt) + ' (사유당 ' + won(adj.unit) + ', 한도 ' + won(adj.limit) + ')'],
      ['법정 상한', won(legalCap) + ' (도급·하도급금액의 30%, 법 제82조제2항)'],
      ['예상 과징금', blocked ? '산정 중단 (부과 제한 해당)' : won(adj.final)]
    ];
    fineCopyText = rows.map(x => x[0] + ': ' + x[1]).join('\n');
    let html = '';
    if (blocked) html += '<div class="state-box error" style="margin-bottom:10px">과징금 부과 제한사항에 해당합니다. 관련 법령에 따른 영업정지처분 대상 여부를 검토하시기 바랍니다.<br><span class="note-small">근거: 시행령 별표 6 제1호라목, 제2호나목 비고 1</span></div>';
    if (downCnt && upCnt) html += '<p class="note-small">감경·가중 동시 해당: 각 사유 금액을 기본액 1/2 한도 안에서 각각 적용해 합산했습니다. 적용 순서·인정 여부는 담당자 추가 검토가 필요합니다.</p>';
    html += '<div class="table-wrap"><table class="data-table"><tbody>' + rows.map(x => '<tr><th style="text-align:left;white-space:nowrap">' + esc(x[0]) + '</th><td>' + esc(x[1]) + '</td></tr>').join('') + '</tbody></table></div>';
    out.innerHTML = html;
  }
  function copyFineResult() {
    if (!fineCopyText) { alert('먼저 금액을 입력해 계산하세요.'); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(fineCopyText).then(() => alert('계산내역을 복사했습니다.'));
  }
  calcFine();


  // [별표 2] 업종별 최저자본금 마스터: [업종명, 법인, 개인(영업용자산평가액)]
  const CAP = [
    ['토목공사업',500000000,1000000000],['건축공사업',350000000,700000000],['토목건축공사업',850000000,1700000000],
    ['산업ㆍ환경설비공사업',850000000,1700000000],['조경공사업',500000000,1000000000],
    ['지반조성ㆍ포장공사업',150000000,150000000],['실내건축공사업',150000000,150000000],
    ['금속ㆍ창호ㆍ지붕ㆍ건축물조립공사업',150000000,150000000],['도장ㆍ습식ㆍ방수ㆍ석공사업',150000000,150000000],
    ['조경식재ㆍ시설물공사업',150000000,150000000],['철근ㆍ콘크리트공사업',150000000,150000000],
    ['구조물해체ㆍ비계공사업',150000000,150000000],['상ㆍ하수도설비공사업',150000000,150000000],
    ['철도ㆍ궤도공사업',150000000,300000000],['철강구조물공사업',150000000,300000000],
    ['수중ㆍ준설공사업',150000000,150000000],['승강기ㆍ삭도공사업',150000000,150000000],
    ['기계설비ㆍ가스공사업',150000000,150000000],['가스ㆍ난방공사업',0,0],['시설물유지관리업',200000000,200000000]
  ];
  (function(){
    const held=document.getElementById('capBizList');
    const capLabel=(c,i)=>c[0]+(i===19?' (2023.12.31까지)':'');
    if(held) held.innerHTML=CAP.map((c,i)=>'<label class="fine-check"><input type="checkbox" class="cap-biz" value="'+i+'" onchange="calcCap()"> '+capLabel(c,i)+'</label>').join('');
    const add=document.getElementById('capAddList');
    if(add) add.innerHTML=CAP.map((c,i)=>'<label class="fine-check"><input type="checkbox" class="cap-add" value="'+i+'" onchange="calcCap()"> '+capLabel(c,i)+'</label>').join('');
  })();

  // 시행령 제16조 자본금 특례 계산 엔진 (순수 함수, 테스트 가능)
  // JSON 스키마 입력: {bizType:'corp'|'indiv',
  //   registrationType:'additional'|'initial_simultaneous',
  //   ownedIndustries:[업종명|index], addedIndustries:[업종명|index],
  //   usedArt16Para1CapitalRule:bool|null, is15YearsOrMore:bool|null,
  //   noPenaltyOrFineLast10Years:bool|null,
  //   applicationDate:'YYYY-MM-DD'|era:'after'|'before' (2023.5.9 개정 전후, 기본 after)}
  // JSON 스키마 출력: {baseTotalCapital, capLimit, appliedSlots, totalDiscount,
  //   finalRequiredCapital, appliedDetails, flags}
  // (내부 UI 입력 mode/held/add/used/long15/clean10 도 함께 받는다)
  function computeCapSpecial(rawInp){
    const inp=Object.assign({},rawInp);
    const toIdx=v=>{
      if(typeof v==='number') return v;
      const name=(v&&typeof v==='object')?(v.name||v.industry||v.code):v;
      return CAP.findIndex(c=>c[0]===name);
    };
    const toList=a=>(a||[]).map(toIdx).filter(i=>i>=0);
    const tri=v=>v===true?'yes':v===false?'no':'unknown';
    if(inp.bizType!==undefined) inp.indiv=(inp.bizType==='indiv');
    if(inp.registrationType!==undefined) inp.mode=inp.registrationType==='initial_simultaneous'?'first':inp.registrationType==='additional'?'add':inp.registrationType;
    if(inp.ownedIndustries!==undefined) inp.held=toList(inp.ownedIndustries);
    if(inp.addedIndustries!==undefined) inp.add=toList(inp.addedIndustries);
    if(inp.usedArt16Para1CapitalRule!==undefined) inp.used=tri(inp.usedArt16Para1CapitalRule);
    if(inp.is15YearsOrMore!==undefined) inp.long15=tri(inp.is15YearsOrMore);
    if(inp.noPenaltyOrFineLast10Years!==undefined) inp.clean10=tri(inp.noPenaltyOrFineLast10Years);
    // 2023.5.9 개정(대통령령 제33456호): 제1항 '1회에 한정'→'1개 업종에 한정',
    // 부칙 제2조에 따라 시행 이후 추가 신청부터 적용. 기본값은 현행(after).
    if(inp.applicationDate) inp.era=String(inp.applicationDate)>='2023-05-09'?'after':'before';
    if(inp.era!=='before') inp.era='after';
    const val=i=>inp.indiv?CAP[i][2]:CAP[i][1];
    const held=(inp.held||[]).slice(), add=(inp.add||[]).slice();
    const flags=[], basis=[], allocations=[];
    let slots=[]; // {para:'제1항제1호'|'제2항', } 
    let baseMax=0, baseName='';
    const faithful=(inp.long15==='yes'&&inp.clean10==='yes');
    const faithfulUnknown=(inp.long15==='unknown'||inp.clean10==='unknown')&&inp.long15!=='no'&&inp.clean10!=='no';

    if(inp.mode==='hold'){
      basis.push('보유 업종 기준만 합산 (특례 미적용)');
    } else if(inp.mode==='first'){
      // 제4항: 제1항 준용. 보유 업종이 없으므로 신청 업종 중 최대 기준 업종을 기준 업종으로 보고
      // 나머지 업종 중 자본금이 큰 업종 1개에 특례를 배분한다 (해석 확인 필요 플래그).
      if(add.length>=2){
        const sorted=add.slice().sort((a,b)=>val(b)-val(a));
        baseMax=val(sorted[0]); baseName=CAP[sorted[0]][0];
        slots=[{para:'제4항(제1항 준용)'}];
        basis.push('최초 동시 등록: 신청 업종 중 최대 기준인 '+baseName+'을 기준 업종으로 봄');
        flags.push('최초 동시 등록 시 특례 한도의 기준 업종 산정 방식은 등록관청·국토교통부 질의회신 확인 필요');
        // 배분 대상은 기준 업종 1개를 제외한 나머지
        var firstCandidates=sorted.slice(1);
      } else {
        basis.push('최초 등록 업종이 1개이면 특례 대상 아님');
      }
    } else { // add
      if(held.length){
        const sortedHeld=held.slice().sort((a,b)=>val(b)-val(a));
        baseMax=val(sortedHeld[0]); baseName=CAP[sortedHeld[0]][0];
      }
      if(!add.length){ basis.push('추가 등록 업종 없음: 보유 업종 기준만 합산 (특례 미적용)'); }
      else if(inp.era==='after'){
        // 2023.5.9 이후 신청: 제1항은 '1개 업종에 한정'으로 과거 특례 적용
        // 횟수와 관계없이 적용 (건설업 관리규정 제2장 3.아.(2)).
        slots=[{para:'제1항제1호'}];
        if(inp.used==='yes') basis.push('2023.5.9 개정 후 신청: 과거 제1항 특례 사용 이력이 있어도 제1항을 다시 적용 (1개 업종 한정, 적용 횟수 무관)');
        if(add.length>=2){
          if(faithful){ slots.push({para:'제2항(제3항 동시 적용)'}); }
          else if(faithfulUnknown){ flags.push('2개 이상 동시 추가 시 제2항 추가 특례는 15년 영위·최근 10년 무처분 요건 확인 후 확정 가능 (현재 미확인이라 1개만 적용)'); }
        }
      }
      else if(inp.used==='no'){
        // 2023.5.9 전 신청: 종전 규정 '1회에 한정'
        slots=[{para:'제1항제1호'}];
        if(add.length>=2){
          if(faithful){ slots.push({para:'제2항(제3항 동시 적용)'}); }
          else if(faithfulUnknown){ flags.push('2개 이상 동시 추가 시 제2항 추가 특례는 15년 영위·최근 10년 무처분 요건 확인 후 확정 가능 (현재 미확인이라 1개만 적용)'); }
        }
      } else if(inp.used==='yes'){
        if(faithful){ slots=[{para:'제2항'}]; }
        else if(faithfulUnknown){ flags.push('기존 특례 사용 이력이 있어 제2항 특례는 15년 영위·최근 10년 무처분 요건 확인 후 확정 가능 (현재 미확인이라 미적용)'); }
        else { basis.push('2023.5.9 전 신청 + 기존 특례 사용(종전 1회 한정) + 장기 성실 요건 미충족: 추가 특례 없음'); }
        if(add.length>=2&&faithful) flags.push('2023.5.9 전 신청에서 기존 특례 사용 후 2개 이상 동시 추가 시 제3항 적용 범위는 등록관청·국토교통부 질의회신 확인 필요 (현재 제2항 1개만 적용)');
      } else { // unknown
        flags.push('2023.5.9 전 신청으로 판단하려면 과거 제16조제1항제1호 특례 사용 여부 확인 필요: 등록대장·이력 확인 전에는 특례 확정 불가 (현재 제1항제1호 1개만 가정 적용)');
        slots=[{para:'제1항제1호(가정)'}];
      }
    }

    const limit=baseMax/2;
    let candidates;
    if(inp.mode==='first') candidates=(typeof firstCandidates!=='undefined'?firstCandidates:[]).filter(i=>val(i)>0).sort((a,b)=>val(b)-val(a));
    else candidates=add.filter(i=>val(i)>0).sort((a,b)=>val(b)-val(a)); // 자본금 큰 업종 우선 배분
    let recognition=0;
    slots.forEach((slot,si)=>{
      const target=candidates[si];
      if(target===undefined) return;
      const amt=Math.min(val(target)/2, limit);
      if(amt<=0) return;
      recognition+=amt;
      allocations.push({index:target,name:CAP[target][0],industry:CAP[target][0],para:slot.para,paragraph:slot.para,amount:amt,discount:amt,standard:val(target),baseCapital:val(target)});
    });

    const heldSum=held.reduce((s,i)=>s+val(i),0);
    const addSum=(inp.mode==='hold'?0:add.reduce((s,i)=>s+val(i),0));
    const sum=heldSum+addSum;
    const need=sum-recognition;
    return {sum,heldSum,addSum,recognition,need,allocations,flags,basis,baseMax,baseName,limit,
            para2Used:allocations.some(a=>a.para.indexOf('제2항')===0),
            // JSON 스키마 출력 별칭
            baseTotalCapital:sum, capLimit:limit, appliedSlots:allocations.length,
            totalDiscount:recognition, finalRequiredCapital:need, appliedDetails:allocations};
  }
  if(typeof module!=='undefined'&&module.exports) module.exports={CAP,computeCapSpecial};

  function capInputs(){
    const mode=document.getElementById('capMode').value;
    return {
      mode,
      indiv:document.getElementById('capType').value==='indiv',
      held:mode==='first'?[]:[...document.querySelectorAll('.cap-biz:checked')].map(el=>+el.value),
      add:mode==='hold'?[]:[...document.querySelectorAll('.cap-add:checked')].map(el=>+el.value),
      era:document.getElementById('capEra').value,
      used:document.getElementById('capUsed').value,
      long15:document.getElementById('capLong').value,
      clean10:document.getElementById('capClean').value
    };
  }
  function openCapTest(){
    const r=computeCapSpecial(capInputs());
    const url='test-cap.html'+(r.need>0?'?need='+Math.round(r.need):'');
    window.open(url,'_blank','noopener');
  }
  let capListView='held';
  function capShowList(v){ capListView=v; calcCap(); }
  function calcCap(){
    const inp=capInputs();
    // 단계 2: 보유/추가 탭 전환 (한 번에 한 목록만 표시)
    if(inp.mode==='first') capListView='add';
    if(inp.mode==='hold') capListView='held';
    const heldWrap=document.getElementById('capHeldWrap'), addWrap=document.getElementById('capAddWrap'), gate=document.getElementById('capGate');
    const tabs=document.getElementById('capTabs'), tabHeld=document.getElementById('capTabHeld'), tabAdd=document.getElementById('capTabAdd');
    if(tabs) tabs.style.display=inp.mode==='add'?'':'none';
    if(tabHeld) tabHeld.classList.toggle('active',capListView==='held');
    if(tabAdd) tabAdd.classList.toggle('active',capListView==='add');
    if(heldWrap) heldWrap.style.display=capListView==='held'?'':'none';
    if(addWrap) addWrap.style.display=capListView==='add'?'':'none';
    if(gate) gate.style.display=inp.mode==='add'?'':'none';
    const addLabel=document.getElementById('capAddLabel');
    if(addLabel) addLabel.textContent=inp.mode==='first'?'신청 업종':'추가 등록 업종';
    const heldCount=document.getElementById('capHeldCount'), addCount=document.getElementById('capAddCount');
    if(heldCount) heldCount.textContent=inp.held.length;
    if(addCount) addCount.textContent=inp.add.length;
    const selSummary=document.getElementById('capSelSummary');
    if(selSummary) selSummary.textContent=(inp.held.length||inp.add.length)
      ? (inp.mode==='first'?'신청 '+inp.add.length+'개':inp.mode==='hold'?'보유 '+inp.held.length+'개':'보유 '+inp.held.length+'개 · 추가 '+inp.add.length+'개')
      : '선택 없음';
    const selLine=document.getElementById('capSelLine');
    if(selLine){
      const parts=[];
      if(inp.held.length) parts.push('보유: '+inp.held.map(i=>CAP[i][0]).join(', '));
      if(inp.add.length) parts.push((inp.mode==='first'?'신청: ':'추가: ')+inp.add.map(i=>CAP[i][0]).join(', '));
      selLine.textContent=parts.length?parts.join('  |  '):'선택한 업종이 없습니다.';
    }
    // 단계 3: 접힌 상태에서도 미확인 건수 표시
    const gateSummary=document.getElementById('capGateSummary');
    if(gateSummary){
      const unknown=[inp.used,inp.long15,inp.clean10].filter(v=>v==='unknown').length;
      gateSummary.textContent=unknown?'미확인 '+unknown+'건':'확인 완료';
    }

    const amtEl=document.getElementById('capAmt');
    const raw=amtEl.value.replace(/[^0-9]/g,'');
    amtEl.value=raw?Number(raw).toLocaleString('ko-KR'):'';
    const amt=Number(raw||0);
    const out=document.getElementById('capResult');
    const won=n=>Math.round(n).toLocaleString('ko-KR')+'원';
    const val=i=>inp.indiv?CAP[i][2]:CAP[i][1];

    const overlap=inp.held.filter(i=>inp.add.includes(i));
    if(overlap.length){ out.innerHTML='<b style="color:#c00">보유 업종과 추가 업종이 겹칩니다:</b> '+overlap.map(i=>CAP[i][0]).join(', ')+' — 한쪽에서 해제하세요.'; return; }
    if(inp.mode==='add'&&!inp.held.length){ out.innerHTML='2단계에서 보유 업종을 선택하세요.'; return; }
    if(inp.mode==='first'&&!inp.add.length){ out.innerHTML='2단계에서 신청 업종을 선택하세요.'; return; }
    // 추가 등록 모드에서 추가 업종이 없을 수도 있음: 보유 업종 기준만으로 판정
    if(inp.mode==='hold'&&!inp.held.length){ out.innerHTML='2단계에서 보유 업종을 선택하세요.'; return; }

    const r=computeCapSpecial(inp);
    if(!r.sum){ out.innerHTML='선택 업종은 자본금 기준이 없습니다.'; return; }

    // 판정 결과: 핵심 금액만 먼저, 상세 내역은 접기
    let html='<div class="cap-result-main">최종 기준자본금 <span class="cap-result-amt">'+won(r.need)+'</span> 이상</div>';
    let sub='단순 합산 '+won(r.sum);
    if(r.allocations.length) sub+=' · 특례 감면 −'+won(r.recognition);
    else if(inp.mode==='add'&&!inp.add.length) sub+=' · 추가 등록 업종 없음';
    else if(inp.mode!=='hold') sub+=' · 적용 가능한 특례 없음';
    html+='<div class="cap-result-sub">'+sub+'</div>';
    const all=[...inp.held,...inp.add];
    const dupWarn=(all.includes(2)&&(all.includes(0)||all.includes(1)));
    const facilityWarn=all.includes(19);
    const warnCount=r.flags.length+(r.para2Used?1:0)+(dupWarn?1:0)+(facilityWarn?1:0);
    if(amt){
      if(amt>=r.need) html+='<div class="cap-result-sub">입력 '+won(amt)+' → <b style="color:'+(warnCount?'#b26a00':'#0a7a33')+'">'+(warnCount?'충족(확인 필요 '+warnCount+'건)':'충족')+'</b> (초과 '+won(amt-r.need)+')</div>';
      else html+='<div class="cap-result-sub">입력 '+won(amt)+' → <b style="color:#c00">미달</b> (부족 '+won(r.need-amt)+')</div>';
    }
    let detail='';
    if(inp.held.length) detail+='보유: '+inp.held.map(i=>CAP[i][0]+' '+won(val(i))).join(' + ')+'<br>';
    if(inp.add.length) detail+=(inp.mode==='first'?'신청: ':'추가: ')+inp.add.map(i=>CAP[i][0]+' '+won(val(i))).join(' + ')+'<br>';
    detail+='단순 합산액: <b>'+won(r.sum)+'</b>';
    if(r.allocations.length){
      detail+='<br>특례 한도: 기준 업종 '+r.baseName+' '+won(r.baseMax)+'의 2분의 1 = '+won(r.limit);
      r.allocations.forEach(a=>{ detail+='<br>· '+a.name+' — 시행령 제16조'+a.para+' 특례 인정액 <b>'+won(a.amount)+'</b> (추가 업종 기준 '+won(a.standard)+'의 2분의 1과 한도 중 적은 금액)'; });
      detail+='<br>특례 감면액 합계: <b>−'+won(r.recognition)+'</b>';
    }
    r.basis.forEach(b=>{ detail+='<br><span class="note-small">'+b+'</span>'; });
    if(facilityWarn) detail+='<br><b style="color:#c00">※ 시설물유지관리업은 2023.12.31까지만 효력이 있습니다 (대통령령 제31328호 부칙 제2조). 2024.1.1 이후에는 전환한 업종으로 선택하세요. 전환 업체의 등록기준 유예(2026.12.31까지, 추가유예 대상은 2029.12.31까지) 해당 여부는 별도 확인이 필요합니다.</b>';
    if(dupWarn) detail+='<br><b style="color:#c00">※ 토목공사업·건축공사업은 토목건축공사업과 동일한 종류로 보아 중복 보유할 수 없습니다 (건설업 관리규정 제2장 2).</b>';
    r.flags.forEach(f=>{ detail+='<br><b style="color:#c00">※ 확인 필요: '+f+'</b>'; });
    if(r.para2Used) detail+='<br><b style="color:#c00">※ 사후관리: 제16조제2항 특례로 등록한 이후 처분·벌칙을 받으면, 그 날부터 60일 이내에 추가로 등록한 업종의 최저자본금기준을 갖춰야 합니다 (제2항 단서).</b>';
    detail+='<br><span class="note-small">근거: 건설산업기본법 시행령 제16조(2026. 6. 23. 시행), [별표 2]. 산정값은 법정 기준자본금이며, 기업진단 실질자본금(겸업자산·부채·가지급금 등 반영)과 공제조합 출자·보증가능금액확인서는 별도 대조가 필요합니다. 특례 인정 후 기존 업종을 폐업하면 등록기준 보완 여부를 판단해야 합니다. 별표 2 비고 제3호 다목(기능장 등 자본금 감경)과 제16조 특례는 한 업종에 중복 적용할 수 없습니다.</span>';
    html+='<details class="cap-detail"><summary>상세 내역'+(warnCount?' · <span style="color:#c00">확인 필요 '+warnCount+'건</span>':'')+'</summary><div class="cap-detail-body">'+detail+'</div></details>';
    out.innerHTML=html;
  }
  if(typeof document!=='undefined'&&document.getElementById&&document.getElementById('capMode')) calcCap();

// 날짜 입력: 달력 선택(type=date) 유지 + 키보드 yyyy→mm→dd 자동 이동 보완
// 브라우저 기본 동작 한계: type=date 내부 구간(연/월/일)은 JS로 직접 포커스할 수 없고,
// Chrome/Edge는 기본적으로 연도를 6자리까지 받아 4자리 입력 후 월로 넘어가지 않는다.
// max="9999-12-31"를 주면 연도가 4자리로 제한되어 4자리 입력 즉시 월 구간으로 자동 이동하고,
// 월 2자리 입력 후 일 구간으로 이동하는 것은 기본 동작이다.
(function(){
  var isDate=function(t){return t&&t.matches&&t.matches('input[type="date"]');};
  var ensureMax=function(t){if(isDate(t)&&!t.getAttribute('max'))t.setAttribute('max','9999-12-31');};
  document.querySelectorAll('input[type="date"]').forEach(ensureMax);
  // 동적으로 추가되는 구간 행 등, 나중에 생긴 날짜 칸도 입력 전에 max 보장
  document.addEventListener('focusin',function(e){ensureMax(e.target);});
  // 마우스로 새로 들어갈 때는 연도 구간부터 시작 (이미 포커스된 상태에서는 월/일 구간 클릭 편집 허용,
  // 오른쪽 달력 아이콘 영역 클릭은 그대로 두어 달력이 열리게 함, 터치 기기는 기본 동작 유지)
  document.addEventListener('mousedown',function(e){
    var t=e.target;
    if(!isDate(t)||document.activeElement===t)return;
    if(window.matchMedia&&!window.matchMedia('(pointer:fine)').matches)return;
    var r=t.getBoundingClientRect();
    if(e.clientX>r.right-36)return; // 달력 아이콘
    e.preventDefault();
    t.focus();
  });
  // 붙여넣기: 20261229 / 2026-12-29 / 2026.12.29 등 숫자 8자리면 날짜로 설정
  document.addEventListener('paste',function(e){
    var t=e.target;
    if(!isDate(t))return;
    var text=(e.clipboardData&&e.clipboardData.getData('text'))||'';
    var d=text.replace(/[^0-9]/g,'');
    if(d.length!==8)return;
    var v=d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
    var dt=new Date(v+'T00:00:00');
    if(isNaN(dt)||dt.getFullYear()!=+d.slice(0,4)||dt.getMonth()+1!=+d.slice(4,6)||dt.getDate()!=+d.slice(6))return;
    e.preventDefault();
    ensureMax(t);
    t.value=v;
    t.dispatchEvent(new Event('input',{bubbles:true}));
    t.dispatchEvent(new Event('change',{bubbles:true}));
  });
})();

  // 법령 개정 알림 띠: Worker /lawrev(법제처 Open API) 조회, 개정 건이 있을 때만 표시
  (async () => {
    try {
      const bar = document.getElementById('lawrevBar');
      const inner = document.getElementById('lawrevInner');
      if (!bar || !inner) return;
      const d = await fetchJson('https://cons-gg.porscher7791.workers.dev/lawrev', 15000);
      if (!d || !d.ok || !Array.isArray(d.items) || !d.items.length) return;
      const key = 'lawrev-dismissed:' + d.items.map(i => i.name + i.effective).join('|');
      try { if (localStorage.getItem(key)) return; } catch (e) {}
      inner.innerHTML = '<span>⚠️</span>' + d.items.map(i =>
        '<span><strong>' + esc(i.name) + '</strong> ' + esc(i.revision || '개정') +
        (i.kind === '시행예정' ? ' 시행예정' : '') +
        ' (공포 ' + esc(i.promulgated) + ' · 시행 ' + esc(i.effective) + ') ' +
        '<a href="' + safeUrl(i.url) + '" target="_blank" rel="noopener">원문 보기</a>' +
        (i.reason ? ' <button type="button" class="lawrev-reason-btn">개정이유</button></span>' +
          '<div class="lawrev-reason" hidden>' + esc(i.reason).replace(/\n/g, '<br>') + '</div>'
          : '</span>')
      ).join('<span aria-hidden="true">·</span>') +
      '<button type="button" class="lawrev-close" aria-label="알림 닫기">✕</button>';
      bar.classList.add('show');
      inner.querySelectorAll('.lawrev-reason-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const panel = btn.closest('span').nextElementSibling;
          if (panel) { panel.hidden = !panel.hidden; btn.textContent = panel.hidden ? '개정이유' : '개정이유 접기'; }
        });
      });
      inner.querySelector('.lawrev-close').addEventListener('click', () => {
        bar.classList.remove('show');
        try { localStorage.setItem(key, '1'); } catch (e) {}
      });
    } catch (e) { /* 알림 조회 실패 시 띠를 띄우지 않는다 */ }
  })();

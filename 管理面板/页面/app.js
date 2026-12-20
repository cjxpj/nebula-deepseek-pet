(async function () {
  const nebula = await window.__nebulaReady
  const api = nebula.apiPost
  const $ = (id) => document.getElementById(id)
  const qa = (sel, root) => Array.from((root || document).querySelectorAll(sel))
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

  const state = {
    tab: 'overview',
    status: null,
    templates: null,
    bubble: null,
    assets: null,
    audio: null,
    usage: null,
    usageSearch: '',
    bubblePage: -1,
    modal: null
  }

  let toastTimer = 0
  function toast(msg, isErr) {
    const el = $('pet-toast')
    el.textContent = msg
    el.className = 'pet-toast' + (isErr ? ' err' : '')
    el.style.display = 'block'
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { el.style.display = 'none' }, 3200)
  }

  async function call(type, data, opts) {
    try {
      const r = await api({ type, data: data || {} }, Object.assign({ noRetry: true }, opts || {}))
      if (r && r.status === 'error') throw new Error(r.error || '操作失败')
      return r || {}
    } catch (e) {
      toast(e && e.message ? e.message : String(e), true)
      throw e
    }
  }

  const toYuan = (wei) => ((Number(wei) || 0) / 1e8).toFixed(2)
  const badge = (text, cls) => `<span class="pet-badge ${cls || ''}">${esc(text)}</span>`
  const num = (v, d) => { const n = Number(v); return isFinite(n) ? n : d }

  function cfgVal(key, def) {
    if (!state.status || !state.status.配置) return def
    const v = state.status.配置[key]
    return v === undefined || v === '' ? def : v
  }
  function modelList() {
    if (!state.status || !state.status.模型) return []
    return state.status.模型.模型 || []
  }
  function accountList() {
    const snap = state.status && state.status.快照
    const acc = (snap && snap.账户) || {}
    return Object.keys(acc).map((id) => Object.assign({ id }, acc[id]))
  }

  async function loadStatus(silent) {
    try {
      state.status = await call('pet_status', {}, silent ? { timeout: 8000 } : {})
    } catch (e) { /* toast 已提示 */ }
  }

  // ===== 概览 =====
  function renderOverview() {
    const st = state.status
    if (!st) return '<div class="pet-empty">暂无状态</div>'
    const snap = st.快照 || {}
    const accounts = accountList()
    const peak = snap.峰谷 || {}
    const cards = accounts.map((a) => {
      const bal = a.余额微 >= 0 ? '¥' + esc(a.余额文 || toYuan(a.余额微)) : '—'
      const refresh = a.最近刷新 ? new Date(a.最近刷新 * 1000).toLocaleString() : '尚未刷新'
      const err = a.最近错误 ? `<div class="pet-hint" style="color:var(--nb-danger)">最近错误：${esc(a.最近错误)}</div>` : ''
      return `<div class="pet-card">
        <h3>${esc(a.名称 || a.id)} ${a.待核对 === true ? badge('待核对余额调整', 'warn') : ''}</h3>
        <div class="pet-big">${bal}</div>
        <div class="row"><span class="k">今日已用</span><span>¥${toYuan(a.今日已用微)}</span></div>
        <div class="row"><span class="k">近 7 天</span><span>¥${toYuan(a.近7微)}</span></div>
        <div class="row"><span class="k">最近刷新</span><span>${esc(refresh)}</span></div>
        ${err}
      </div>`
    }).join('')
    const perTurnTotal = (snap.每轮 || []).reduce((s, r) => s + (Number(r.金额微) || 0), 0)
    const perTurnToday = (snap.每轮 || []).filter((r) => String(r.时间 || '').slice(0, 10) === String(snap.今天 || '')).reduce((s, r) => s + (Number(r.金额微) || 0), 0)
    const options = accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.名称 || a.id)}</option>`).join('') || '<option value="deepseek">DeepSeek</option>'
    const peakText = peak.状态 ? `${peak.状态}（${peak.名称 || ''}）· ${peak.倒计时文 || '—'}后切换` : '—'
    return `
      <div class="pet-toolbar">
        <span>桌宠状态：${st.运行中 ? badge('运行中', 'ok') : badge('已停止')} ${st.刷新中 ? badge('刷新中', 'info') : ''}</span>
        <span class="spacer"></span>
        <button class="pet-btn primary" data-act="start">启动桌宠</button>
        <button class="pet-btn" data-act="stop">停止桌宠</button>
        <button class="pet-btn" data-act="refresh">立即刷新余额</button>
        <button class="pet-btn" data-act="open-usage">打开用量窗口</button>
      </div>
      <div class="pet-cards">
        <div class="pet-card"><h3>峰谷时段</h3><div class="pet-big" style="font-size:16px">${esc(peak.状态 || '空闲')} · ${esc(peak.名称 || '谷价')}</div><div class="pet-hint">${esc(peakText)}</div><div class="pet-hint">工作日 9:00–12:00、14:00–18:00 为高峰；周末全天谷价（北京时间）。</div></div>
        <div class="pet-card"><h3>本机模型估算（每轮上报）</h3><div class="row"><span class="k">今日</span><span>¥${toYuan(perTurnToday)}</span></div><div class="row"><span class="k">累计（${(snap.每轮 || []).length} 条）</span><span>¥${toYuan(perTurnTotal)}</span></div><div class="pet-hint">其它词库可调用 <code>$DeepSeek记账.报告消耗 金额 模型$</code> 上报每轮消耗。</div></div>
      </div>
      <div class="pet-section">
        <h3>账户</h3>
        ${accounts.length ? `<div class="pet-cards">${cards}</div>` : '<div class="pet-empty">还没有账户数据：请先在「模型与接口」填写 DeepSeek API Key 并刷新。</div>'}
      </div>
      <div class="pet-section">
        <h3>余额校正</h3>
        <div class="pet-hint">检测到充值 / 赠金时余额会上升并标记「待核对余额调整」；在这里填写当天实际累计消耗，校正后今日已用会直接设为该金额并清除待核对标记。</div>
        <div class="pet-grid3">
          <div class="pet-field"><span class="lbl">账户</span><select class="pet-select" id="correctAccount">${options}</select></div>
          <div class="pet-field"><span class="lbl">今日实际累计金额（元）</span><input class="pet-input" id="correctAmount" type="number" step="0.0001" placeholder="例如 1.23"></div>
          <div class="pet-field"><span class="lbl">&nbsp;</span><button class="pet-btn" data-act="correct">执行校正</button></div>
        </div>
      </div>`
  }

  // ===== 模型与接口 =====
  const emptyModel = () => ({ id: '', 名称: '', 内置: false, 启用: true, 凭据名: '', 币种: 'CNY', 接口地址: '', 请求头: '{"Authorization":"Bearer {key}"}', 余额路径: '', 余额减数路径: '', 余额乘数: '1', 探活地址: '', 预警开启: false, 预警阈值: '5', 预算开启: false, 预算金额: '10', 额度总量: '', 额度已用: '', 额度重置: '不重置', 单价缓存: '', 单价输入: '', 单价输出: '', 汇率: '7.2' })

  function renderModels() {
    const models = modelList()
    const creds = (state.status && state.status.凭据存在) || {}
    const list = models.map((m) => {
      const hasKey = creds[m.凭据名] === true || String(m.凭据名 || '') === ''
      const keyText = String(m.凭据名 || '') === '' ? '无需密钥' : (creds[m.凭据名] ? '密钥已配置' : '密钥未配置')
      const hasBal = m.接口地址 && m.余额路径
      const extra = `余额接口：${hasBal ? esc(m.接口地址) + ' → ' + esc(m.余额路径) : '无（仅探活 / 估算）'}`
      return `<div class="pet-item" data-model="${esc(m.id)}">
        <div class="main">
          <div class="name">${esc(m.名称 || m.id)} ${m.内置 ? badge('内置', 'info') : ''} ${m.启用 === false ? badge('已停用') : badge('启用', 'ok')} ${badge(keyText, hasKey ? 'ok' : 'err')}</div>
          <div class="sub">凭据名：${esc(m.凭据名 || '—')} · 币种：${esc(m.币种 || 'CNY')} · ${esc(extra)}</div>
        </div>
        <div class="ops">
          <button class="pet-btn sm" data-act="model-test" data-id="${esc(m.id)}">测试</button>
          <button class="pet-btn sm" data-act="model-edit" data-id="${esc(m.id)}">编辑</button>
          ${m.内置 ? '' : `<button class="pet-btn sm danger" data-act="model-delete" data-id="${esc(m.id)}">删除</button>`}
        </div>
      </div>`
    }).join('')
    return `
      <div class="pet-section">
        <h3>DeepSeek 内置密钥</h3>
        <div class="pet-grid2">
          <div class="pet-field"><span class="lbl">DEEPSEEK_API_KEY</span><input class="pet-input" id="dsKey" type="password" autocomplete="off" placeholder="sk-...（留空表示不修改）"></div>
          <div class="pet-field"><span class="lbl">&nbsp;</span><button class="pet-btn primary" data-act="save-ds-key">保存密钥并刷新</button></div>
        </div>
        <div class="pet-hint">密钥保存在 <code>private/DeepSeek记账/凭据.json</code>，模型配置里只保存凭据名。</div>
      </div>
      <div class="pet-toolbar"><span>共 ${models.length} 个模型</span><span class="spacer"></span><button class="pet-btn primary" data-act="model-add">新增模型</button></div>
      <div class="pet-list">${list || '<div class="pet-empty">还没有模型，点击「新增模型」从厂商模板开始。</div>'}</div>`
  }

  async function openModelModal(model) {
    if (!state.templates) {
      try {
        const r = await call('pet_templates', {})
        state.templates = r.templates || []
      } catch (e) { state.templates = [] }
    }
    const m = Object.assign(emptyModel(), model || {})
    const tplOpts = '<option value="">— 选择厂商模板 —</option>' + (state.templates || []).map((t) => `<option value="${esc(t.id)}">${esc(t.名称)}</option>`).join('')
    const modal = $('pet-modal')
    modal.innerHTML = `<div class="pet-dialog" role="dialog" aria-modal="true">
      <div class="pet-dialog-head"><span>${m.id ? '编辑模型' : '新增模型'}</span><button class="pet-btn sm" data-act="modal-close">×</button></div>
      <div class="pet-dialog-body">
        <div class="pet-field"><span class="lbl">厂商模板（选择后自动填入接口与字段，可再修改）</span><select class="pet-select" id="mTpl">${tplOpts}</select><span class="pet-hint" id="mTplNote"></span></div>
        <div class="pet-grid2">
          <div class="pet-field"><span class="lbl">名称</span><input class="pet-input" id="mName" value="${esc(m.名称)}" placeholder="例如 DeepSeek / OpenRouter"></div>
          <div class="pet-field"><span class="lbl">凭据名（凭据表键名，可留空）</span><input class="pet-input" id="mCred" value="${esc(m.凭据名)}" placeholder="例如 DEEPSEEK_API_KEY"></div>
        </div>
        <div class="pet-field"><span class="lbl">API 密钥（留空不修改）</span><input class="pet-input" id="mKey" type="password" autocomplete="off" placeholder="sk-..."></div>
        <div class="pet-grid3">
          <div class="pet-field"><span class="lbl">币种</span><input class="pet-input" id="mCur" value="${esc(m.币种)}"></div>
          <div class="pet-field"><span class="lbl">余额乘数</span><input class="pet-input" id="mScale" value="${esc(m.余额乘数)}" placeholder="1"></div>
          <div class="pet-field"><span class="lbl">启用</span><label class="pet-check"><input type="checkbox" id="mEnabled" ${m.启用 !== false ? 'checked' : ''}> 启用该模型</label></div>
        </div>
        <div class="pet-field"><span class="lbl">余额接口地址</span><input class="pet-input" id="mUrl" value="${esc(m.接口地址)}" placeholder="https://api.deepseek.com/user/balance"></div>
        <div class="pet-field"><span class="lbl">请求头 JSON（{key} 会替换为密钥）</span><input class="pet-input" id="mHeaders" value="${esc(m.请求头)}"></div>
        <div class="pet-grid2">
          <div class="pet-field"><span class="lbl">余额字段路径</span><input class="pet-input" id="mPath" value="${esc(m.余额路径)}" placeholder="balance_infos[0].total_balance"></div>
          <div class="pet-field"><span class="lbl">余额减数路径（可选，先做减法）</span><input class="pet-input" id="mSub" value="${esc(m.余额减数路径)}"></div>
        </div>
        <div class="pet-field"><span class="lbl">探活地址（无余额接口时验证 key）</span><input class="pet-input" id="mProbe" value="${esc(m.探活地址)}"></div>
        <div class="pet-grid2">
          <div class="pet-field"><span class="lbl">余额预警阈值</span><div class="pet-mod"><div class="mod-row"><label class="pet-check"><input type="checkbox" id="mAlert" ${m.预警开启 ? 'checked' : ''}> 开启</label><input class="pet-input mini" id="mAlertVal" value="${esc(m.预警阈值)}"></div></div></div>
          <div class="pet-field"><span class="lbl">今日预算金额</span><div class="pet-mod"><div class="mod-row"><label class="pet-check"><input type="checkbox" id="mBudget" ${m.预算开启 ? 'checked' : ''}> 开启</label><input class="pet-input mini" id="mBudgetVal" value="${esc(m.预算金额)}"></div></div></div>
        </div>
        <div class="pet-grid3">
          <div class="pet-field"><span class="lbl">额度总量（可选）</span><input class="pet-input" id="mQuotaTotal" value="${esc(m.额度总量)}"></div>
          <div class="pet-field"><span class="lbl">额度已用（可选）</span><input class="pet-input" id="mQuotaUsed" value="${esc(m.额度已用)}"></div>
          <div class="pet-field"><span class="lbl">额度重置</span><select class="pet-select" id="mQuotaReset"><option ${m.额度重置 === '不重置' ? 'selected' : ''}>不重置</option><option ${m.额度重置 === '每日' ? 'selected' : ''}>每日</option><option ${m.额度重置 === '每月' ? 'selected' : ''}>每月</option></select></div>
        </div>
        <div class="pet-hint">部分厂商不提供余额接口（模板会标注「无余额接口」），这类模型只做探活、余额显示「—」，可在面板做余额校正。</div>
      </div>
      <div class="pet-dialog-foot">
        <button class="pet-btn" data-act="modal-close">取消</button>
        <button class="pet-btn primary" data-act="model-save" data-id="${esc(m.id)}">保存</button>
      </div>
    </div>`
    modal.hidden = false
    state.modal = { type: 'model', id: m.id }
    $('mTpl').addEventListener('change', (ev) => {
      const t = (state.templates || []).find((x) => x.id === ev.target.value)
      if (!t) return
      if (!$('mName').value) $('mName').value = t.名称.replace(/（.*?）/g, '')
      $('mCur').value = t.币种 || 'CNY'
      $('mUrl').value = t.接口地址 || ''
      $('mHeaders').value = t.请求头 || '{}'
      $('mPath').value = t.余额路径 || ''
      $('mSub').value = t.余额减数路径 || ''
      $('mScale').value = t.余额乘数 || '1'
      $('mProbe').value = t.探活地址 || ''
      $('mTplNote').textContent = t.备注 || ''
    })
  }

  function closeModal() {
    $('pet-modal').hidden = true
    $('pet-modal').innerHTML = ''
    state.modal = null
  }

  // ===== 泡泡编辑 =====
  const MOD_TYPES = { text: '文本', link: '超链接', randomText: '随机语句', image: '图片', randomImage: '随机图片', balance: '余额', today: '今日已用', peak: '峰谷时段' }
  const newModule = (type) => {
    const base = { type, size: 13, color: '#334155', bg: '', bold: false, italic: false, underline: false, gradient: '' }
    if (type === 'text') base.text = '点点文字，改点什么～'
    if (type === 'link') { base.text = '打开 DeepSeek'; base.url = 'https://platform.deepseek.com' }
    if (type === 'randomText') base.items = [{ text: '随机台词一', weight: 1 }, { text: '随机台词二', weight: 1 }]
    if (type === 'image') { base.src = (state.assets && state.assets.泡泡图 && state.assets.泡泡图[0] && state.assets.泡泡图[0].path) || '资源/泡泡图/拍一拍.gif'; base.width = 150; base.height = 96 }
    if (type === 'randomImage') base.images = [{ src: '资源/泡泡图/拍一拍.gif', weight: 1 }, { src: '资源/泡泡图/钱.gif', weight: 1 }]
    if (type === 'balance') base.text = '余额 {balance}'
    if (type === 'today') base.text = '今日已用 {today}'
    if (type === 'peak') base.text = '{peak_state} · {peak_countdown}'
    return base
  }
  const newBubble = () => ({ id: 'b' + Date.now(), name: '新气泡', rows: [[newModule('text')]] })

  const bubbleRef = (kind, bi) => kind === 'first' ? state.bubble.首次 : state.bubble.再次[bi]
  const bubbleTypeCode = (kind, bi) => kind === 'first' ? 'first' : String(bi)

  function modEditor(kind, bi, ri, mi, m) {
    const type = m.type || 'text'
    const row = (inner) => `<div class="mod-row">${inner}</div>`
    const numIn = (field, val, w) => `<input class="pet-input mini" data-bind="mod" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-field="${field}" type="number" value="${esc(val)}" title="${field}">`
    const txtIn = (field, val, ph) => `<input class="pet-input" data-bind="mod" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-field="${field}" value="${esc(val)}" placeholder="${esc(ph || field)}">`
    const chk = (field, val, label) => `<label class="pet-check"><input type="checkbox" data-bind="mod" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-field="${field}" ${val ? 'checked' : ''}> ${label}</label>`
    const colorIn = (field, val) => `<input class="pet-color" type="color" data-bind="mod" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-field="${field}" value="${esc(val && /^#[0-9a-fA-F]{6}$/.test(val) ? val : '#334155')}">`
    let body = ''
    if (type === 'image') {
      body += row(txtIn('src', m.src, '图片路径') + txtIn('width', m.width, '宽') + txtIn('height', m.height, '高'))
    } else if (type === 'link') {
      body += row(txtIn('text', m.text, '链接文字') + txtIn('url', m.url, 'https://...'))
    } else if (type === 'randomText') {
      const items = m.items || []
      body += items.map((it, ii) => row(`<input class="pet-input" data-bind="item" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-ii="${ii}" data-field="text" value="${esc(it.text || '')}" placeholder="台词"><input class="pet-input mini" data-bind="item" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-ii="${ii}" data-field="weight" type="number" value="${esc(it.weight || 1)}" title="权重"><button class="pet-btn sm danger" data-act="rand-del" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-ii="${ii}">×</button>`)).join('')
      body += `<button class="pet-btn sm" data-act="rand-add" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-rtype="text">+ 台词</button>`
    } else if (type === 'randomImage') {
      const imgs = m.images || []
      body += imgs.map((it, ii) => row(`<input class="pet-input" data-bind="img" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-ii="${ii}" data-field="src" value="${esc(it.src || '')}" placeholder="图片路径"><input class="pet-input mini" data-bind="img" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-ii="${ii}" data-field="weight" type="number" value="${esc(it.weight || 1)}" title="权重"><button class="pet-btn sm danger" data-act="rand-del" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-ii="${ii}">×</button>`)).join('')
      body += `<button class="pet-btn sm" data-act="rand-add" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-rtype="image">+ 图片</button>`
    } else {
      body += row(txtIn('text', m.text, '文本，可用 {balance} {today} {peak_state} {peak_countdown} {cost}'))
    }
    if (type !== 'image' && type !== 'randomImage') {
      body += row(numIn('size', m.size) + colorIn('color', m.color) + `<input class="pet-input mini" data-bind="mod" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-field="bg" value="${esc(m.bg || '')}" placeholder="底色 #rrggbb" title="底色">` + chk('bold', m.bold, '粗') + chk('italic', m.italic, '斜') + chk('underline', m.underline, '下划线'))
      body += row(`<input class="pet-input" data-bind="mod" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" data-field="gradient" value="${esc(m.gradient || '')}" placeholder="渐变色（可选，如 #ff6b6b,#4d96ff）">`)
    }
    return `<div class="pet-mod" draggable="true" data-drag="mod" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}">
      <div class="mod-head"><span class="type">${esc(MOD_TYPES[type] || type)}</span><span class="grow"></span>
        <button class="pet-btn icon" data-act="mod-up" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" title="前移">←</button>
        <button class="pet-btn icon" data-act="mod-down" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" title="后移">→</button>
        <button class="pet-btn icon" data-act="mod-save-lib" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" title="存入库">☆</button>
        <button class="pet-btn icon danger" data-act="mod-del" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-mi="${mi}" title="删除">×</button>
      </div>${body}</div>`
  }

  function bubbleCard(kind, bi) {
    const b = bubbleRef(kind, bi)
    if (!b) return ''
    const rows = (b.rows || []).map((row, ri) => {
      const mods = (row || []).map((m, mi) => modEditor(kind, bi, ri, mi, m)).join('')
      const addBtns = Object.keys(MOD_TYPES).map((t) => `<button class="pet-btn sm" data-act="mod-add" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}" data-rtype="${t}">+${MOD_TYPES[t]}</button>`).join('')
      return `<div class="pet-row" data-drop="row" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}">
        <div class="pet-row-label"><span>第 ${ri + 1} 行</span>
          <span><button class="pet-btn icon" data-act="row-up" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}">↑</button><button class="pet-btn icon" data-act="row-down" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}">↓</button><button class="pet-btn icon danger" data-act="row-del" data-kind="${kind}" data-bi="${bi}" data-ri="${ri}">×</button></span>
        </div>
        ${mods}
        <div class="mod-row" style="flex-basis:100%">${addBtns}<button class="pet-btn sm" data-act="row-add" data-kind="${kind}" data-bi="${bi}">+ 新行</button></div>
      </div>`
    }).join('')
    const title = kind === 'first' ? '首次点击泡' : `再次点击 #${bi + 1}`
    return `<div class="pet-bubble-card">
      <div class="pet-bubble-head">
        <span class="title">${esc(title)}</span>
        ${kind === 'first' ? '' : `<input class="pet-input" style="max-width:180px" data-bind="bname" data-bi="${bi}" value="${esc(b.name || '')}" placeholder="气泡名称">
        <button class="pet-btn sm" data-act="bubble-up" data-bi="${bi}">上移</button>
        <button class="pet-btn sm" data-act="bubble-down" data-bi="${bi}">下移</button>
        <button class="pet-btn sm danger" data-act="bubble-del" data-bi="${bi}">删除气泡</button>`}
      </div>
      <div class="pet-bubble-editor">${rows || '<div class="pet-hint">还没有行，点击下面的按钮添加。</div>'}</div>
      ${kind === 'first' ? `<div class="pet-toolbar"><button class="pet-btn sm" data-act="row-add" data-kind="first" data-bi="0">+ 新行</button></div>` : ''}
    </div>`
  }

  function previewText(s) {
    const snap = (state.status && state.status.快照) || {}
    const acc = (snap.账户 && snap.账户.deepseek) || {}
    const peak = snap.峰谷 || {}
    const map = {
      balance: acc.余额文 || '—',
      today: toYuan(acc.今日已用微),
      today_amount: toYuan(acc.今日已用微),
      peak_state: peak.状态 || '空闲',
      peak_countdown: peak.倒计时文 || '—',
      peak_name: peak.名称 || '谷价',
      cost: '0.01'
    }
    return String(s || '').replace(/\{(\w+)\}/g, (m, k) => (map[k] !== undefined ? map[k] : m))
  }

  function renderBubblePreview() {
    const b = state.bubble && state.bubble.首次
    if (!b) return '<div class="pet-hint">没有首次点击泡</div>'
    const lines = (b.rows || []).map((row) => {
      const mods = (row || []).map((m) => {
        if (m.type === 'image' || m.type === 'randomImage') {
          const src = m.type === 'image' ? m.src : ((m.images && m.images[0] && m.images[0].src) || '')
          return `<span class="pet-hint">[图片 ${esc(src || '未选择')}]</span>`
        }
        let text = m.text || ''
        if (m.type === 'randomText') text = (m.items && m.items[0] && m.items[0].text) || ''
        text = previewText(text)
        const style = [`font-size:${num(m.size, 13)}px`, `color:${m.color || '#334155'}`]
        if (m.bg) style.push(`background:${m.bg}`, 'padding:1px 4px', 'border-radius:4px')
        if (m.bold) style.push('font-weight:700')
        if (m.italic) style.push('font-style:italic')
        if (m.underline) style.push('text-decoration:underline')
        if (m.gradient) style.push(`background:linear-gradient(90deg,${m.gradient})`, '-webkit-background-clip:text', 'color:transparent')
        return `<span style="${esc(style.join(';'))}">${esc(text || ' ')}</span>`
      }).join('')
      return `<div class="line">${mods}</div>`
    }).join('')
    return `<div class="pet-preview"><div class="pet-bubble-preview">${lines || '<span class="pet-hint">（空）</span>'}</div></div>`
  }

  function renderBubbles() {
    if (!state.bubble) return '<div class="pet-loading">正在加载泡泡配置…</div>'
    const lib = state.bubble.模块库 || []
    const libHtml = lib.length ? lib.map((m, i) => `<span class="pet-badge">${esc(MOD_TYPES[m.type] || m.type)}：${esc((m.text || (m.items && m.items[0] && m.items[0].text) || m.src || '').slice(0, 16))} <button class="pet-btn icon danger" data-act="lib-del" data-idx="${i}">×</button> <button class="pet-btn icon" data-act="lib-add" data-idx="${i}" title="添加到首次点击泡">+</button></span>`).join(' ') : '<span class="pet-hint">模块库为空；点击模块右上角 ☆ 可把常用模块存入模块库。</span>'
    return `
      <div class="pet-toolbar">
        <label class="pet-check"><input type="checkbox" id="bubbleQueue" ${cfgVal('点按推进队列', false) === true ? 'checked' : ''}> 点按角色推进队列（开启后点一下依次显示「再次点击」队列，最后收起；关闭时点角色回到首次点击泡）</label>
        <span class="spacer"></span>
        <button class="pet-btn" data-act="bubble-reload">重新加载</button>
        <button class="pet-btn primary" data-act="bubble-save">保存泡泡配置</button>
      </div>
      <div class="pet-hint">编辑左上方「首次点击泡」与「再次点击」队列；支持拖动模块到其它行（按行尾排序），也可以用 ← → 调整顺序。占位符：{balance} {today} {peak_state} {peak_countdown} {peak_name} {cost}。</div>
      ${renderBubblePreview()}
      ${bubbleCard('first', 0)}
      ${(state.bubble.再次 || []).map((b, i) => bubbleCard('again', i)).join('')}
      <div class="pet-toolbar"><button class="pet-btn" data-act="bubble-add">+ 新增再次点击气泡</button></div>
      <div class="pet-section"><h3>模块库</h3><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${libHtml}</div></div>`
  }

  function refreshBubblePreview() {
    const box = document.querySelector('.pet-preview')
    if (box) box.outerHTML = renderBubblePreview()
  }

  // ===== 提醒 =====
  function renderRemind() {
    return `
      <div class="pet-section">
        <h3>每轮消耗提示</h3>
        <div class="pet-grid3">
          <label class="pet-check"><input type="checkbox" id="rPerOn" ${cfgVal('每轮消耗开关', true) === true ? 'checked' : ''}> 开启每轮消耗提示</label>
          <div class="pet-field"><span class="lbl">自动关闭秒数（0 = 不自动关闭）</span><input class="pet-input" id="rPerSec" type="number" value="${esc(cfgVal('每轮自动关闭秒', 8))}"></div>
        </div>
        <div class="pet-field"><span class="lbl">自定义每轮消耗内容（可用 {cost} {balance} {today}）</span><textarea class="pet-textarea" id="rPerText" placeholder="留空使用默认：本轮消耗 ¥{cost} · 余额 ¥{balance}">${esc(cfgVal('每轮自定义', ''))}</textarea></div>
      </div>
      <div class="pet-section">
        <h3>余额预警</h3>
        <div class="pet-grid3">
          <label class="pet-check"><input type="checkbox" id="rAlertOn" ${cfgVal('预警开启', false) === true ? 'checked' : ''}> 开启余额预警</label>
          <div class="pet-field"><span class="lbl">预警阈值（元）</span><input class="pet-input" id="rAlertVal" type="number" step="0.01" value="${esc(cfgVal('预警阈值', '5'))}"></div>
          <div class="pet-field"><span class="lbl">自动关闭秒数</span><input class="pet-input" id="rAlertSec" type="number" value="${esc(cfgVal('预警自动关闭秒', 15))}"></div>
        </div>
        <div class="pet-field"><span class="lbl">自定义预警内容（可用 {balance}）</span><textarea class="pet-textarea" id="rAlertText" placeholder="留空使用默认：余额不足啦！当前 ¥{balance}，低于预警线…">${esc(cfgVal('预警自定义', ''))}</textarea></div>
        <div class="pet-hint">其他厂商模型的预警开关与阈值在「模型与接口 → 编辑模型」里单独设置。</div>
      </div>
      <div class="pet-section">
        <h3>今日预算</h3>
        <div class="pet-grid3">
          <label class="pet-check"><input type="checkbox" id="rBudgetOn" ${cfgVal('预算开启', false) === true ? 'checked' : ''}> 开启今日预算</label>
          <div class="pet-field"><span class="lbl">预算金额（元）</span><input class="pet-input" id="rBudgetVal" type="number" step="0.01" value="${esc(cfgVal('预算金额', '10'))}"></div>
          <div class="pet-field"><span class="lbl">自动关闭秒数</span><input class="pet-input" id="rBudgetSec" type="number" value="${esc(cfgVal('预算自动关闭秒', 15))}"></div>
        </div>
        <div class="pet-field"><span class="lbl">自定义预算内容（可用 {today}）</span><textarea class="pet-textarea" id="rBudgetText" placeholder="留空使用默认：今日已用 ¥{today}，达到预算…">${esc(cfgVal('预算自定义', ''))}</textarea></div>
      </div>
      <div class="pet-section">
        <h3>任务结束音</h3>
        <div class="pet-field"><span class="lbl">每轮消耗提示 / 任务结束时播放</span>
          <select class="pet-select" id="rEndSound">
            ${['经验球', '任务结束A', '关闭'].map((n) => `<option ${cfgVal('任务结束音', '经验球') === n ? 'selected' : ''}>${n}</option>`).join('')}
            ${((state.audio && state.audio.片段) || []).map((c) => `<option ${cfgVal('任务结束音', '经验球') === c.名称 ? 'selected' : ''}>${esc(c.名称)}</option>`).join('')}
          </select>
        </div>
        <div class="pet-toolbar"><span class="spacer"></span><button class="pet-btn primary" data-act="save-remind">保存提醒设置</button></div>
      </div>`
  }

  // ===== 外观与音效 =====
  function renderAppearance() {
    const assets = state.assets || { 角色: [], 泡泡图: [], 音效: [] }
    const audioCfg = (state.audio && state.audio.配置) || { 组: {}, 片段: [] }
    const groups = audioCfg.组 || {}
    const clips = audioCfg.片段 || []
    const clipOptions = (sel) => '<option value="">（空 / 静音）</option>' + clips.map((c) => `<option value="${esc(c.名称)}" ${sel === c.名称 ? 'selected' : ''}>${esc(c.名称)}</option>`).join('')
    const groupNames = Object.keys(groups)
    const groupList = groupNames.map((g) => `<div class="pet-item">
        <div class="main"><div class="name">${esc(g)}</div><div class="sub">按压：${esc(groups[g].按压 || '（空）')} · 松开：${esc(groups[g].松开 || '（空）')}</div></div>
        <div class="ops"><button class="pet-btn sm danger" data-act="audio-group-del" data-name="${esc(g)}">删除</button></div></div>`).join('')
    const audioGroupOpts = ['小黄鸭', '音效1', '关闭'].map((n) => `<option ${cfgVal('音效组', '小黄鸭') === n ? 'selected' : ''}>${n}</option>`).join('') + groupNames.map((g) => `<option ${cfgVal('音效组', '小黄鸭') === g ? 'selected' : ''}>${esc(g)}</option>`).join('')
    const roleList = (assets.角色 || []).map((f) => `<span class="pet-badge">${esc(f.name)} <button class="pet-btn icon danger" data-act="asset-del" data-kind="role" data-name="${esc(f.name)}">×</button></span>`).join(' ') || '<span class="pet-hint">还没有上传角色图</span>'
    const bubbleImgs = (assets.泡泡图 || []).map((f) => `<span class="pet-badge">${esc(f.name)} <button class="pet-btn icon danger" data-act="asset-del" data-kind="bubble" data-name="${esc(f.name)}">×</button></span>`).join(' ') || '<span class="pet-hint">还没有上传泡泡配图</span>'
    const clipList = clips.map((c) => `<span class="pet-badge">${esc(c.名称)} <button class="pet-btn icon" data-act="audio-try" data-name="${esc(c.名称)}" title="试听">▶</button> <button class="pet-btn icon danger" data-act="audio-clip-del" data-name="${esc(c.名称)}">×</button></span>`).join(' ') || '<span class="pet-hint">还没有导入自定义音频片段</span>'
    return `
      <div class="pet-section">
        <h3>外观与交互</h3>
        <div class="pet-grid3">
          <div class="pet-field"><span class="lbl">大小（60–160，%）：<b id="apSizeLabel">${esc(cfgVal('大小', 80))}</b></span><input type="range" id="apSize" min="60" max="160" step="5" value="${esc(cfgVal('大小', 80))}"></div>
          <div class="pet-field"><span class="lbl">吸附区（像素，靠边多少距离内吸附）</span><input class="pet-input" id="apZone" type="number" value="${esc(cfgVal('吸附区', 48))}"></div>
          <div class="pet-field"><span class="lbl">吸附边距（贴边留白像素）</span><input class="pet-input" id="apMargin" type="number" value="${esc(cfgVal('吸附边距', 24))}"></div>
        </div>
        <div class="pet-grid3">
          <label class="pet-check"><input type="checkbox" id="apScrollGap" ${cfgVal('避让滚动条', false) === true ? 'checked' : ''}> 避让滚动条</label>
          <div class="pet-field"><span class="lbl">避让宽度（像素）</span><input class="pet-input" id="apScrollGapPx" type="number" value="${esc(cfgVal('滚动条宽度', 17))}"></div>
          <label class="pet-check"><input type="checkbox" id="apSnap" ${cfgVal('吸附', true) === true ? 'checked' : ''}> 启用四边吸附</label>
          <label class="pet-check"><input type="checkbox" id="apFree" ${cfgVal('自由摆放', false) === true ? 'checked' : ''}> 自由摆放（关闭吸附）</label>
          <label class="pet-check"><input type="checkbox" id="apGear" ${cfgVal('显示菜单按钮', false) === true ? 'checked' : ''}> 显示菜单按钮（右键始终可唤出菜单）</label>
        </div>
        <div class="pet-grid3">
          <div class="pet-field"><span class="lbl">泡泡字号</span><input class="pet-input" id="apFont" type="number" value="${esc(cfgVal('字号', 13))}"></div>
          <div class="pet-field"><span class="lbl">峰谷文案样式</span><select class="pet-select" id="apPeak"><option ${cfgVal('峰谷样式', '标准') === '标准' ? 'selected' : ''}>标准</option><option ${cfgVal('峰谷样式', '标准') === '梁文峰谷' ? 'selected' : ''}>梁文峰谷</option><option ${cfgVal('峰谷样式', '标准') === '!?强强?!' ? 'selected' : ''}>!?强强?!</option><option ${cfgVal('峰谷样式', '标准') === '简洁' ? 'selected' : ''}>简洁</option></select></div>
          <label class="pet-check"><input type="checkbox" id="apBubbleOn" ${cfgVal('泡泡开关', true) === true ? 'checked' : ''}> 启用点击泡泡</label>
        </div>
        <div class="pet-toolbar"><span class="spacer"></span><button class="pet-btn primary" data-act="save-appearance">保存外观设置</button></div>
      </div>
      <div class="pet-section">
        <h3>音效</h3>
        <div class="pet-grid3">
          <label class="pet-check"><input type="checkbox" id="apSoundOn" ${cfgVal('音效开关', true) === true ? 'checked' : ''}> 开启音效</label>
          <div class="pet-field"><span class="lbl">音量（0–100）</span><input class="pet-input" id="apVol" type="number" min="0" max="100" value="${esc(cfgVal('音量', 70))}"></div>
          <div class="pet-field"><span class="lbl">按压 / 松开音效组</span><select class="pet-select" id="apSoundGroup">${audioGroupOpts}</select></div>
        </div>
        <div class="pet-field"><span class="lbl">任务结束音</span>
          <select class="pet-select" id="apEndSound">
            ${['经验球', '任务结束A', '关闭'].map((n) => `<option ${cfgVal('任务结束音', '经验球') === n ? 'selected' : ''}>${n}</option>`).join('')}
            ${clips.map((c) => `<option ${cfgVal('任务结束音', '经验球') === c.名称 ? 'selected' : ''}>${esc(c.名称)}</option>`).join('')}
          </select>
        </div>
        <div class="pet-toolbar"><span class="spacer"></span><button class="pet-btn" data-act="audio-try" data-name="鸭_按下">试听鸭按下</button><button class="pet-btn" data-act="audio-try" data-name="鸭_松开">试听鸭松开</button><button class="pet-btn" data-act="audio-try" data-name="经验球">试听经验球</button><button class="pet-btn primary" data-act="save-appearance">保存音效设置</button></div>
        <div class="pet-hint">音效组选「小黄鸭」「音效1」「关闭」或下面新增的自定义音效组。自定义音效组由「音频片段」组合而来。</div>
        <div class="pet-list">${groupList || '<div class="pet-hint">还没有自定义音效组</div>'}</div>
        <div class="pet-grid3">
          <div class="pet-field"><span class="lbl">新音效组名称</span><input class="pet-input" id="agName" placeholder="例如 我的提示音"></div>
          <div class="pet-field"><span class="lbl">按压片段</span><select class="pet-select" id="agPress">${clipOptions('')}</select></div>
          <div class="pet-field"><span class="lbl">松开片段</span><select class="pet-select" id="agRelease">${clipOptions('')}</select></div>
        </div>
        <div class="pet-toolbar"><span class="spacer"></span><button class="pet-btn" data-act="audio-group-save">保存音效组</button></div>
      </div>
      <div class="pet-section">
        <h3>角色</h3>
        <div class="pet-hint">当前角色：${esc(cfgVal('角色图', '') || '默认鲸鱼')}</div>
        <div class="pet-toolbar">
          <input type="file" id="roleFile" accept="image/png,image/jpeg,image/gif" hidden>
          <button class="pet-btn" data-act="pick-role">上传自定义角色图</button>
          <button class="pet-btn" data-act="reset-role">恢复默认鲸鱼</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${roleList}</div>
      </div>
      <div class="pet-section">
        <h3>音频片段</h3>
        <div class="pet-toolbar">
          <input type="file" id="audioFile" accept="audio/*" hidden>
          <button class="pet-btn" data-act="pick-audio">导入音频片段</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${clipList}</div>
        <div class="pet-hint">支持 wav / mp3（Windows 走 MCI，wav 可直接播放；Linux / macOS 需要系统播放器）。当前版本导入后直接作为完整片段使用，不做可视化裁剪。</div>
      </div>
      <div class="pet-section">
        <h3>泡泡图库</h3>
        <div class="pet-toolbar">
          <input type="file" id="bubbleImgFile" accept="image/png,image/jpeg,image/gif" hidden>
          <button class="pet-btn" data-act="pick-bubble-img">上传泡泡配图</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${bubbleImgs}</div>
      </div>`
  }

  // ===== 用量记录 =====
  function renderUsage() {
    if (!state.usage) return '<div class="pet-loading">正在加载用量账本…</div>'
    const snap = state.usage.快照 || {}
    const acc = snap.账户 || {}
    const today = snap.今天 || ''
    const kw = (state.usageSearch || '').trim().toLowerCase()
    const rows = []
    Object.keys(acc).forEach((id) => {
      const a = acc[id] || {}
      ;(a.记录 || []).forEach((r) => rows.push(Object.assign({ 账户: a.名称 || id, 模型: a.名称 || id }, r)))
    })
    ;(snap.每轮 || []).forEach((r) => rows.push(Object.assign({ 账户: '每轮上报', 类型: '每轮', 名称: r.模型 || '本机估算' }, r)))
    rows.sort((a, b) => (Number(b.秒) || 0) - (Number(a.秒) || 0))
    const filtered = kw ? rows.filter((r) => `${r.时间 || ''} ${r.名称 || ''} ${r.类型 || ''} ${r.账户 || ''}`.toLowerCase().includes(kw)) : rows
    const shown = filtered.slice(0, 300)
    const detail = shown.map((r) => {
      const w = Number(r.金额微) || 0
      const sign = (r.类型 === '充值' || r.类型 === '每轮') ? '+' : (w < 0 ? '-' : (r.类型 === '消费' ? '-' : ''))
      return `${r.时间 || ''}  ${r.名称 || ''}  ${r.类型 || ''}  ${sign}¥${(Math.abs(w) / 1e8).toFixed(2)}  [${r.账户 || ''}]`
    }).join('\n') || '（暂无记录）'
    const accCards = Object.keys(acc).map((id) => {
      const a = acc[id] || {}
      const daily = a.每日 || {}
      const days = Object.keys(daily).sort().reverse().slice(0, 30)
      const dayLines = days.map((d) => `${d}  ¥${toYuan(daily[d])}`).join('\n') || '（暂无逐日记录）'
      return `<div class="pet-section">
        <h3>${esc(a.名称 || id)} ${a.待核对 ? badge('待核对余额调整', 'warn') : ''}</h3>
        <div class="pet-grid3">
          <div class="pet-card"><div class="row"><span class="k">今日已用</span><span>¥${toYuan(a.今日已用微)}</span></div></div>
          <div class="pet-card"><div class="row"><span class="k">近 7 天</span><span>¥${toYuan(a.近7微)}</span></div></div>
          <div class="pet-card"><div class="row"><span class="k">当前余额</span><span>${a.余额微 >= 0 ? '¥' + esc(a.余额文 || toYuan(a.余额微)) : '—'}</span></div></div>
        </div>
        <div class="pet-usage-line">${esc(dayLines)}</div>
      </div>`
    }).join('')
    const perTurnByModel = {}
    ;(snap.每轮 || []).forEach((r) => {
      const m = r.模型 || '未知'
      perTurnByModel[m] = (perTurnByModel[m] || 0) + (Number(r.金额微) || 0)
    })
    const perTurnLines = Object.keys(perTurnByModel).map((m) => `${m}: ¥${toYuan(perTurnByModel[m])}`).join('\n') || '（暂无每轮上报）'
    return `
      <div class="pet-toolbar">
        <input class="pet-input" id="usageSearch" value="${esc(state.usageSearch)}" placeholder="按日期或模型搜索，例如 2026-12 或 DeepSeek">
        <button class="pet-btn primary" data-act="usage-refresh">刷新账本</button>
        <button class="pet-btn" data-act="open-usage">打开原生用量窗口</button>
      </div>
      ${accCards || '<div class="pet-empty">还没有账户数据。</div>'}
      <div class="pet-section"><h3>本机模型估算（每轮上报）</h3><div class="pet-usage-line">${esc(perTurnLines)}</div></div>
      <div class="pet-section">
        <h3>明细（${filtered.length} 条，显示最近 ${shown.length} 条）</h3>
        <div class="pet-usage-line">${esc(detail)}</div>
      </div>`
  }

  // ===== 渲染入口 =====
  function render() {
    qa('.pet-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab))
    const box = $('body')
    if (state.tab === 'overview') box.innerHTML = renderOverview()
    else if (state.tab === 'models') box.innerHTML = renderModels()
    else if (state.tab === 'bubbles') box.innerHTML = renderBubbles()
    else if (state.tab === 'remind') box.innerHTML = renderRemind()
    else if (state.tab === 'appearance') box.innerHTML = renderAppearance()
    else if (state.tab === 'usage') box.innerHTML = renderUsage()
    bindRendered()
  }

  function bindRendered() {
    const size = $('apSize')
    if (size) size.addEventListener('input', () => { $('apSizeLabel').textContent = size.value })
    const search = $('usageSearch')
    if (search) search.addEventListener('input', () => {
      state.usageSearch = search.value
      const box = $('body')
      const pos = box.scrollTop
      box.innerHTML = renderUsage()
      bindRendered()
      box.scrollTop = pos
      const s2 = $('usageSearch'); if (s2) { s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length) }
    })
    const roleFile = $('roleFile')
    if (roleFile) roleFile.addEventListener('change', () => uploadFile(roleFile, 'role'))
    const audioFile = $('audioFile')
    if (audioFile) audioFile.addEventListener('change', () => uploadFile(audioFile, 'audio'))
    const bubbleFile = $('bubbleImgFile')
    if (bubbleFile) bubbleFile.addEventListener('change', () => uploadFile(bubbleFile, 'bubble'))
  }

  function readBase64(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader()
      fr.onload = () => {
        const s = String(fr.result || '')
        resolve(s.includes(',') ? s.slice(s.indexOf(',') + 1) : s)
      }
      fr.onerror = () => reject(fr.error || new Error('读取文件失败'))
      fr.readAsDataURL(file)
    })
  }

  async function uploadFile(input, kind) {
    const file = input.files && input.files[0]
    if (!file) return
    try {
      toast('正在上传 ' + file.name + ' …')
      const b64 = await readBase64(file)
      const r = await call('pet_asset_upload', { 类型: kind, 名称: file.name, 数据: b64, 显示名: file.name })
      toast('已保存：' + (r.路径 || file.name))
      input.value = ''
      if (kind === 'audio' || kind === 'role' || kind === 'bubble') await reloadAssets()
      await loadStatus()
      if (state.tab === 'appearance') render()
      if (kind === 'role') $('body').innerHTML = renderAppearance(), bindRendered()
    } catch (e) { /* 已提示 */ }
  }

  async function reloadAssets() {
    try {
      const r = await call('pet_assets', {})
      state.assets = { 角色: r.角色 || [], 泡泡图: r.泡泡图 || [], 音效: r.音效 || [] }
      state.audio = { 配置: r.音效配置 || { 组: {}, 片段: [] } }
    } catch (e) { /* 已提示 */ }
  }

  async function switchTab(tab) {
    state.tab = tab
    if (tab === 'overview') await loadStatus()
    else if (tab === 'models') await loadStatus()
    else if (tab === 'bubbles') {
      try {
        const r = await call('pet_bubble_get', {})
        state.bubble = r.泡泡 || { 首次: { id: '首次', rows: [] }, 再次: [], 模块库: [] }
        state.assets = state.assets || { 泡泡图: [] }
        await reloadAssets()
        if (!state.status) await loadStatus()
      } catch (e) { state.bubble = state.bubble || { 首次: { id: '首次', rows: [] }, 再次: [], 模块库: [] } }
    } else if (tab === 'remind') {
      if (!state.status) await loadStatus()
      await reloadAssets()
    } else if (tab === 'appearance') {
      if (!state.status) await loadStatus()
      await reloadAssets()
    } else if (tab === 'usage') {
      try {
        const r = await call('pet_usage', {})
        state.usage = { 快照: r.快照 || {} }
        if (!state.status) await loadStatus()
      } catch (e) { /* 已提示 */ }
    }
    render()
  }

  // 通用事件分派
  document.addEventListener('click', async (ev) => {
    const t = ev.target.closest('[data-act]')
    if (!t) return
    const act = t.dataset.act
    const ds = t.dataset
    try {
      if (act === 'start') { await call('pet_start', {}); toast('桌宠已启动'); await loadStatus(); render() }
      else if (act === 'stop') { await call('pet_stop', {}); toast('桌宠已停止'); await loadStatus(); render() }
      else if (act === 'refresh') { await call('pet_refresh', {}); toast('已请求刷新余额'); setTimeout(async () => { await loadStatus(); if (state.tab === 'overview') render() }, 1800) }
      else if (act === 'open-usage') { await call('pet_open_usage', {}) }
      else if (act === 'correct') {
        const account = $('correctAccount').value
        const amount = $('correctAmount').value.trim()
        if (!amount) { toast('请填写实际累计金额', true); return }
        await call('pet_correct', { 账户: account, 金额: amount })
        toast('已校正今日已用')
        $('correctAmount').value = ''
        await loadStatus(); render()
      }
      else if (act === 'save-ds-key') {
        const key = $('dsKey').value.trim()
        if (!key) { toast('请输入 API Key', true); return }
        await call('pet_save_credentials', { 凭据: { DEEPSEEK_API_KEY: key } })
        await call('pet_refresh', {})
        toast('已保存 DeepSeek API Key 并刷新')
        $('dsKey').value = ''
        setTimeout(async () => { await loadStatus(); render() }, 1500)
      }
      else if (act === 'model-add') { await openModelModal(null) }
      else if (act === 'model-edit') {
        const m = modelList().find((x) => x.id === ds.id)
        if (m) await openModelModal(m)
      }
      else if (act === 'model-delete') {
        if (!confirm('确定删除该模型？')) return
        await call('pet_model_delete', { id: ds.id })
        toast('已删除模型')
        await loadStatus(); render()
      }
      else if (act === 'model-test') {
        toast('正在测试连通性…')
        const r = await call('pet_model_test', { id: ds.id }, { timeout: 30000 })
        const res = r.结果 || {}
        if (res.成功) toast('测试成功：' + (res.余额文 !== undefined && res.余额文 !== '' ? '余额 ' + res.余额文 : (res.信息 || '连通正常')))
        else toast('测试失败：' + (res.错误 || res.信息 || '未知错误'), true)
      }
      else if (act === 'model-save') {
        const model = {
          id: ds.id || '',
          名称: $('mName').value.trim(),
          启用: $('mEnabled').checked,
          凭据名: $('mCred').value.trim(),
          币种: $('mCur').value.trim() || 'CNY',
          接口地址: $('mUrl').value.trim(),
          请求头: $('mHeaders').value.trim() || '{}',
          余额路径: $('mPath').value.trim(),
          余额减数路径: $('mSub').value.trim(),
          余额乘数: $('mScale').value.trim() || '1',
          探活地址: $('mProbe').value.trim(),
          预警开启: $('mAlert').checked,
          预警阈值: $('mAlertVal').value.trim() || '5',
          预算开启: $('mBudget').checked,
          预算金额: $('mBudgetVal').value.trim() || '10',
          额度总量: $('mQuotaTotal').value.trim(),
          额度已用: $('mQuotaUsed').value.trim(),
          额度重置: $('mQuotaReset').value
        }
        const key = $('mKey').value.trim()
        if (!model.名称) { toast('请填写模型名称', true); return }
        if (key && model.凭据名) await call('pet_save_credentials', { 凭据: { [model.凭据名]: key } })
        await call('pet_model_save', { 模型: model })
        closeModal()
        toast('模型已保存')
        await loadStatus(); render()
      }
      else if (act === 'modal-close') { closeModal() }
      else if (act === 'bubble-reload') { await switchTab('bubbles'); toast('已重新加载泡泡配置') }
      else if (act === 'bubble-save') {
        const patch = {}
        const cfgPatch = { 点按推进队列: $('bubbleQueue').checked }
        await call('pet_save_config', { 补丁: cfgPatch })
        await call('pet_bubble_save', { 泡泡: state.bubble })
        await call('pet_refresh', {})
        toast('泡泡配置已保存')
        await loadStatus()
      }
      else if (act === 'bubble-add') {
        state.bubble.再次 = state.bubble.再次 || []
        state.bubble.再次.push(newBubble())
        refreshBubbles()
      }
      else if (act === 'bubble-del') {
        state.bubble.再次.splice(Number(ds.bi), 1)
        refreshBubbles()
      }
      else if (act === 'bubble-up' || act === 'bubble-down') {
        const i = Number(ds.bi), arr = state.bubble.再次
        const j = act === 'bubble-up' ? i - 1 : i + 1
        if (j >= 0 && j < arr.length) { const x = arr[i]; arr[i] = arr[j]; arr[j] = x }
        refreshBubbles()
      }
      else if (act === 'row-add') {
        const b = bubbleRef(ds.kind === 'first' ? 'first' : 'again', Number(ds.bi))
        b.rows = b.rows || []
        b.rows.push([newModule('text')])
        refreshBubbles()
      }
      else if (act === 'row-del') {
        const b = bubbleRef(ds.kind === 'first' ? 'first' : 'again', Number(ds.bi))
        b.rows.splice(Number(ds.ri), 1)
        refreshBubbles()
      }
      else if (act === 'row-up' || act === 'row-down') {
        const b = bubbleRef(ds.kind === 'first' ? 'first' : 'again', Number(ds.bi))
        const i = Number(ds.ri), j = act === 'row-up' ? i - 1 : i + 1
        if (j >= 0 && j < b.rows.length) { const x = b.rows[i]; b.rows[i] = b.rows[j]; b.rows[j] = x }
        refreshBubbles()
      }
      else if (act === 'mod-add') {
        const b = bubbleRef(ds.kind === 'first' ? 'first' : 'again', Number(ds.bi))
        b.rows[Number(ds.ri)].push(newModule(ds.rtype))
        refreshBubbles()
      }
      else if (act === 'mod-del') {
        const b = bubbleRef(ds.kind === 'first' ? 'first' : 'again', Number(ds.bi))
        b.rows[Number(ds.ri)].splice(Number(ds.mi), 1)
        refreshBubbles()
      }
      else if (act === 'mod-up' || act === 'mod-down') {
        const b = bubbleRef(ds.kind === 'first' ? 'first' : 'again', Number(ds.bi))
        const row = b.rows[Number(ds.ri)]
        const i = Number(ds.mi), j = act === 'mod-up' ? i - 1 : i + 1
        if (j >= 0 && j < row.length) { const x = row[i]; row[i] = row[j]; row[j] = x }
        refreshBubbles()
      }
      else if (act === 'mod-save-lib') {
        const b = bubbleRef(ds.kind === 'first' ? 'first' : 'again', Number(ds.bi))
        const m = b.rows[Number(ds.ri)][Number(ds.mi)]
        state.bubble.模块库 = state.bubble.模块库 || []
        state.bubble.模块库.push(JSON.parse(JSON.stringify(m)))
        toast('已存入模块库')
        refreshBubbles()
      }
      else if (act === 'lib-del') {
        state.bubble.模块库.splice(Number(ds.idx), 1)
        refreshBubbles()
      }
      else if (act === 'lib-add') {
        const m = state.bubble.模块库[Number(ds.idx)]
        const target = state.bubble.首次
        target.rows = target.rows || []
        if (!target.rows.length) target.rows.push([])
        target.rows[target.rows.length - 1].push(JSON.parse(JSON.stringify(m)))
        toast('已添加到首次点击泡最后一行')
        refreshBubbles()
      }
      else if (act === 'rand-add' || act === 'rand-del') {
        const b = bubbleRef(ds.kind === 'first' ? 'first' : 'again', Number(ds.bi))
        const m = b.rows[Number(ds.ri)][Number(ds.mi)]
        if (ds.rtype === 'image') {
          m.images = m.images || []
          m.images.push({ src: '资源/泡泡图/钱.gif', weight: 1 })
        } else if (act === 'rand-add') {
          m.items = m.items || []
          m.items.push({ text: '新台词', weight: 1 })
        } else {
          const arr = m.images || m.items || []
          arr.splice(Number(ds.ii), 1)
        }
        refreshBubbles()
      }
      else if (act === 'save-remind') {
        const patch = {
          每轮消耗开关: $('rPerOn').checked,
          每轮自动关闭秒: Number($('rPerSec').value) || 0,
          每轮自定义: $('rPerText').value,
          预警开启: $('rAlertOn').checked,
          预警阈值: $('rAlertVal').value.trim() || '5',
          预警自动关闭秒: Number($('rAlertSec').value) || 15,
          预警自定义: $('rAlertText').value,
          预算开启: $('rBudgetOn').checked,
          预算金额: $('rBudgetVal').value.trim() || '10',
          预算自动关闭秒: Number($('rBudgetSec').value) || 15,
          预算自定义: $('rBudgetText').value,
          任务结束音: $('rEndSound').value
        }
        await call('pet_save_config', { 补丁: patch })
        toast('提醒设置已保存')
        await loadStatus()
      }
      else if (act === 'save-appearance') {
        const patch = {
          大小: Number($('apSize').value) || 100,
          吸附: $('apSnap').checked,
          自由摆放: $('apFree').checked,
          显示菜单按钮: $('apGear').checked,
          吸附区: Number($('apZone').value) || 48,
          吸附边距: Number($('apMargin').value) || 24,
          避让滚动条: $('apScrollGap').checked,
          滚动条宽度: Number($('apScrollGapPx').value) || 17,
          字号: Number($('apFont').value) || 13,
          峰谷样式: $('apPeak').value,
          泡泡开关: $('apBubbleOn').checked,
          音效开关: $('apSoundOn').checked,
          音量: Number($('apVol').value) || 70,
          音效组: $('apSoundGroup').value,
          任务结束音: $('apEndSound').value
        }
        await call('pet_save_config', { 补丁: patch })
        toast('外观与音效设置已保存')
        await loadStatus()
      }
      else if (act === 'pick-role') { $('roleFile').click() }
      else if (act === 'pick-audio') { $('audioFile').click() }
      else if (act === 'pick-bubble-img') { $('bubbleImgFile').click() }
      else if (act === 'reset-role') { await call('pet_role_reset', {}); toast('已恢复默认鲸鱼'); await loadStatus(); await reloadAssets(); render() }
      else if (act === 'asset-del') {
        if (!confirm('确定删除 ' + ds.name + '？')) return
        await call('pet_asset_delete', { 类型: ds.kind, 名称: ds.name })
        toast('已删除')
        await loadStatus(); await reloadAssets(); render()
      }
      else if (act === 'audio-try') {
        const r = await call('pet_audio_try', { 名称: ds.name })
        if (!r.结果 || !r.结果.成功) toast('试听失败', true)
      }
      else if (act === 'audio-clip-del') {
        const cfg = state.audio.配置 || { 组: {}, 片段: [] }
        cfg.片段 = (cfg.片段 || []).filter((c) => c.名称 !== ds.name)
        await call('pet_audio_save', { 配置: cfg })
        toast('已移除音频片段索引')
        await reloadAssets(); render()
      }
      else if (act === 'audio-group-save') {
        const name = $('agName').value.trim()
        if (!name) { toast('请填写音效组名称', true); return }
        const cfg = state.audio.配置 || { 组: {}, 片段: [] }
        cfg.组 = cfg.组 || {}
        cfg.组[name] = { 按压: $('agPress').value ? '音效/' + resolutionClipPath(cfg, $('agPress').value) : '', 松开: $('agRelease').value ? '音效/' + resolutionClipPath(cfg, $('agRelease').value) : '' }
        await call('pet_audio_save', { 配置: cfg })
        toast('音效组已保存')
        await reloadAssets(); render()
      }
      else if (act === 'audio-group-del') {
        const cfg = state.audio.配置 || { 组: {}, 片段: [] }
        cfg.组 = cfg.组 || {}
        delete cfg.组[ds.name]
        await call('pet_audio_save', { 配置: cfg })
        toast('已删除音效组')
        await reloadAssets(); render()
      }
      else if (act === 'usage-refresh') {
        const r = await call('pet_usage', {})
        state.usage = { 快照: r.快照 || {} }
        render()
      }
    } catch (e) { /* call 已提示 */ }
  })

  function resolutionClipPath(cfg, name) {
    const c = (cfg.片段 || []).find((x) => x.名称 === name)
    if (!c) return ''
    const p = String(c.路径 || '')
    return p.indexOf('音效/') === 0 ? p.slice(3) : p
  }

  function refreshBubbles() {
    $('body').innerHTML = renderBubbles()
    bindRendered()
  }

  // 字段编辑：更新泡泡模型并局部刷新预览
  document.addEventListener('input', (ev) => {
    const el = ev.target
    const bind = el.dataset && el.dataset.bind
    if (!bind || !state.bubble) return
    if (bind === 'bname') {
      const b = state.bubble.再次[Number(el.dataset.bi)]
      if (b) b.name = el.value
      return
    }
    const kind = el.dataset.kind === 'first' ? 'first' : 'again'
    const b = bubbleRef(kind, Number(el.dataset.bi))
    if (!b) return
    const m = b.rows[Number(el.dataset.ri)] && b.rows[Number(el.dataset.ri)][Number(el.dataset.mi)]
    if (!m) return
    const field = el.dataset.field
    if (bind === 'mod') {
      let v = el.type === 'checkbox' ? el.checked : el.value
      if (el.type === 'number') v = Number(v) || (field === 'size' ? 13 : 0)
      m[field] = v
      if (field === 'color' && el.type === 'color') { /* keep 6-digit */ }
    } else if (bind === 'item') {
      m.items = m.items || []
      const it = m.items[Number(el.dataset.ii)]
      if (it) it[field] = field === 'weight' ? (Number(el.value) || 1) : el.value
    } else if (bind === 'img') {
      m.images = m.images || []
      const it = m.images[Number(el.dataset.ii)]
      if (it) it[field] = field === 'weight' ? (Number(el.value) || 1) : el.value
    }
    if (ev.type === 'input' || ev.type === 'change') refreshBubblePreview()
  })
  document.addEventListener('change', (ev) => {
    const el = ev.target
    if (el.dataset && el.dataset.bind) refreshBubblePreview()
  })

  // 拖拽模块：从模块拖到任意行尾部
  let dragMeta = null
  document.addEventListener('dragstart', (ev) => {
    const el = ev.target.closest && ev.target.closest('[data-drag="mod"]')
    if (!el || !state.bubble) return
    dragMeta = { kind: el.dataset.kind, bi: el.dataset.bi, ri: el.dataset.ri, mi: el.dataset.mi }
    el.classList.add('dragging')
    try { ev.dataTransfer.setData('text/plain', 'pet-mod') } catch (e) { }
    try { ev.dataTransfer.effectAllowed = 'move' } catch (e) { }
  })
  document.addEventListener('dragend', (ev) => {
    const el = ev.target.closest && ev.target.closest('[data-drag="mod"]')
    if (el) el.classList.remove('dragging')
    qa('.pet-row.drop').forEach((r) => r.classList.remove('drop'))
  })
  document.addEventListener('dragover', (ev) => {
    if (!dragMeta) return
    const row = ev.target.closest && ev.target.closest('[data-drop="row"]')
    if (!row) return
    ev.preventDefault()
    row.classList.add('drop')
  })
  document.addEventListener('dragleave', (ev) => {
    const row = ev.target.closest && ev.target.closest('[data-drop="row"]')
    if (row) row.classList.remove('drop')
  })
  document.addEventListener('drop', (ev) => {
    if (!dragMeta) return
    const row = ev.target.closest && ev.target.closest('[data-drop="row"]')
    if (!row) return
    ev.preventDefault()
    row.classList.remove('drop')
    const sk = dragMeta.kind === 'first' ? 'first' : 'again'
    const tb = bubbleRef(row.dataset.kind === 'first' ? 'first' : 'again', Number(row.dataset.bi))
    const sb = bubbleRef(sk, Number(dragMeta.bi))
    const sri = Number(dragMeta.ri), smi = Number(dragMeta.mi), tri = Number(row.dataset.ri)
    if (!sb || !tb) { dragMeta = null; return }
    const sameRow = row.dataset.kind === dragMeta.kind && row.dataset.bi === dragMeta.bi && tri === sri
    const moved = sb.rows[sri].splice(smi, 1)[0]
    if (!moved) { dragMeta = null; return }
    if (sameRow && tri === sri) {
      // 同排放到末尾即可，再修正回原位置逻辑：追加到末尾
      tb.rows[tri].push(moved)
    } else {
      tb.rows[tri].push(moved)
    }
    dragMeta = null
    refreshBubbles()
  })

  // Tab 切换
  qa('.pet-tab').forEach((b) => b.addEventListener('click', () => { switchTab(b.dataset.tab) }))

  // 初始加载
  await loadStatus()
  await switchTab('overview')

  // 概览自动刷新
  setInterval(async () => {
    if (state.tab === 'overview' && !document.hidden) {
      await loadStatus(true)
      if (state.tab === 'overview') {
        const box = $('body')
        const pos = box.scrollTop
        box.innerHTML = renderOverview()
        bindRendered()
        box.scrollTop = pos
      }
    }
  }, 8000)
})();

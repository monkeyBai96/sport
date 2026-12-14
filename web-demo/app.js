const RECORDS_KEY = 'training_records'
const USER_KEY = 'user'

function $(selector) {
  return document.querySelector(selector)
}

function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getRecords() {
  const raw = localStorage.getItem(RECORDS_KEY)
  return raw ? JSON.parse(raw) : {}
}

function saveRecords(records) {
  localStorage.setItem(RECORDS_KEY, JSON.stringify(records))
}

function getDayRecords(date) {
  return getRecords()[date] || null
}

function setDayRecord(date, partKey, values) {
  const records = getRecords()
  if (!records[date]) records[date] = {}
  records[date][partKey] = values
  saveRecords(records)
}

function hasValues(values) {
  if (!values || typeof values !== 'object') return false
  return Object.keys(values).some(k => {
    const v = values[k]
    if (typeof v === 'number') return v > 0
    if (typeof v === 'boolean') return v
    return false
  })
}

function getUser() {
  const raw = localStorage.getItem(USER_KEY)
  return raw ? JSON.parse(raw) : null
}

function saveUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

function clearUser() {
  localStorage.removeItem(USER_KEY)
}

function hashCode(str) {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + c
    hash = hash & hash
  }
  return Math.abs(hash).toString(16)
}

function initUser() {
  let user = getUser()
  if (!user || !user.openid) {
    const seed = Date.now() + Math.random().toString()
    user = {
      openid: 'wx_' + hashCode(seed),
      id: '',
      avatarUrl: ''
    }
    saveUser(user)
  }
  return user
}

let state = {
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1
}

let backStack = []

function goBack() {
  const fn = backStack.pop()
  if (fn) fn()
}

function setHeader(title, showBack) {
  $('#header-title').textContent = title
  const back = $('#header-back')
  if (showBack) back.classList.add('show')
  else back.classList.remove('show')
}

function renderTraining() {
  backStack = []
  const html = `
    <div class="container">
      <div class="card">
        ${PARTS.map(p => `
          <div class="part-row" data-key="${p.key}" onclick="backStack.push(() => renderTraining()); goRecord('${p.key}')">
            <span>${p.label}</span>
            <span class="arrow">›</span>
          </div>
        `).join('')}
      </div>
    </div>
  `
  $('#main').innerHTML = html
  setHeader('训练记录', false)
  setActiveTab('training')
}

function renderCalendar() {
  backStack = []
  const { year, month } = state
  const firstDay = new Date(year, month - 1, 1).getDay()
  const daysInMonth = new Date(year, month, 0).getDate()
  const today = formatDate(new Date())

  let calHtml = ''
  for (let i = 0; i < firstDay; i++) {
    calHtml += '<div class="day-cell empty"></div>'
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    const records = getDayRecords(date)
    let marks = ''
    if (records) {
      PARTS.forEach(p => {
        if (records[p.key] && hasValues(records[p.key])) {
          const cls = p.bold ? 'mark bold' : 'mark'
          marks += `<span class="${cls}">${p.mark}</span>`
        }
      })
    }
    const isToday = date === today
    calHtml += `
      <div class="day-cell ${isToday ? 'today' : ''}" onclick="goDay('${date}')">
        <span class="day-num">${d}</span>
        <div class="marks">${marks}</div>
      </div>
    `
  }

  const html = `
    <div class="container">
      <div class="card">
        <div class="calendar-header">
          <button class="nav-btn" onclick="changeMonth(-1)">‹</button>
          <span class="month-title">${year}年${month}月</span>
          <button class="nav-btn" onclick="changeMonth(1)">›</button>
        </div>
        <div class="weekdays">
          <div>日</div><div>一</div><div>二</div><div>三</div><div>四</div><div>五</div><div>六</div>
        </div>
        <div class="days-grid">${calHtml}</div>
      </div>
    </div>
  `
  $('#main').innerHTML = html
  setHeader('训练记录', false)
  setActiveTab('calendar')
}

function changeMonth(delta) {
  state.month += delta
  if (state.month > 12) {
    state.month = 1
    state.year++
  } else if (state.month < 1) {
    state.month = 12
    state.year--
  }
  renderCalendar()
}

function goDay(date) {
  backStack.push(() => renderCalendar())
  const records = getDayRecords(date) || {}
  const parts = []

  PARTS.forEach(p => {
    const saved = records[p.key]
    if (!saved || !hasValues(saved)) return

    if (p.key === 'rehab') {
      const partWithCustom = getPartWithCustom(p.key)
      const groups = partWithCustom.groups
        .map(g => {
          const items = g.items
            .filter(i => saved[i.key] === true)
            .map(i => ({ ...i, done: true }))
          return items.length ? { group: g.group, items } : null
        })
        .filter(Boolean)
      if (groups.length) {
        parts.push({ key: p.key, label: p.label, isRehab: true, groups })
      }
    } else {
      const partWithCustom = getPartWithCustom(p.key)
      const items = partWithCustom.items.map(i => {
        const value = typeof saved[i.key] === 'number' ? saved[i.key] : 0
        return { ...i, value, show: value > 0 ? value : '—' }
      })
      parts.push({ key: p.key, label: p.label, isRehab: false, items })
    }
  })

  const html = `
    <div class="container">
      <div class="card">
        <div style="font-weight:bold;margin-bottom:12px;">${date}</div>
        <button class="btn-primary" style="margin-top:0;margin-bottom:12px;" onclick="renderAddTask('${date}')">+ 新建训练</button>
        ${parts.length === 0 ? '<div class="empty-tip">当日暂无训练记录</div>' : ''}
        ${parts.map(p => `
          <div class="card part-card" onclick="editDayPart('${p.key}', '${date}')" style="cursor:pointer;">
            <div class="part-title">${p.label}</div>
            ${p.isRehab
              ? p.groups.map(g => `
                  <div class="rehab-group">
                    <div class="group-title">${g.group}</div>
                    ${g.items.map(i => `
                      <div class="detail-row">
                        <span>${i.label}</span>
                        <span class="detail-value">${i.done ? '✓' : '—'}</span>
                      </div>
                    `).join('')}
                  </div>
                `).join('')
              : p.items.map(i => `
                  <div class="detail-row">
                    <span>${i.label}</span>
                    <span class="detail-value">${i.show}</span>
                  </div>
                `).join('')
            }
          </div>
        `).join('')}
      </div>
      <button class="btn-secondary" onclick="renderCalendar()">返回</button>
    </div>
  `
  $('#main').innerHTML = html
  setHeader(date, true)
}

function renderAddTask(date) {
  backStack.push(() => goDay(date))
  const html = `
    <div class="container">
      <div class="card">
        ${PARTS.map(p => `
          <div class="part-row" data-key="${p.key}" onclick="backStack.push(() => renderAddTask('${date}')); goRecord('${p.key}', '${date}')">
            <span>${p.label}</span>
            <span class="arrow">›</span>
          </div>
        `).join('')}
      </div>
      <button class="btn-secondary" onclick="goBack()">返回</button>
    </div>
  `
  $('#main').innerHTML = html
  setHeader(`${date} · 新建训练`, true)
}

function editDayPart(partKey, date) {
  backStack.push(() => goDay(date))
  goRecord(partKey, date)
}

let editingMode = false

function goRecord(partKey, date) {
  date = date || formatDate(new Date())
  editingMode = false
  renderRecordForm(partKey, date)
}

function renderRecordForm(partKey, date) {
  const part = getPartWithCustom(partKey)
  const saved = (getDayRecords(date) || {})[partKey] || {}
  const values = {}

  if (partKey === 'rehab') {
    part.groups.forEach(g => g.items.forEach(i => values[i.key] = saved[i.key] === true))
  } else {
    part.items.forEach(i => values[i.key] = typeof saved[i.key] === 'number' ? saved[i.key] : 0)
  }

  let formHtml
  if (partKey === 'rehab') {
    formHtml = part.groups.map(g => `
      <div class="rehab-group">
        <div class="group-title">${g.group}</div>
        ${g.items.map(i => `
          <label class="switch-row">
            <span>${i.label}</span>
            <div style="display:flex;align-items:center;gap:8px;">
              <input type="checkbox" data-key="${i.key}" ${values[i.key] ? 'checked' : ''} ${editingMode ? '' : 'disabled'}>
              ${editingMode && i.key.startsWith('custom_') ? `<button type="button" class="btn-delete-item" onclick="deleteItemAndRefresh('${partKey}', '${i.key}', '${date}')" style="background:#ff4d4f;color:white;border:none;border-radius:4px;padding:2px 8px;font-size:12px;cursor:pointer;">❌</button>` : ''}
            </div>
          </label>
        `).join('')}
      </div>
    `).join('')
  } else {
    formHtml = part.items.map(i => `
      <div class="list-item">
        <span class="label">${i.label} ${part.mark}</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="number" min="0" data-key="${i.key}" value="${values[i.key] || ''}" placeholder="0" ${editingMode ? '' : 'readonly'}>
          ${editingMode && i.key.startsWith('custom_') ? `<button type="button" class="btn-delete-item" onclick="deleteItemAndRefresh('${partKey}', '${i.key}', '${date}')" style="background:#ff4d4f;color:white;border:none;border-radius:4px;padding:4px 8px;font-size:12px;cursor:pointer;">❌</button>` : ''}
        </div>
      </div>
    `).join('')
  }

  // 编辑模式下的添加按钮
  let addBtnHtml = ''
  if (editingMode) {
    if (partKey === 'rehab') {
      addBtnHtml = `
        <div style="margin-top:16px;border-top:2px solid #07c160;padding-top:16px;">
          <button type="button" class="btn-edit" onclick="showAddRehabDialog('${partKey}', '${date}')">+ 添加康复项目</button>
        </div>
      `
    } else {
      addBtnHtml = `
        <div style="margin-top:16px;border-top:2px solid #07c160;padding-top:16px;">
          <div style="display:flex;gap:8px;">
            <input type="text" id="custom-item-input" placeholder="输入项目名称" style="flex:1;padding:8px;border:1px solid #ccc;border-radius:4px;font-size:16px;">
            <button class="btn-primary" style="width:auto;margin:0;padding:8px 16px;" onclick="addCustomItemToUI('${partKey}', '${date}')">+ 添加</button>
          </div>
        </div>
      `
    }
  }

  const html = `
    <div class="container record-page">
      <div class="card">
        ${formHtml}
        ${addBtnHtml}
      </div>
      <div class="actions">
        <button class="btn-secondary" onclick="clearRecord('${partKey}', '${date}')">清空</button>
        ${editingMode ? `
          <button class="btn-edit" onclick="toggleEditMode('${partKey}', '${date}')">退出编辑</button>
        ` : `
          <button class="btn-edit" onclick="toggleEditMode('${partKey}', '${date}')">编辑</button>
        `}
        <button class="btn-primary" onclick="saveRecord('${partKey}', '${date}')">保存</button>
      </div>
    </div>
  `
  $('#main').innerHTML = html
  setHeader(`${part.label} ${part.mark}`, true)
}

function toggleEditMode(partKey, date) {
  editingMode = !editingMode
  renderRecordForm(partKey, date)
}

function deleteItemAndRefresh(partKey, itemKey, date) {
  if (!confirm('确定要删除这个项目吗？')) return
  removeCustomItem(partKey, itemKey)
  // 同时从已保存的记录中删除这个条目
  const records = getRecords()
  if (records[date] && records[date][partKey]) {
    delete records[date][partKey][itemKey]
    saveRecords(records)
  }
  // 刷新当前页面
  renderRecordForm(partKey, date)
}

function showAddRehabDialog(partKey, date) {
  const part = getPart(partKey)
  const dialogHtml = `
    <div style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:9999;" id="add-rehab-dialog">
      <div style="background:white;padding:20px;border-radius:8px;max-width:90%;width:400px;">
        <div style="font-weight:bold;margin-bottom:12px;">添加康复项目</div>
        <div style="margin-bottom:12px;">
          <label style="font-size:14px;color:#666;">选择类型：</label>
          <select id="rehab-group-select" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;font-size:16px;">
            ${part.groups.map(g => `<option value="${g.group}">${g.group}</option>`).join('')}
          </select>
        </div>
        <div style="margin-bottom:16px;">
          <input type="text" id="rehab-item-input" placeholder="输入项目名称" style="width:100%;padding:8px;border:1px solid #ccc;border-radius:4px;font-size:16px;">
        </div>
        <div style="display:flex;gap:8px;">
          <button onclick="closeRehabDialog()" style="flex:1;padding:10px;background:#fff;border:1px solid #ccc;border-radius:4px;font-size:16px;">取消</button>
          <button onclick="addRehabItemFromDialog('${partKey}', '${date}')" style="flex:1;padding:10px;background:#07c160;color:white;border:none;border-radius:4px;font-size:16px;">添加</button>
        </div>
      </div>
    </div>
  `
  document.body.insertAdjacentHTML('beforeend', dialogHtml)
}

function closeRehabDialog() {
  const dialog = document.getElementById('add-rehab-dialog')
  if (dialog) dialog.remove()
}

function addRehabItemFromDialog(partKey, date) {
  const labelInput = document.getElementById('rehab-item-input')
  const groupSelect = document.getElementById('rehab-group-select')
  const label = labelInput.value.trim()
  const group = groupSelect.value

  if (!label) {
    alert('请输入项目名称')
    return
  }

  addCustomItemToPart(partKey, label, group)
  closeRehabDialog()
  // 刷新当前页面以显示新项目
  renderRecordForm(partKey, date)
}

function addCustomItemToUI(partKey, date) {
  const labelInput = $('#custom-item-input')
  const label = labelInput.value.trim()
  if (!label) {
    alert('请输入项目名称')
    return
  }

  addCustomItemToPart(partKey, label, null)
  // 刷新当前页面以显示新项目
  renderRecordForm(partKey, date)
}

function clearRecord(partKey, date) {
  if (!confirm('确定要清空该记录吗？')) return
  const records = getRecords()
  if (records[date]) {
    delete records[date][partKey]
    saveRecords(records)
  }
  renderRecordForm(partKey, date)
}

function saveRecord(partKey, date) {
  const values = {}
  const inputs = document.querySelectorAll('[data-key]')
  const part = getPart(partKey)

  if (partKey === 'rehab') {
    inputs.forEach(input => {
      values[input.dataset.key] = input.checked
    })
  } else {
    inputs.forEach(input => {
      values[input.dataset.key] = input.value ? parseInt(input.value) : 0
    })
  }

  setDayRecord(date, partKey, values)
  goBack()
}

function renderProfile() {
  const user = getUser()
  const html = `
    <div class="container">
      <div class="card profile-card">
        <label class="avatar-btn">
          ${user.avatarUrl
            ? `<img src="${user.avatarUrl}" alt="avatar">`
            : `<span class="avatar-placeholder">点击设置头像</span>`
          }
          <input type="file" accept="image/*" style="display:none" onchange="updateAvatar(this)">
        </label>
        <div class="info-row">
          <span>设置 ID</span>
          <input type="text" class="info-input" value="${user.id || ''}"
            placeholder="请输入ID" onchange="updateId(this.value)">
        </div>
      </div>
      <button class="logout-btn" onclick="logout()">退出登录</button>
    </div>
  `
  $('#main').innerHTML = html
  setHeader('个人', false)
  setActiveTab('profile')
}

function updateAvatar(input) {
  const file = input.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = e => {
    const user = getUser()
    user.avatarUrl = e.target.result
    saveUser(user)
    renderProfile()
  }
  reader.readAsDataURL(file)
}

function updateId(value) {
  const user = getUser()
  user.id = value.trim()
  saveUser(user)
}

function logout() {
  if (!confirm('退出后将重置 ID 和头像，训练记录会保留，确定吗？')) return
  clearUser()
  initUser()
  renderProfile()
}

function setActiveTab(name) {
  document.querySelectorAll('.tab-bar button').forEach(btn => btn.classList.remove('active'))
  $(`#tab-${name}`).classList.add('active')
}

function init() {
  initUser()
  renderTraining()

  if (window.Capacitor && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener('backButton', () => {
      if (backStack.length > 0) {
        goBack()
      } else {
        window.Capacitor.Plugins.App.exitApp()
      }
    })
  }
}

window.onload = init

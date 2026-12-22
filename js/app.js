/* 庆阳矿区矿井智能报警系统 — 交互与模拟逻辑
 * 本文件中的遥测、报警、风险指数与摄像头画面全部为前端模拟。
 */
(function () {
  'use strict';

  const DATA = window.MINE_DATA;
  const { REGION, SENSOR_TYPES, STATIONS, SENSORS, CAMERAS, INITIAL_FORCED, DRILLS } = DATA;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const stationById = new Map(STATIONS.map((station) => [station.id, station]));
  const cameraById = new Map(CAMERAS.map((camera) => [camera.id, camera]));

  const state = {
    sensors: new Map(),
    forced: new Map(Object.entries(INITIAL_FORCED)),
    ack: new Map(),
    statuses: new Map(),
    since: new Map(),
    activeAlarms: [],
    logs: [],
    logSeq: 0,
    risk: 0,
    filter: 'all',
    modal: null,
    located: null,
    drill: null,
    tickCount: 0
  };

  const ICONS = {
    sensor: '<rect x="5" y="5" width="14" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M9 9h6v6H9zM12 2v3M12 19v3M2 12h3M19 12h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    camera: '<rect x="3.5" y="6.5" width="12" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15.5 10.5 20.5 7.5v9l-5-3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="9.5" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    alarm: '<path d="M12 4 21 19H3L12 4Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 9v4M12 16h.01" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    pulse: '<path d="M3 12h4l2-6 4 12 2-6h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    close: '<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    arrow: '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    pin: '<path d="M12 21s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="9" r="2.4" fill="currentColor"/>',
    shield: '<path d="M12 3 20 6v6c0 4.6-3.2 7.4-8 9-4.8-1.6-8-4.4-8-9V6l8-3Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.5 12l2.4 2.4 4.7-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    advice: '<path d="M12 3a7 7 0 0 0-4 12.7V19h8v-3.3A7 7 0 0 0 12 3Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9.5 22h5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    reset: '<path d="M5 8V4m0 0h4M5 4l3.2 3.2A8 8 0 1 1 4 13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    info: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 11v5M12 8h.01" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
  };

  function icon(name) {
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function roundTo(value, precision) {
    const factor = 10 ** precision;
    return Math.round(value * factor) / factor;
  }

  function pad2(number) {
    return String(number).padStart(2, '0');
  }

  function timeText(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
  }

  function dateText(date) {
    const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()];
    return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())} ${week}`;
  }

  function typeOf(sensor) {
    return SENSOR_TYPES[sensor.type];
  }

  function stationOf(sensor) {
    return stationById.get(sensor.stationId);
  }

  function cameraOfStation(station) {
    return station.cameras.length ? cameraById.get(station.cameras[0]) : null;
  }

  function statusLabel(status) {
    return status === 'critical' ? '报警' : status === 'warning' ? '预警' : '正常';
  }

  function statusRank(status) {
    return status === 'critical' ? 2 : status === 'warning' ? 1 : 0;
  }

  function statusFor(type, value) {
    if (type.critHigh !== undefined && value >= type.critHigh) return 'critical';
    if (type.critLow !== undefined && value <= type.critLow) return 'critical';
    if (type.warnHigh !== undefined && value >= type.warnHigh) return 'warning';
    if (type.warnLow !== undefined && value <= type.warnLow) return 'warning';
    return 'normal';
  }

  function severityFor(sensor) {
    const type = typeOf(sensor);
    const value = sensor.value;
    const status = sensor.status || statusFor(type, value);
    if (status === 'critical') return 1;
    if (status === 'normal') return 0;
    let ratio = 0.5;
    if (type.warnHigh !== undefined && value >= type.warnHigh) {
      ratio = clamp((value - type.warnHigh) / (type.critHigh - type.warnHigh), 0, 1);
    } else if (type.warnLow !== undefined && value <= type.warnLow) {
      ratio = clamp((type.warnLow - value) / (type.warnLow - type.critLow), 0, 1);
    }
    return 0.5 + 0.35 * ratio;
  }

  function formatValue(sensor) {
    return sensor.value.toFixed(typeOf(sensor).precision);
  }

  function alarmPhrase(sensor, status) {
    const type = typeOf(sensor);
    if (status === 'critical') {
      if (type.critLow !== undefined && sensor.value <= type.critLow) return `${type.label}过低`;
      return `${type.label}超限`;
    }
    if (type.warnLow !== undefined && sensor.value <= type.warnLow) return `${type.label}偏低`;
    return `${type.label}偏高`;
  }

  function trendInfo(sensor) {
    const type = typeOf(sensor);
    const series = sensor.history.slice(-12);
    const delta = series[series.length - 1] - series[0];
    const flat = Math.abs(delta) < (type.max - type.min) * 0.008;
    const dir = flat ? 'flat' : delta > 0 ? 'up' : 'down';
    return {
      dir,
      delta,
      label: dir === 'up' ? '上行' : dir === 'down' ? '下行' : '平稳',
      arrow: dir === 'up' ? '↑' : dir === 'down' ? '↓' : '→'
    };
  }

  function initialHistory(seed, target) {
    const type = typeOf(seed);
    const length = 36;
    const history = [];
    for (let index = 0; index < length; index += 1) {
      const progress = index / (length - 1);
      const value = seed.baseline + (target - seed.baseline) * progress;
      const noise = (Math.random() - 0.5) * (type.max - type.min) * 0.006;
      history.push(roundTo(clamp(value + noise, type.min, type.max), type.precision));
    }
    history[history.length - 1] = roundTo(target, type.precision);
    return history;
  }

  function addLog(level, text, sensorId, source) {
    state.logSeq += 1;
    state.logs.unshift({
      id: state.logSeq,
      time: new Date(),
      level,
      text,
      sensorId: sensorId || null,
      source: source || ''
    });
    if (state.logs.length > 80) state.logs.length = 80;
  }

  function addTransitionLog(sensor, previous, next) {
    const type = typeOf(sensor);
    const station = stationOf(sensor);
    if (next === 'critical') {
      addLog('critical', `${station.short} ${sensor.id} ${type.label} ${formatValue(sensor)}${type.unit}，超过报警阈值`, sensor.id, '传感器');
    } else if (next === 'warning') {
      addLog('warning', `${station.short} ${sensor.id} ${type.label} ${formatValue(sensor)}${type.unit}，达到预警阈值`, sensor.id, '传感器');
    } else if (previous && previous !== 'normal') {
      addLog('info', `${station.short} ${sensor.id} ${type.label} 恢复至正常范围`, sensor.id, '传感器');
    }
  }

  function calculateRisk() {
    if (!state.activeAlarms.length) return 6;
    let maxSeverity = 0;
    let sum = 0;
    state.activeAlarms.forEach((sensor) => {
      const severity = severityFor(sensor);
      maxSeverity = Math.max(maxSeverity, severity);
      sum += severity;
    });
    const average = sum / state.activeAlarms.length;
    const density = Math.min(1, state.activeAlarms.length / 5);
    return Math.round(clamp((0.45 * maxSeverity + 0.35 * average + 0.20 * density) * 100, 0, 100));
  }

  function riskLevel(risk) {
    if (risk >= 75) return { label: '高风险', color: '#ff6666', simple: '高' };
    if (risk >= 50) return { label: '较高风险', color: '#ff9a5f', simple: '较高' };
    if (risk >= 25) return { label: '关注', color: '#efb84f', simple: '关注' };
    return { label: '低风险', color: '#43d8bf', simple: '低' };
  }

  function stationStatus(station) {
    let result = 'normal';
    station.sensors.forEach((sensorId) => {
      const sensor = state.sensors.get(sensorId);
      if (!sensor) return;
      if (statusRank(sensor.status) > statusRank(result)) result = sensor.status;
    });
    return result;
  }

  function stationAlarmCount(station) {
    return station.sensors.filter((sensorId) => {
      const sensor = state.sensors.get(sensorId);
      return sensor && sensor.status !== 'normal';
    }).length;
  }

  function initSensors() {
    SENSORS.forEach((seed) => {
      const type = typeOf(seed);
      const forcedTarget = state.forced.get(seed.id);
      const initial = forcedTarget !== undefined ? forcedTarget : seed.baseline;
      const history = initialHistory(seed, initial);
      state.sensors.set(seed.id, {
        ...seed,
        value: roundTo(initial, type.precision),
        history,
        status: 'normal'
      });
    });
  }

  function tick() {
    state.tickCount += 1;
    state.sensors.forEach((sensor) => {
      const type = typeOf(sensor);
      const target = state.forced.has(sensor.id) ? state.forced.get(sensor.id) : sensor.baseline;
      const span = type.max - type.min;
      const noise = (Math.random() - 0.5) * span * 0.006;
      const drift = (target - sensor.value) * 0.16;
      let nextValue = clamp(sensor.value + drift + noise, type.min, type.max);
      nextValue = roundTo(nextValue, type.precision);
      sensor.value = nextValue;
      sensor.history.push(nextValue);
      if (sensor.history.length > 36) sensor.history.shift();

      const nextStatus = statusFor(type, nextValue);
      const previousStatus = state.statuses.get(sensor.id) || 'normal';
      if (nextStatus !== previousStatus) {
        state.statuses.set(sensor.id, nextStatus);
        state.since.set(sensor.id, new Date());
        if (nextStatus !== 'normal') state.ack.delete(sensor.id);
        addTransitionLog(sensor, previousStatus, nextStatus);
      }
      if (nextStatus === 'normal') state.ack.delete(sensor.id);
      sensor.status = nextStatus;
    });

    state.activeAlarms = Array.from(state.sensors.values())
      .filter((sensor) => sensor.status !== 'normal')
      .sort((a, b) => {
        const rankDiff = statusRank(b.status) - statusRank(a.status);
        if (rankDiff !== 0) return rankDiff;
        const stationOrder = STATIONS.findIndex((station) => station.id === a.stationId) - STATIONS.findIndex((station) => station.id === b.stationId);
        return stationOrder;
      });
    state.risk = calculateRisk();
    render();
  }

  function renderHeader() {
    const critical = state.activeAlarms.filter((sensor) => sensor.status === 'critical').length;
    const warning = state.activeAlarms.length - critical;
    const systemState = $('#systemState');
    systemState.classList.toggle('is-critical', critical > 0);
    systemState.classList.toggle('is-warning', critical === 0 && warning > 0);
    $('span', systemState).textContent = critical > 0 ? '存在严重报警' : warning > 0 ? '存在预警' : '实时监测';
    $('#alarmCount').textContent = String(state.activeAlarms.length);
  }

  function renderKpis() {
    const totalSensors = SENSORS.length;
    const totalCameras = CAMERAS.length;
    const critical = state.activeAlarms.filter((sensor) => sensor.status === 'critical').length;
    const warning = state.activeAlarms.length - critical;
    const riskInfo = riskLevel(state.risk);
    const alarmAccent = critical > 0 ? '#ff6666' : warning > 0 ? '#efb84f' : '#43d8bf';
    const alarmChip = critical > 0 ? '严重' : warning > 0 ? '预警' : '平稳';
    const riskChip = riskInfo.label;
    const bars = (color) => `<span class="kpi-mini-bars" aria-hidden="true">${[7, 11, 6, 14, 9, 15, 8, 12].map((height) => `<i style="height:${height}px;background:${color}"></i>`).join('')}</span>`;
    $('#kpiGrid').innerHTML = `
      <article class="kpi-card" style="--accent:#43d8bf">
        <div class="kpi-top">
          <span class="kpi-icon">${icon('sensor')}</span>
          <span class="kpi-label">在线传感器</span>
          <span class="kpi-chip">ONLINE</span>
        </div>
        <div class="kpi-value"><b>${totalSensors}</b><span>/ ${totalSensors}</span></div>
        <div class="kpi-foot"><span>9 个监测点位 · 26 个传感通道</span>${bars('#43d8bf')}</div>
      </article>
      <article class="kpi-card" style="--accent:#66adff">
        <div class="kpi-top">
          <span class="kpi-icon">${icon('camera')}</span>
          <span class="kpi-label">在线摄像头</span>
          <span class="kpi-chip">6 / 6</span>
        </div>
        <div class="kpi-value"><b>${totalCameras}</b><span>/ ${totalCameras}</span></div>
        <div class="kpi-foot"><span>井口、车场、采掘面与泵房画面</span>${bars('#66adff')}</div>
      </article>
      <article class="kpi-card" style="--accent:${alarmAccent}">
        <div class="kpi-top">
          <span class="kpi-icon">${icon('alarm')}</span>
          <span class="kpi-label">当前报警</span>
          <span class="kpi-chip">${alarmChip}</span>
        </div>
        <div class="kpi-value"><b>${state.activeAlarms.length}</b><span>项</span></div>
        <div class="kpi-foot"><span>${critical} 严重 / ${warning} 预警 · 待确认 ${state.activeAlarms.filter((sensor) => !state.ack.has(sensor.id)).length}</span>${bars(alarmAccent)}</div>
      </article>
      <article class="kpi-card" style="--accent:${riskInfo.color}">
        <div class="kpi-top">
          <span class="kpi-icon">${icon('pulse')}</span>
          <span class="kpi-label">AI 风险指数</span>
          <span class="kpi-chip">${riskChip}</span>
        </div>
        <div class="kpi-value"><b>${state.risk}</b><span>/ 100</span></div>
        <div class="kpi-foot"><span>阈值偏离 · 趋势 · 多点联动</span>${bars(riskInfo.color)}</div>
      </article>
    `;
  }

  function renderMapStations() {
    const layer = $('#stationLayer');
    layer.innerHTML = STATIONS.map((station) => {
      const status = stationStatus(station);
      const camCount = station.cameras.length;
      const sensorCount = station.sensors.length;
      const located = state.located === station.id ? ' is-located' : '';
      const left = (station.x / 900) * 100;
      const top = (station.y / 600) * 100;
      return `
        <div class="station-node is-${status}${located}" data-id="${station.id}" data-side="${station.side}" style="left:${left}%;top:${top}%">
          <span class="node-pin" data-station="${station.id}" aria-hidden="true"></span>
          <button class="node-card" type="button" data-station="${station.id}" aria-label="查看${escapeHTML(station.name)}点位的传感器参数和摄像头画面">
            <strong>${escapeHTML(station.short)}</strong>
            <span class="node-meta">${sensorCount} 传感器 <span class="meta-dot">·</span> ${camCount ? `${camCount} 摄像头` : '无摄像头'}</span>
            <span class="node-status">${statusLabel(status)}</span>
          </button>
        </div>
      `;
    }).join('');
  }

  function renderAlarms() {
    const list = $('#alarmList');
    if (!state.activeAlarms.length) {
      list.innerHTML = `
        <div class="alarm-empty">
          ${icon('shield')}
          <b>当前无有效报警</b>
          <small>各监测点位的传感器参数处于正常范围</small>
        </div>
      `;
      return;
    }
    list.innerHTML = state.activeAlarms.map((sensor) => {
      const type = typeOf(sensor);
      const station = stationOf(sensor);
      const ack = state.ack.has(sensor.id);
      const since = state.since.get(sensor.id) || new Date();
      return `
        <div class="alarm-item is-${sensor.status} ${ack ? 'is-ack' : ''}">
          <div class="alarm-main">
            <button class="alarm-link" type="button" data-sensor="${sensor.id}">
              <span class="alarm-badge">!</span>
              <span>
                <span class="alarm-title">${escapeHTML(alarmPhrase(sensor, sensor.status))}</span>
                <span class="alarm-sub">${escapeHTML(station.short)} · ${sensor.id}</span>
              </span>
            </button>
          </div>
          <div class="alarm-side"><b>${formatValue(sensor)}<span>${escapeHTML(type.unit)}</span></b><small>${timeText(since)}</small></div>
          <button class="ack-btn" type="button" data-ack="${sensor.id}" ${ack ? 'disabled' : ''}>${ack ? '已确认' : '确认'}</button>
        </div>
      `;
    }).join('');
  }

  function renderRisk() {
    const riskInfo = riskLevel(state.risk);
    const critical = state.activeAlarms.filter((sensor) => sensor.status === 'critical').length;
    const warning = state.activeAlarms.length - critical;
    const advice = critical > 0
      ? '立即停止相关区域作业，加强通风，撤出受威胁人员，核查传感器并报告调度室。'
      : warning > 0
        ? '加强巡检频次，复核传感器数据与趋势，提前落实通风、排水或降尘措施。'
        : '各项参数处于正常范围，保持监测并按规程巡检。';
    const evidence = state.activeAlarms.slice(0, 4).map((sensor) => {
      const type = typeOf(sensor);
      const station = stationOf(sensor);
      return `
        <button class="risk-item${sensor.status === 'critical' ? ' is-critical' : ''}" type="button" data-sensor="${sensor.id}">
          <i></i>
          <span>${escapeHTML(station.short)} ${sensor.id} · ${escapeHTML(type.label)}</span>
          <em class="${sensor.status === 'critical' ? 'critical' : ''}">${formatValue(sensor)}${escapeHTML(type.unit)}</em>
        </button>
      `;
    }).join('');
    $('#riskBody').innerHTML = `
      <div class="risk-top">
        <div class="risk-gauge" style="--pct:${state.risk};--risk-color:${riskInfo.color}">
          <div class="risk-gauge-inner"><b>${state.risk}</b><small>RISK INDEX</small></div>
        </div>
        <div class="risk-summary">
          <span class="risk-level" style="color:${riskInfo.color}">${riskInfo.label}</span>
          <p>当前 ${SENSORS.length} 个传感通道中，<b style="color:#e8d7b5;font-weight:500">${state.activeAlarms.length}</b> 个异常（${critical} 严重 / ${warning} 预警）。AI 结合阈值偏离、短时趋势和多点联动给出综合研判。</p>
        </div>
      </div>
      <div class="risk-advice" style="--accent:${riskInfo.color}"><b>处置建议：</b>${advice}</div>
      <div class="risk-evidence">
        <div class="risk-evidence-head"><span>AI 重点关注</span><span>${state.activeAlarms.length ? '点击查看详情' : '暂无异常'}</span></div>
        ${evidence || '<div style="color:#71888d;font-size:10.5px;padding:4px 6px">暂无异常点位，风险指数回落至基线。</div>'}
      </div>
      <div class="drill-box">
        <div class="drill-head"><b>模拟演练</b><span>触发报警链路</span></div>
        <div class="drill-grid">
          ${DRILLS.map((drill) => `<button class="drill-btn${state.drill === drill.id ? ' is-active' : ''}" type="button" data-drill="${drill.id}" title="${escapeHTML(drill.desc)}">${escapeHTML(drill.label)}</button>`).join('')}
        </div>
      </div>
    `;
  }

  function renderSensorTable() {
    const rows = Array.from(state.sensors.values());
    const abnormal = rows.filter((sensor) => sensor.status !== 'normal');
    const normal = rows.filter((sensor) => sensor.status === 'normal');
    $('#abnormalCount').textContent = String(abnormal.length);
    $('#normalCount').textContent = String(normal.length);
    $$('.filter-tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.filter === state.filter));

    let visible = rows;
    if (state.filter === 'abnormal') visible = abnormal;
    if (state.filter === 'normal') visible = normal;
    visible = visible.slice().sort((a, b) => {
      const rankDiff = statusRank(b.status) - statusRank(a.status);
      if (rankDiff !== 0) return rankDiff;
      return STATIONS.findIndex((station) => station.id === a.stationId) - STATIONS.findIndex((station) => station.id === b.stationId);
    });

    const body = $('#sensorTableBody');
    if (!visible.length) {
      body.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#788c91;padding:32px 10px;font-size:11px">当前筛选条件下没有传感器数据</td></tr>`;
      return;
    }
    body.innerHTML = visible.map((sensor) => {
      const type = typeOf(sensor);
      const station = stationOf(sensor);
      return `
        <tr class="sensor-row is-${sensor.status}" data-sensor="${sensor.id}">
          <td>
            <div class="sensor-cell">
              <span class="type-badge" style="--tc:${type.color}">${escapeHTML(type.symbol)}</span>
              <span class="sensor-name"><b>${sensor.id}</b><small>${escapeHTML(type.label)}</small></span>
            </div>
          </td>
          <td><span class="station-cell">${escapeHTML(station.short)}<small>${escapeHTML(station.depth)}</small></span></td>
          <td><span class="reading">${formatValue(sensor)}<span>${escapeHTML(type.unit)}</span></span></td>
          <td><span class="threshold">${escapeHTML(type.thresholdText.replace(' / ', ' / '))}</span></td>
          <td><span class="status-pill ${sensor.status}">${statusLabel(sensor.status)}</span></td>
          <td><span class="row-arrow">${icon('arrow')}</span></td>
        </tr>
      `;
    }).join('');
  }

  function renderCameras() {
    $('#cameraGrid').innerHTML = CAMERAS.map((camera) => {
      const station = stationById.get(camera.stationId);
      return `
        <button class="camera-card" type="button" data-camera="${camera.id}" aria-label="打开${escapeHTML(camera.name)}摄像头画面">
          <span class="camera-thumb">
            <img src="${camera.image}" alt="${escapeHTML(camera.name)}模拟监控画面">
            <span class="camera-tag">${camera.id}</span>
            <span class="camera-live"><i></i>在线</span>
          </span>
          <span class="camera-info">
            <span><b>${escapeHTML(camera.name)}</b><small>${escapeHTML(station.short)} · ${escapeHTML(station.depth)}</small></span>
            <span class="camera-open">查看 →</span>
          </span>
        </button>
      `;
    }).join('');
  }

  function render() {
    renderHeader();
    renderKpis();
    renderMapStations();
    renderAlarms();
    renderRisk();
    renderSensorTable();
    if (state.modal && (state.modal.type === 'sensor' || state.modal.type === 'station')) {
      renderModal(false);
    }
  }

  function stationKpis(station) {
    const alarms = stationAlarmCount(station);
    const status = stationStatus(station);
    const statusText = status === 'critical' ? '报警' : status === 'warning' ? '预警' : '正常';
    return `
      <div class="station-kpi"><small>传感器</small><b>${station.sensors.length}</b></div>
      <div class="station-kpi"><small>摄像头</small><b>${station.cameras.length}</b></div>
      <div class="station-kpi"><small>当前异常</small><b class="${alarms ? 'red' : ''}">${alarms}</b></div>
      <div class="station-kpi"><small>点位状态</small><b style="font-size:14px;color:${status === 'critical' ? '#ff9292' : status === 'warning' ? '#f4c36a' : '#6fe2cf'}">${statusText}</b></div>
    `;
  }

  function renderStationModal() {
    const station = stationById.get(state.modal.id);
    if (!station) return;
    const camera = cameraOfStation(station);
    const sensors = station.sensors.map((id) => state.sensors.get(id)).filter(Boolean).sort((a, b) => statusRank(b.status) - statusRank(a.status));
    const deviceRows = sensors.map((sensor) => {
      const type = typeOf(sensor);
      return `
        <button class="device-row" type="button" data-sensor="${sensor.id}">
          <span class="type-badge" style="--tc:${type.color}">${escapeHTML(type.symbol)}</span>
          <span class="device-info"><b>${sensor.id}</b><small>${escapeHTML(type.label)} · ${escapeHTML(type.thresholdText)}</small></span>
          <span class="device-reading is-${sensor.status}">
            ${formatValue(sensor)}<span>${escapeHTML(type.unit)}</span>
            <i class="device-state-dot ${sensor.status}"></i>
          </span>
        </button>
      `;
    }).join('');
    const cameraBlock = camera
      ? `<button class="station-camera" type="button" data-camera="${camera.id}" aria-label="打开${escapeHTML(camera.name)}实时画面">
          <img src="${camera.image}" alt="${escapeHTML(camera.name)}模拟监控画面">
          <span class="station-cam-label">${camera.id} · 模拟画面</span>
          <span class="station-cam-open">查看实时画面 →</span>
        </button>`
      : `<div class="station-cam-empty"><div>${icon('camera')}该点位未配置摄像头<br><small>本点位仅进行传感器参数监测</small></div></div>`;
    $('#modalContent').innerHTML = `
      <div class="modal-head">
        <div class="modal-title">
          <span class="eyebrow">MONITORING POINT · ${escapeHTML(station.level)}</span>
          <h2 id="modalTitle">${escapeHTML(station.name)}</h2>
          <p>${escapeHTML(station.depth)} · 庆阳矿区模拟1号深井 · ${escapeHTML(station.desc)}</p>
        </div>
        <button class="modal-close" type="button" data-close="true" aria-label="关闭">${icon('close')}</button>
      </div>
      <div class="station-layout">
        <div>
          ${cameraBlock}
          <div class="modal-section-title">点位参数 <small>点击传感器查看曲线与处置建议</small></div>
          <div class="station-device-list">${deviceRows || '<div class="no-device">该点位暂无传感器</div>'}</div>
        </div>
        <div class="station-side">
          <div class="station-summary">${stationKpis(station)}</div>
          <div class="station-desc">${escapeHTML(station.desc)}</div>
          <div class="modal-section-title" style="margin-top:2px">快速操作</div>
          <div style="display:flex;gap:7px;flex-wrap:wrap">
            <button class="btn btn-soft btn-sm" type="button" data-locate="${station.id}">${icon('pin')}定位到剖面</button>
            ${camera ? `<button class="btn btn-soft btn-sm" type="button" data-camera="${camera.id}">${icon('camera')}查看摄像头</button>` : ''}
          </div>
          <div class="advice-box">${icon('advice')}<span>该点位为${escapeHTML(station.level)}监测点${camera ? '，摄像头画面与传感器参数可联动查看' : '，当前仅接入传感器监测'}。所有数值为模拟数据。</span></div>
        </div>
      </div>
      <div class="modal-actions"><span class="spacer"></span><button class="btn btn-ghost" type="button" data-close="true">关闭</button></div>
    `;
  }

  function thresholdLines(type) {
    const lines = [];
    if (type.warnHigh !== undefined) lines.push({ value: type.warnHigh, kind: 'warn', label: '预警' });
    if (type.critHigh !== undefined) lines.push({ value: type.critHigh, kind: 'crit', label: '报警' });
    if (type.warnLow !== undefined) lines.push({ value: type.warnLow, kind: 'warn', label: '预警' });
    if (type.critLow !== undefined) lines.push({ value: type.critLow, kind: 'crit', label: '报警' });
    return lines;
  }

  function sensorChart(sensor) {
    const type = typeOf(sensor);
    const width = 620;
    const height = 196;
    const left = 42;
    const right = 16;
    const top = 16;
    const bottom = 30;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const history = sensor.history.slice(-36);
    const count = history.length;
    const min = type.min;
    const max = type.max;
    const xAt = (index) => left + (count <= 1 ? 0 : (index / (count - 1)) * plotWidth);
    const yAt = (value) => top + (1 - (value - min) / (max - min)) * plotHeight;
    const linePath = history.map((value, index) => `${index === 0 ? 'M' : 'L'}${xAt(index).toFixed(2)},${yAt(value).toFixed(2)}`).join(' ');
    const areaPath = `${linePath} L${xAt(count - 1).toFixed(2)},${(top + plotHeight).toFixed(2)} L${xAt(0).toFixed(2)},${(top + plotHeight).toFixed(2)} Z`;
    const grid = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
      const y = top + ratio * plotHeight;
      const value = max - ratio * (max - min);
      return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="#8ea6a8" stroke-opacity=".12" stroke-width="1"/><text x="${left - 8}" y="${y + 3}" text-anchor="end" font-size="9" fill="#71888d">${value.toFixed(type.precision === 0 ? 0 : 1)}</text>`;
    }).join('');
    const thresholdMarkup = thresholdLines(type).filter((line) => line.value >= min && line.value <= max).map((line) => {
      const y = yAt(line.value);
      const dash = line.kind === 'crit' ? '2 4' : '5 5';
      const color = line.kind === 'crit' ? '#ff7070' : '#efb84f';
      return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" stroke="${color}" stroke-opacity="${line.kind === 'crit' ? '.65' : '.45'}" stroke-width="1" stroke-dasharray="${dash}"/>`;
    }).join('');
    const last = history[count - 1];
    const lastX = xAt(count - 1);
    const lastY = yAt(last);
    return `
      <svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHTML(type.label)}近 36 次采样趋势图">
        <defs>
          <linearGradient id="chartArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="${type.color}" stop-opacity=".26"/>
            <stop offset="1" stop-color="${type.color}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${grid}
        ${thresholdMarkup}
        <path d="${areaPath}" fill="url(#chartArea)"/>
        <path d="${linePath}" fill="none" stroke="${type.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${lastX.toFixed(2)}" cy="${lastY.toFixed(2)}" r="4.5" fill="#0c1519" stroke="${type.color}" stroke-width="2"/>
        <circle cx="${lastX.toFixed(2)}" cy="${lastY.toFixed(2)}" r="8" fill="${type.color}" fill-opacity=".15"/>
        <text x="${left}" y="${height - 8}" font-size="9" fill="#71888d">36 次采样前</text>
        <text x="${width - right}" y="${height - 8}" text-anchor="end" font-size="9" fill="#71888d">当前</text>
      </svg>
    `;
  }

  function alarmDistance(sensor) {
    const type = typeOf(sensor);
    if (sensor.status === 'critical') {
      if (type.critHigh !== undefined && sensor.value >= type.critHigh) return `已超报警阈值 ${(sensor.value - type.critHigh).toFixed(type.precision)}${type.unit}`;
      if (type.critLow !== undefined) return `已低于报警阈值 ${(type.critLow - sensor.value).toFixed(type.precision)}${type.unit}`;
      return '已超过报警阈值';
    }
    if (sensor.status === 'warning') {
      if (type.warnHigh !== undefined) return `距报警阈值 ${(type.critHigh - sensor.value).toFixed(type.precision)}${type.unit}`;
      return `距报警阈值 ${(sensor.value - type.critLow).toFixed(type.precision)}${type.unit}`;
    }
    if (type.critHigh !== undefined) return `距报警阈值 ${(type.critHigh - sensor.value).toFixed(type.precision)}${type.unit}`;
    return `距报警阈值 ${(sensor.value - type.critLow).toFixed(type.precision)}${type.unit}`;
  }

  function aiInsight(sensor) {
    const trend = trendInfo(sensor);
    const distance = alarmDistance(sensor);
    if (sensor.status === 'critical') return `已触发报警，${trend.arrow}${trend.label}；${distance}，建议立即按处置建议执行。`;
    if (sensor.status === 'warning') return `已达到预警阈值，${trend.arrow}${trend.label}；${distance}，建议加强监测与复核。`;
    return `当前处于正常范围，${trend.arrow}${trend.label}；${distance}，保持监测并按规程巡检。`;
  }

  function renderSensorModal() {
    const sensor = state.sensors.get(state.modal.id);
    if (!sensor) return;
    const type = typeOf(sensor);
    const station = stationOf(sensor);
    const trend = trendInfo(sensor);
    const status = sensor.status;
    const ack = state.ack.has(sensor.id);
    const camera = cameraOfStation(station);
    const pct = clamp((sensor.value - type.min) / (type.max - type.min), 0, 1) * 100;
    const ticks = thresholdLines(type).map((line) => {
      const position = clamp((line.value - type.min) / (type.max - type.min), 0, 1) * 100;
      return `<span class="track-tick" style="left:${position}%" data-label="${line.label}${line.kind === 'crit' ? '' : ''}"></span>`;
    }).join('');
    const advice = status === 'normal'
      ? '当前值在正常范围内，保持监测并按规程巡检；如出现持续上升趋势，应提前复核。'
      : type.advice;
    const meta = [
      ['传感器编号', sensor.id],
      ['所属点位', `${station.short} · ${station.depth}`],
      ['安装高度', sensor.height],
      ['校准日期', sensor.calibration],
      ['信号强度', `${sensor.signal}%`],
      ['量程 / 精度', `${type.range} / ${type.accuracy}`],
      ['供电方式', sensor.power],
      ['采集周期', '2 s']
    ].map(([label, value]) => `<div class="meta-item"><span>${escapeHTML(label)}</span><b>${escapeHTML(value)}</b></div>`).join('');
    $('#modalContent').innerHTML = `
      <div class="modal-head">
        <div class="modal-title">
          <span class="eyebrow">SENSOR DETAIL · ${escapeHTML(sensor.id)}</span>
          <h2 id="modalTitle">${escapeHTML(type.label)}传感器</h2>
          <p>${escapeHTML(station.name)} · ${escapeHTML(station.depth)} · ${escapeHTML(station.level)}</p>
        </div>
        <button class="modal-close" type="button" data-close="true" aria-label="关闭">${icon('close')}</button>
      </div>
      <div class="sensor-headline">
        <div class="sensor-headline-main">
          <span class="type-badge lg" style="--tc:${type.color}">${escapeHTML(type.symbol)}</span>
          <div class="sensor-headline-title"><b>${escapeHTML(type.label)}</b><small>${escapeHTML(sensor.id)} · ${escapeHTML(station.short)}</small></div>
        </div>
        <div class="sensor-headline-read is-${status}">${formatValue(sensor)}<span>${escapeHTML(type.unit)}</span></div>
        <div class="sensor-headline-side"><span class="status-pill ${status}">${statusLabel(status)}</span><small style="color:#748a8f;font-size:9px">${timeText(new Date())}</small></div>
      </div>
      <div class="sensor-summary-grid">
        <div class="mini-card"><small>预警阈值</small><b>${escapeHTML(type.thresholdText.split(' / ')[0] || type.thresholdText)}</b><p>${escapeHTML(type.thresholdText)}</p></div>
        <div class="mini-card"><small>实时趋势</small><b class="${trend.dir === 'up' ? 'trend-up' : trend.dir === 'down' ? 'trend-down' : ''}">${trend.arrow} ${trend.label}</b><p>近 12 次采样变化 ${trend.delta >= 0 ? '+' : ''}${trend.delta.toFixed(type.precision)}${escapeHTML(type.unit)}</p></div>
        <div class="mini-card"><small>AI 辅助研判</small><b style="font-size:12px;color:${status === 'critical' ? '#ff9a9a' : status === 'warning' ? '#f2c674' : '#8fe0d2'}">${status === 'critical' ? '立即处置' : status === 'warning' ? '重点关注' : '保持监测'}</b><p>${escapeHTML(aiInsight(sensor))}</p></div>
      </div>
      <div class="trend-card">
        <div class="trend-head"><b>实时变化曲线</b><span>近 36 次采样 · 2s 周期</span></div>
        ${sensorChart(sensor)}
        <div style="display:flex;align-items:center;gap:12px;margin:5px 0 2px;color:#788d91;font-size:9px">
          <span><i style="display:inline-block;width:14px;height:0;border-top:1px dashed #efb84f;vertical-align:middle;margin-right:4px"></i>预警阈值</span>
          <span><i style="display:inline-block;width:14px;height:0;border-top:1px dotted #ff7070;vertical-align:middle;margin-right:4px"></i>报警阈值</span>
          <span style="margin-left:auto">${escapeHTML(type.symbol)} · ${escapeHTML(type.label)}</span>
        </div>
      </div>
      <div class="sensor-summary-grid" style="grid-template-columns:1fr">
        <div>
          <div class="trend-head"><b>当前值在量程中的位置</b><span>${escapeHTML(type.range)}</span></div>
          <div class="value-track">
            <div class="value-track-fill is-${status}" style="width:${pct}%;background:${type.color}"></div>
            ${ticks}
            <span class="track-marker" style="left:${pct}%;background:${type.color}"></span>
          </div>
          <div class="track-scale"><span>${type.min}</span><span>${type.max} ${escapeHTML(type.unit)}</span></div>
        </div>
      </div>
      <div class="advice-box">${icon('advice')}<span><b style="color:#e6c27b;font-weight:500">处置建议：</b>${escapeHTML(advice)}</span></div>
      <div class="modal-section-title">传感器档案 <small>设备状态：在线</small></div>
      <div class="meta-grid">${meta}</div>
      <div class="modal-actions">
        <button class="btn btn-ghost" type="button" data-locate="${station.id}">${icon('pin')}定位到剖面</button>
        ${camera ? `<button class="btn btn-ghost" type="button" data-camera="${camera.id}">${icon('camera')}查看摄像头</button>` : ''}
        ${status !== 'normal' ? `<button class="btn ${ack ? 'btn-ghost' : 'btn-danger'}" type="button" data-ack="${sensor.id}" ${ack ? 'disabled' : ''}>${ack ? '已确认报警' : '确认报警'}</button>` : ''}
        <span class="spacer"></span>
        <button class="btn btn-ghost" type="button" data-close="true">关闭</button>
      </div>
    `;
  }

  function renderCameraModal() {
    const camera = cameraById.get(state.modal.id);
    if (!camera) return;
    const station = stationById.get(camera.stationId);
    const now = timeText(new Date());
    const thumbs = CAMERAS.map((item) => {
      const itemStation = stationById.get(item.stationId);
      return `<button class="cam-thumb${item.id === camera.id ? ' is-active' : ''}" type="button" data-camera="${item.id}" title="${escapeHTML(itemStation.short)}">
        <img src="${item.image}" alt="${escapeHTML(item.name)}">
        <span>${item.id}</span>
      </button>`;
    }).join('');
    $('#modalContent').innerHTML = `
      <div class="modal-head">
        <div class="modal-title">
          <span class="eyebrow">CAMERA VIEW · ${camera.id}</span>
          <h2 id="modalTitle">${escapeHTML(camera.name)}</h2>
          <p>${escapeHTML(station.name)} · ${escapeHTML(station.depth)} · 模拟监控画面</p>
        </div>
        <button class="modal-close" type="button" data-close="true" aria-label="关闭">${icon('close')}</button>
      </div>
      <div class="camera-stage">
        <img src="${camera.image}" alt="${escapeHTML(camera.name)}模拟监控画面">
        <span class="cam-corner a"></span><span class="cam-corner b"></span><span class="cam-corner c"></span><span class="cam-corner d"></span>
        <span class="cam-hud tl">${camera.id} · ${escapeHTML(camera.name)}</span>
        <span class="cam-hud tr"><i class="live-dot"></i>LIVE · <span class="js-camera-time">${now}</span></span>
        <span class="cam-hud bl">庆阳矿区 · 模拟1号深井 · ${escapeHTML(station.level)}</span>
        <span class="cam-hud br">SIMULATED FEED</span>
      </div>
      <div class="camera-meta">
        <div class="mini-card"><small>分辨率</small><b>${escapeHTML(camera.resolution)}</b></div>
        <div class="mini-card"><small>帧率</small><b>${camera.fps} fps <span>模拟</span></b></div>
        <div class="mini-card"><small>监控视场</small><b style="font-size:11px">${escapeHTML(camera.view)}</b></div>
        <div class="mini-card"><small>画面状态</small><b style="color:#8fe0d2;font-size:12px">在线</b></div>
      </div>
      <div class="camera-ai"><span><b>画面分析：</b>未发现人员违规或设备异常（模拟）</span><small>未接入真实视频分析模型</small></div>
      <div class="modal-section-title">切换摄像头 <small>${CAMERAS.length} 路模拟画面</small></div>
      <div class="camera-thumbs">${thumbs}</div>
      <div class="modal-actions">
        <span style="color:#7c9195;font-size:10px;margin-right:auto">${escapeHTML(camera.desc)}</span>
        <button class="btn btn-ghost" type="button" data-close="true">关闭</button>
      </div>
    `;
  }

  function renderHistoryModal() {
    const list = state.logs.length
      ? state.logs.map((log) => {
          const levelLabel = log.level === 'critical' ? '报警' : log.level === 'warning' ? '预警' : '记录';
          return `<div class="history-item">
            <span class="history-time">${timeText(log.time)}</span>
            <span class="history-level ${log.level}">${levelLabel}</span>
            <span class="history-text">${escapeHTML(log.text)}<small>${escapeHTML(log.source || '系统')}${log.sensorId ? ` · ${escapeHTML(log.sensorId)}` : ''}</small></span>
          </div>`;
        }).join('')
      : '<div class="alarm-empty"><b>暂无记录</b><small>系统运行后产生的报警与操作记录会显示在这里</small></div>';
    $('#modalContent').innerHTML = `
      <div class="modal-head">
        <div class="modal-title">
          <span class="eyebrow">ALARM HISTORY</span>
          <h2 id="modalTitle">报警记录</h2>
          <p>共 ${state.logs.length} 条记录 · 按时间倒序 · 当前演示会话</p>
        </div>
        <button class="modal-close" type="button" data-close="true" aria-label="关闭">${icon('close')}</button>
      </div>
      <div class="history-list">${list}</div>
      <div class="modal-actions"><span class="spacer"></span><button class="btn btn-ghost" type="button" data-close="true">关闭</button></div>
    `;
  }

  function renderInfoModal() {
    const thresholdRows = Object.entries(SENSOR_TYPES).map(([key, type]) => `
      <tr><td>${escapeHTML(type.label)}</td><td>${escapeHTML(type.symbol)}</td><td>${escapeHTML(type.thresholdText)}</td><td>${escapeHTML(type.unit)}</td></tr>
    `).join('');
    $('#modalContent').innerHTML = `
      <div class="modal-head">
        <div class="modal-title">
          <span class="eyebrow">SYSTEM NOTES</span>
          <h2 id="modalTitle">系统说明</h2>
          <p>庆阳矿区矿井智能报警系统 · 课程设计 / 演示原型</p>
        </div>
        <button class="modal-close" type="button" data-close="true" aria-label="关闭">${icon('close')}</button>
      </div>
      <p class="info-lead">本系统以甘肃省庆阳市陇东综合能源基地的深部矿井为背景，用浏览器模拟“多点位传感器 + 摄像头 + 智能报警”的监测场景。</p>
      <p class="info-copy">${escapeHTML(REGION.context)}</p>
      <div class="info-box">
        <b>庆阳场景依据</b>
        <p>庆阳煤炭储量巨大，是陇东综合能源基地的重要组成部分；煤层埋藏深、地质条件复杂，顶板水、冲击地压、油型气和高地温等复合灾害交织。系统据此设置 -900m / -980m 两个水平、9 个监测点位，并用甲烷/油型气、CO、O₂、温度、粉尘、风速、CO₂、水位、烟雾和围岩应力等参数进行演示。<br><a href="https://www.stdaily.com/web/gdxw/2025-12/25/content_453214.html" target="_blank" rel="noopener">参考：科技日报《中国煤科西安研究院破解庆阳煤炭复合灾害治理难题》（2025-12-25）</a></p>
      </div>
      <div class="info-box">
        <b>系统功能</b>
        <ul class="info-list">
          <li>9 个矿井点位、26 个传感器、6 路模拟摄像头</li>
          <li>点击剖面图点位查看参数与图像</li>
          <li>点击传感器查看实时曲线、阈值、档案和处置建议</li>
          <li>点击摄像头查看模拟画面并切换 6 路画面</li>
          <li>阈值报警、趋势研判、报警确认与报警记录</li>
          <li>4 类模拟演练：瓦斯超限、CO 升高、水位上涨、应力升高</li>
        </ul>
      </div>
      <div class="info-box">
        <b>AI 研判方法（演示）</b>
        <p>AI 风险指数是浏览器中的规则计算，不是训练好的机器学习模型：综合“最大偏离度、异常项平均偏离度、异常点数量”计算 0–100 指数，并结合短时趋势给出“重点关注”提示。它用于演示监控大屏的交互和报警优先级，不具备真实预测能力。</p>
      </div>
      <div class="modal-section-title">演示阈值 <small>仅用于交互演示，不是生产标准</small></div>
      <table class="threshold-table">
        <thead><tr><th>参数</th><th>符号</th><th>预警 / 报警阈值</th><th>单位</th></tr></thead>
        <tbody>${thresholdRows}</tbody>
      </table>
      <div class="info-box" style="border-color:rgba(255,102,102,.2);background:rgba(255,102,102,.035)">
        <b style="color:#ffb0b0">模拟边界</b>
        <p>${escapeHTML(REGION.disclaimer)} 所有摄像头画面为 SVG 示意，不是真实监控视频。系统未接入真实矿井、真实传感器、真实视频分析模型或生产调度系统。</p>
      </div>
      <div class="info-author">
        <span class="user-avatar">李</span>
        <div><b>李守慧</b><small>学号 2026741137 · 庆阳矿区矿井智能报警系统</small></div>
      </div>
      <div class="modal-actions"><span class="spacer"></span><button class="btn btn-ghost" type="button" data-close="true">关闭</button></div>
    `;
  }

  function renderModal(resetScroll = false) {
    if (!state.modal) return;
    const modal = $('.modal');
    const top = resetScroll ? 0 : modal.scrollTop;
    const type = state.modal.type;
    if (type === 'station') renderStationModal();
    if (type === 'sensor') renderSensorModal();
    if (type === 'camera') renderCameraModal();
    if (type === 'history') renderHistoryModal();
    if (type === 'info') renderInfoModal();
    modal.scrollTop = top;
  }

  function openModal(type, id) {
    state.modal = { type, id };
    const root = $('#modalRoot');
    const modal = $('.modal', root);
    modal.classList.remove('modal-wide', 'modal-narrow');
    if (type === 'station' || type === 'camera') modal.classList.add('modal-wide');
    if (type === 'history' || type === 'info') modal.classList.add('modal-narrow');
    root.hidden = false;
    document.body.classList.add('modal-open');
    renderModal(true);
  }

  function closeModal() {
    state.modal = null;
    $('#modalRoot').hidden = true;
    $('#modalContent').innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  function openStation(id) {
    openModal('station', id);
  }

  function openSensor(id) {
    openModal('sensor', id);
  }

  function openCamera(id) {
    openModal('camera', id);
  }

  function openHistory() {
    openModal('history', null);
  }

  function openInfo() {
    openModal('info', null);
  }

  function acknowledge(sensorId) {
    const sensor = state.sensors.get(sensorId);
    if (!sensor || sensor.status === 'normal') return;
    if (state.ack.has(sensorId)) return;
    state.ack.set(sensorId, true);
    const type = typeOf(sensor);
    const station = stationOf(sensor);
    addLog('info', `确认报警：${station.short} ${sensorId} ${type.label} ${formatValue(sensor)}${type.unit}`, sensorId, '人工确认');
    render();
    if (state.modal && (state.modal.type === 'sensor' || state.modal.type === 'station')) renderModal();
    showToast('已确认报警，报警项将在参数恢复后自动解除', 'ok');
  }

  function triggerDrill(id) {
    const drill = DRILLS.find((item) => item.id === id);
    if (!drill) return;
    state.forced.set(drill.sensorId, drill.value);
    state.drill = id;
    state.ack.delete(drill.sensorId);
    const drillSensor = state.sensors.get(drill.sensorId);
    if (drillSensor) drillSensor.value = drill.value;
    addLog('warning', `演练触发：${drill.desc}`, drill.sensorId, '应急演练');
    tick();
    showToast(`已触发演练：${drill.desc}`, 'danger');
  }

  function resetAll() {
    state.forced.clear();
    state.drill = null;
    state.ack.clear();
    state.sensors.forEach((sensor) => {
      const type = typeOf(sensor);
      sensor.value = roundTo(sensor.baseline, type.precision);
      sensor.history = initialHistory({ ...sensor, baseline: sensor.baseline }, sensor.baseline);
      sensor.status = 'normal';
      state.statuses.set(sensor.id, 'normal');
      state.since.delete(sensor.id);
    });
    state.activeAlarms = [];
    state.risk = 6;
    addLog('info', '恢复正常：所有监测值回到基线，演练场景已解除', null, '系统');
    render();
    if (state.modal && (state.modal.type === 'sensor' || state.modal.type === 'station')) renderModal();
    showToast('已恢复正常监测状态', 'ok');
  }

  function locateStation(stationId) {
    const station = stationById.get(stationId);
    if (!station) return;
    closeModal();
    state.located = stationId;
    renderMapStations();
    const node = document.querySelector(`.station-node[data-id="${stationId}"]`);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      state.located = null;
      renderMapStations();
    }, 2600);
    showToast(`已定位：${station.name}`, 'ok');
  }

  function showToast(message, tone = '') {
    const root = $('#toastRoot');
    const toast = document.createElement('div');
    toast.className = `toast ${tone === 'danger' ? 'is-danger' : tone === 'ok' ? 'is-ok' : ''}`;
    toast.innerHTML = `${icon(tone === 'danger' ? 'alarm' : tone === 'ok' ? 'shield' : 'info')}<span>${escapeHTML(message)}</span>`;
    root.appendChild(toast);
    window.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.style.transition = 'all .25s ease';
      window.setTimeout(() => toast.remove(), 260);
    }, 2800);
  }

  function updateClock() {
    const now = new Date();
    $('#clock').textContent = timeText(now);
    $('#date').textContent = dateText(now);
    $$('.js-camera-time').forEach((element) => { element.textContent = timeText(now); });
  }

  function bindEvents() {
    $('#btnHistory').addEventListener('click', openHistory);
    $('#btnInfo').addEventListener('click', openInfo);
    $('#btnResetNormal').addEventListener('click', resetAll);

    document.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const close = target.closest('[data-close]');
      if (close) {
        event.preventDefault();
        closeModal();
        return;
      }
      const ack = target.closest('[data-ack]');
      if (ack) {
        event.stopPropagation();
        acknowledge(ack.dataset.ack);
        return;
      }
      const drill = target.closest('[data-drill]');
      if (drill) {
        triggerDrill(drill.dataset.drill);
        return;
      }
      const filter = target.closest('[data-filter]');
      if (filter) {
        state.filter = filter.dataset.filter;
        renderSensorTable();
        return;
      }
      const locate = target.closest('[data-locate]');
      if (locate) {
        locateStation(locate.dataset.locate);
        return;
      }
      const sensor = target.closest('[data-sensor]');
      if (sensor) {
        openSensor(sensor.dataset.sensor);
        return;
      }
      const camera = target.closest('[data-camera]');
      if (camera) {
        openCamera(camera.dataset.camera);
        return;
      }
      const station = target.closest('[data-station]');
      if (station) {
        openStation(station.dataset.station);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.modal) closeModal();
    });
  }

  function init() {
    addLog('info', '系统启动，进入实时监测（庆阳矿区模拟1号深井）', null, '系统');
    initSensors();
    bindEvents();
    renderCameras();
    tick();
    updateClock();
    window.setInterval(tick, 2000);
    window.setInterval(updateClock, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

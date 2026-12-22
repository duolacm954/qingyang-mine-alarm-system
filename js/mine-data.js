/* 庆阳矿区矿井智能报警系统 — 演示数据
 * 所有实时值、报警、图像均为浏览器内模拟，不对应真实矿井或真实传感器。
 */
(function () {
  const REGION = {
    province: '甘肃省',
    city: '庆阳市',
    base: '陇东综合能源基地',
    mine: '庆阳矿区 · 模拟1号深井',
    shortMine: '庆阳矿区 1号井',
    context:
      '庆阳煤炭资源丰富，煤层埋藏深、地质条件复杂，顶板水、冲击地压、油型气和高地温等复合灾害交织。本系统以庆阳矿区某模拟深井为场景，展示深部矿井多源感知与智能报警的交互方式。',
    disclaimer:
      '本页面为课程设计/演示原型，传感器数值、报警、AI 风险指数和摄像头画面均由浏览器模拟生成，不代表真实矿井监测数据，不得用于生产或安全决策。'
  };

  const SENSOR_TYPES = {
    CH4: {
      label: '甲烷/油型气', symbol: 'CH₄', unit: '%', color: '#f3b84a',
      min: 0, max: 2.5, precision: 2,
      warnHigh: 0.8, critHigh: 1.0,
      range: '0–2.5%', accuracy: '±0.05%',
      thresholdText: '预警 ≥0.80% / 报警 ≥1.00%',
      advice: '立即停止作业、切断电源、加强通风并撤离人员，核查传感器与油型气涌出情况。'
    },
    CO: {
      label: '一氧化碳', symbol: 'CO', unit: 'ppm', color: '#bd91ff',
      min: 0, max: 100, precision: 0,
      warnHigh: 24, critHigh: 50,
      range: '0–100 ppm', accuracy: '±2 ppm',
      thresholdText: '预警 ≥24 ppm / 报警 ≥50 ppm',
      advice: '佩戴自救器，加强通风，排查火源与电气设备，必要时组织撤离。'
    },
    O2: {
      label: '氧气', symbol: 'O₂', unit: '%', color: '#63d8ff',
      min: 0, max: 25, precision: 1,
      warnLow: 19.5, critLow: 18.0,
      range: '0–25%', accuracy: '±0.2%',
      thresholdText: '预警 ≤19.5% / 报警 ≤18.0%',
      advice: '检查通风设施和密闭，禁止贸然进入低氧区域，必要时佩戴自救器撤离。'
    },
    TEMP: {
      label: '温度', symbol: 'T', unit: '℃', color: '#ff9a63',
      min: 0, max: 40, precision: 1,
      warnHigh: 26, critHigh: 30,
      range: '0–40 ℃', accuracy: '±0.5 ℃',
      thresholdText: '预警 ≥26 ℃ / 报警 ≥30 ℃',
      advice: '检查设备负荷与通风情况，关注高地温影响，必要时停止作业并撤离。'
    },
    DUST: {
      label: '粉尘', symbol: '尘', unit: 'mg/m³', color: '#c9b794',
      min: 0, max: 12, precision: 1,
      warnHigh: 4, critHigh: 8,
      range: '0–12 mg/m³', accuracy: '±0.3 mg/m³',
      thresholdText: '预警 ≥4.0 / 报警 ≥8.0',
      advice: '开启喷雾降尘，检查除尘系统与风流，作业人员佩戴防尘用品。'
    },
    WIND: {
      label: '风速', symbol: '风', unit: 'm/s', color: '#57dfc6',
      min: 0, max: 8, precision: 1,
      warnLow: 0.25, warnHigh: 4.0, critLow: 0.1, critHigh: 6.0,
      range: '0–8 m/s', accuracy: '±0.1 m/s',
      thresholdText: '预警 <0.25 或 >4.0 / 报警 <0.1 或 >6.0',
      advice: '检查风机、风门和风筒，调整通风系统，防止瓦斯积聚或风流短路。'
    },
    CO2: {
      label: '二氧化碳', symbol: 'CO₂', unit: '%', color: '#ff83ba',
      min: 0, max: 2, precision: 2,
      warnHigh: 0.5, critHigh: 1.0,
      range: '0–2.0%', accuracy: '±0.05%',
      thresholdText: '预警 ≥0.50% / 报警 ≥1.00%',
      advice: '加强通风，检查密闭与采空区，确认人员撤离和气体监测正常。'
    },
    WATER: {
      label: '水位', symbol: '水', unit: 'm', color: '#69a6ff',
      min: 0, max: 1.5, precision: 2,
      warnHigh: 0.5, critHigh: 1.0,
      range: '0–1.5 m', accuracy: '±0.02 m',
      thresholdText: '预警 ≥0.50 m / 报警 ≥1.00 m',
      advice: '启动排水泵，检查水仓、管路和顶板出水情况，必要时撤离受威胁区域。'
    },
    SMOKE: {
      label: '烟雾', symbol: '烟', unit: '%', color: '#ff6d6d',
      min: 0, max: 50, precision: 0,
      warnHigh: 15, critHigh: 30,
      range: '0–50%', accuracy: '±2%',
      thresholdText: '预警 ≥15% / 报警 ≥30%',
      advice: '排查火源、电缆和电气设备，准备灭火器材，按火灾预案组织处置。'
    },
    STRESS: {
      label: '围岩应力', symbol: '应', unit: 'MPa', color: '#ff8d5c',
      min: 0, max: 50, precision: 1,
      warnHigh: 28, critHigh: 36,
      range: '0–50 MPa', accuracy: '±1 MPa',
      thresholdText: '预警 ≥28 MPa / 报警 ≥36 MPa',
      advice: '关注冲击地压风险，控制推进速度，检查支护与卸压措施，限制人员进入。'
    }
  };

  const STATIONS = [
    {
      id: 'main-gate', name: '主井口', short: '主井口', depth: '地表 0 m', level: '地表',
      x: 160, y: 95, side: 'right',
      desc: '人员与设备升降井口，布置井口风速、温度传感器和井口全景摄像头。',
      sensors: ['WIND-01', 'TEMP-01'], cameras: ['CAM-01']
    },
    {
      id: 'bottom-yard', name: '井底车场', short: '井底车场', depth: '-900 m', level: '-900m 水平',
      x: 260, y: 270, side: 'bottom',
      desc: '人员、材料与矸石运输枢纽，布置 CO、风速传感器和车场摄像头。',
      sensors: ['CO-01', 'WIND-02'], cameras: ['CAM-02']
    },
    {
      id: 'substation', name: '中央变电所', short: '中央变电所', depth: '-900 m', level: '-900m 水平',
      x: 420, y: 270, side: 'top',
      desc: '井下供电核心场所，重点监测环境温度与烟雾，防范电气火灾。',
      sensors: ['TEMP-02', 'SMOKE-01'], cameras: []
    },
    {
      id: 'refuge', name: '避难硐室', short: '避难硐室', depth: '-900 m', level: '-900m 水平',
      x: 560, y: 270, side: 'bottom',
      desc: '灾变时人员避难场所，持续监测氧气和二氧化碳浓度。',
      sensors: ['O2-02', 'CO2-01'], cameras: []
    },
    {
      id: 'return-airway', name: '回风巷', short: '回风巷', depth: '-900 m', level: '-900m 水平',
      x: 740, y: 270, side: 'top',
      desc: '采掘工作面回风通道，布置甲烷/油型气、CO、风速传感器与回风巷摄像头，是瓦斯与油型气监测的重点区域。',
      sensors: ['CH4-03', 'CO-04', 'WIND-04'], cameras: ['CAM-06']
    },
    {
      id: 'pump-room', name: '水泵房', short: '水泵房', depth: '-980 m', level: '-980m 水平',
      x: 230, y: 430, side: 'bottom',
      desc: '深部中央排水泵房，重点监测水仓水位和环境温度，防范顶板水与突水风险。',
      sensors: ['WATER-01', 'TEMP-03'], cameras: ['CAM-05']
    },
    {
      id: 'coal-face-a', name: '采煤工作面 A', short: '采煤面 A', depth: '-980 m', level: '-980m 水平',
      x: 430, y: 430, side: 'top',
      desc: '深部采煤工作面，重点监测甲烷/油型气、CO、粉尘、温度、风速与围岩应力，是复合灾害风险最集中的区域。',
      sensors: ['CH4-01', 'CO-02', 'DUST-01', 'TEMP-04', 'WIND-03', 'STRESS-01'], cameras: ['CAM-03']
    },
    {
      id: 'heading-b', name: '掘进工作面 B', short: '掘进面 B', depth: '-980 m', level: '-980m 水平',
      x: 640, y: 430, side: 'bottom',
      desc: '深部掘进工作面，布置甲烷/油型气、氧气、CO、粉尘和围岩应力传感器，重点防范瓦斯、缺氧与冲击地压风险。',
      sensors: ['CH4-02', 'O2-01', 'CO-03', 'DUST-02', 'STRESS-02'], cameras: ['CAM-04']
    },
    {
      id: 'explosive-store', name: '炸药库', short: '炸药库', depth: '-980 m', level: '-980m 水平',
      x: 800, y: 430, side: 'top',
      desc: '井下爆破器材存放点，布置温度、烟雾传感器，重点防范火灾与爆炸风险。',
      sensors: ['TEMP-05', 'SMOKE-02'], cameras: []
    }
  ];

  function sensor(id, stationId, type, baseline, extra) {
    return Object.assign({
      id, stationId, type, baseline,
      signal: 96,
      height: '2.0 m',
      installDate: '2026-11-08',
      calibration: '2026-11-20',
      power: '本安型 DC 24V'
    }, extra || {});
  }

  const SENSORS = [
    sensor('WIND-01', 'main-gate', 'WIND', 2.2, {height: '井口 3.0 m', signal: 98}),
    sensor('TEMP-01', 'main-gate', 'TEMP', 21.5, {height: '井口 2.6 m', signal: 97}),

    sensor('CO-01', 'bottom-yard', 'CO', 9.5, {height: '2.2 m', signal: 96}),
    sensor('WIND-02', 'bottom-yard', 'WIND', 1.7, {height: '2.0 m', signal: 95}),

    sensor('TEMP-02', 'substation', 'TEMP', 24.6, {height: '1.8 m', signal: 99}),
    sensor('SMOKE-01', 'substation', 'SMOKE', 4.5, {height: '3.2 m', signal: 97}),

    sensor('O2-02', 'refuge', 'O2', 20.8, {height: '1.8 m', signal: 98}),
    sensor('CO2-01', 'refuge', 'CO2', 0.14, {height: '1.6 m', signal: 97}),

    sensor('CH4-03', 'return-airway', 'CH4', 0.55, {height: '2.4 m', signal: 96, calibration: '2026-12-12'}),
    sensor('CO-04', 'return-airway', 'CO', 18.0, {height: '2.2 m', signal: 95}),
    sensor('WIND-04', 'return-airway', 'WIND', 2.6, {height: '2.6 m', signal: 96}),

    sensor('WATER-01', 'pump-room', 'WATER', 0.28, {height: '水仓 0.8 m', signal: 95, calibration: '2026-12-06'}),
    sensor('TEMP-03', 'pump-room', 'TEMP', 23.8, {height: '1.8 m', signal: 96}),

    sensor('CH4-01', 'coal-face-a', 'CH4', 0.42, {height: '1.8 m', signal: 96}),
    sensor('CO-02', 'coal-face-a', 'CO', 14.0, {height: '1.8 m', signal: 95, calibration: '2026-12-10'}),
    sensor('DUST-01', 'coal-face-a', 'DUST', 3.1, {height: '2.0 m', signal: 94}),
    sensor('TEMP-04', 'coal-face-a', 'TEMP', 25.4, {height: '2.0 m', signal: 96}),
    sensor('WIND-03', 'coal-face-a', 'WIND', 1.4, {height: '2.2 m', signal: 95}),
    sensor('STRESS-01', 'coal-face-a', 'STRESS', 24.2, {height: '支架 1.5 m', signal: 93, calibration: '2026-11-28'}),

    sensor('CH4-02', 'heading-b', 'CH4', 0.34, {height: '1.7 m', signal: 97}),
    sensor('O2-01', 'heading-b', 'O2', 20.6, {height: '1.7 m', signal: 96}),
    sensor('CO-03', 'heading-b', 'CO', 12.0, {height: '1.8 m', signal: 95}),
    sensor('DUST-02', 'heading-b', 'DUST', 2.6, {height: '1.9 m', signal: 94}),
    sensor('STRESS-02', 'heading-b', 'STRESS', 22.6, {height: '迎头 1.4 m', signal: 92, calibration: '2026-11-28'}),

    sensor('TEMP-05', 'explosive-store', 'TEMP', 22.1, {height: '1.8 m', signal: 97}),
    sensor('SMOKE-02', 'explosive-store', 'SMOKE', 3.2, {height: '3.0 m', signal: 96})
  ];

  const CAMERAS = [
    {
      id: 'CAM-01', stationId: 'main-gate', name: '主井口全景', image: 'assets/cameras/cam-01.svg',
      resolution: '1920×1080', fps: 25, view: '井口、提升系统与地面运输',
      desc: '井口人员、车辆和提升设备运行画面，模拟监控场景。'
    },
    {
      id: 'CAM-02', stationId: 'bottom-yard', name: '井底车场', image: 'assets/cameras/cam-02.svg',
      resolution: '1920×1080', fps: 25, view: '-900m 车场轨道与矿车',
      desc: '井底车场运输线路、矿车和人员通行情况，模拟监控场景。'
    },
    {
      id: 'CAM-03', stationId: 'coal-face-a', name: '采煤工作面 A', image: 'assets/cameras/cam-03.svg',
      resolution: '1920×1080', fps: 25, view: '-980m 采煤工作面',
      desc: '采煤机、液压支架与刮板输送机区域，模拟监控场景。'
    },
    {
      id: 'CAM-04', stationId: 'heading-b', name: '掘进工作面 B', image: 'assets/cameras/cam-04.svg',
      resolution: '1920×1080', fps: 25, view: '-980m 掘进迎头',
      desc: '掘进机、风筒和临时支护区域，模拟监控场景。'
    },
    {
      id: 'CAM-05', stationId: 'pump-room', name: '水泵房', image: 'assets/cameras/cam-05.svg',
      resolution: '1920×1080', fps: 25, view: '-980m 中央水泵房',
      desc: '排水泵、管路、水仓与电气控制柜，模拟监控场景。'
    },
    {
      id: 'CAM-06', stationId: 'return-airway', name: '回风巷', image: 'assets/cameras/cam-06.svg',
      resolution: '1920×1080', fps: 25, view: '-900m 回风巷',
      desc: '回风巷、风筒、线缆与人员通行区域，模拟监控场景。'
    }
  ];

  const INITIAL_FORCED = {
    'CH4-03': 1.06,
    'CO-02': 31,
    'WATER-01': 0.58
  };

  const DRILLS = [
    { id: 'gas', label: '瓦斯超限', sensorId: 'CH4-03', value: 1.18, desc: '回风巷甲烷/油型气升高至 1.18%' },
    { id: 'co', label: 'CO 升高', sensorId: 'CO-02', value: 42, desc: '采煤面 A 一氧化碳升高至 42 ppm' },
    { id: 'water', label: '水位上涨', sensorId: 'WATER-01', value: 0.82, desc: '水泵房水位上涨至 0.82 m' },
    { id: 'stress', label: '应力升高', sensorId: 'STRESS-01', value: 38.5, desc: '采煤面 A 围岩应力升高至 38.5 MPa' }
  ];

  window.MINE_DATA = {
    REGION, SENSOR_TYPES, STATIONS, SENSORS, CAMERAS, INITIAL_FORCED, DRILLS
  };
})();

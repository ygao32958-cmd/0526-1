let rainData = null;
let lastUpdateTime = "";
let isSidebarOpen = true;
let currentView = "map";
let sidebarWidth = 220;
let collapsedWidth = 60;
let currentSidebarW = 220; // 用於平滑動畫
let dashboardScrollY = 0; // 看板滾動位置
let dragStartY = 0; // 用於計算拖曳距離

const stationCoords = {
  "湖田國小": { lat: 25.1528, lon: 121.5323 },
  "大屯國小": { lat: 25.1741, lon: 121.4925 },
  "桃源國中": { lat: 25.1397, lon: 121.4914 },
  "北投國小": { lat: 25.1321, lon: 121.5005 },
  "陽明高中": { lat: 25.0945, lon: 121.5148 },
  "太平國小": { lat: 25.0610, lon: 121.5111 },
  "民生國中": { lat: 25.0602, lon: 121.5606 },
  "中正國中": { lat: 25.0336, lon: 121.5201 },
  "三興國小": { lat: 25.0303, lon: 121.5583 },
  "格致國中": { lat: 25.1362, lon: 121.5387 },
  "平等國小": { lat: 25.1278, lon: 121.5714 },
  "至善國中": { lat: 25.1014, lon: 121.5489 },
  "碧湖國小": { lat: 25.0811, lon: 121.5878 },
  "東湖國小": { lat: 25.0689, lon: 121.6169 },
  "瑠公國中": { lat: 25.0372, lon: 121.5847 },
  "舊莊國小": { lat: 25.0402, lon: 121.6186 },
  "博嘉國小": { lat: 25.0000, lon: 121.5886 },
  "北政國中": { lat: 24.9861, lon: 121.5786 },
  "長安國小": { lat: 25.0489, lon: 121.5283 },
  "萬華國中": { lat: 25.0278, lon: 121.4986 },
  "台灣大學(新)": { lat: 25.0175, lon: 121.5397 },
  "雙園": { lat: 25.0232, lon: 121.4925 },
  "中洲": { lat: 25.1235, lon: 121.4608 }
};

let hoveredStation = null; // 當前滑鼠懸停的測站資訊

let mappa;
let myMap;
let p5Canvas; // 儲存 p5.js 畫布實例
let mapOptions = {
  lat: 25.0330, // 台北市政府大約緯度
  lng: 121.5654, // 台北市政府大約經度
  zoom: 12,
  style: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png' // OpenStreetMap 地圖樣式
};

const apiUrl = "https://wic.gov.taipei/OpenData/API/Rain/Get?stationNo=&loginId=open_rain&dataKey=85452C1D";
// 改用 corsproxy.io 作為代理伺服器，通常比 AllOrigins 更穩定
const proxyUrl = "https://corsproxy.io/?";

function setup() {
  p5Canvas = createCanvas(windowWidth, windowHeight); // 儲存 p5.js 畫布實例
  fetchRainData();
  textFont('sans-serif');
  
  // 移除網頁預設邊距，防止畫面位移產生捲軸
  let canvasElement = document.querySelector('canvas');
  if (canvasElement) canvasElement.style.display = 'block';
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';
  
  // 初始化 Mappa
  mappa = new Mappa('Leaflet');
  myMap = mappa.tileMap(mapOptions);
  myMap.overlay(p5Canvas.elt); // 將 p5.js 畫布疊加到地圖上方

  // 移除原本的 onChange，改在 draw 裡面每秒 60 幀更新以確保動畫同步
  myMap.onChange(() => {}); 

  // 每 10 分鐘自動更新一次資料
  setInterval(fetchRainData, 600000);
}

function fetchRainData() {
  // 使用 encodeURIComponent 確保網址特殊字元正確傳遞
  loadJSON(proxyUrl + apiUrl, (data) => {
    console.log("原始回傳資料:", data); // 方便在開發者工具(F12)查看格式
    
    // 自動判斷資料位置：有些 API 會包在 data 或 Data 屬性下
    if (Array.isArray(data)) {
      rainData = data;
    } else if (data && data.data && Array.isArray(data.data)) {
      rainData = data.data;
    } else if (data && data.Data && Array.isArray(data.Data)) {
      rainData = data.Data;
    } else {
      rainData = "ERROR"; // 標記為格式錯誤
    }
    
    lastUpdateTime = new Date().toLocaleTimeString();
  }, (error) => {
    console.error("API 請求失敗，可能原因：Proxy 擁塞或 API 暫時斷線。", error);
    // 將錯誤訊息存入 rainData 以便在畫面上顯示具體狀況
    rainData = "TIMEOUT_OR_OFFLINE"; 
  });
}

function draw() {
  // 根據模式處理背景
  if (currentView === "dashboard") {
    background(245); // 看板模式：畫上灰色背景遮住底層地圖
  } else {
    clear(); // 地圖模式：清空畫布使背景透明，露出底層地圖
  }

  // 平滑側邊欄動畫
  let targetW = isSidebarOpen ? sidebarWidth : collapsedWidth;
  currentSidebarW = lerp(currentSidebarW, targetW, 0.15);

  // 確保 Leaflet 地圖容器始終填滿背景
  if (myMap && myMap.map) {
    let mapContainer = myMap.map.getContainer();
    if (mapContainer) {
      mapContainer.style.position = 'absolute';
      mapContainer.style.left = '0px';
      mapContainer.style.top = '0px';
      mapContainer.style.width = width + 'px';
      mapContainer.style.height = height + 'px';
      mapContainer.style.zIndex = -1; // 確保地圖在 p5.js 畫布下方
      
      mapContainer.style.opacity = "1";
      let controls = mapContainer.querySelector('.leaflet-control-container');
      if (controls) {
        controls.style.display = currentView === "map" ? "block" : "none";
        // 將地圖控制項（縮放按鈕）向右推，避免被側邊欄擋住
        controls.style.marginLeft = currentSidebarW + 'px';
        controls.style.transition = 'margin-left 0.1s';
      }
    }
  }

  // 繪製主要內容區
  if (currentView === "dashboard") {
    push();
    translate(currentSidebarW, 0);
    drawDashboard(width - currentSidebarW);
    pop();
  } else {
    push();
    drawMap(width);
    pop();
  }

  // 繪製側邊欄
  drawSidebar();
}

function drawDashboard(w) {
  textSize(24);
  textStyle(BOLD);
  textAlign(LEFT, TOP);
  fill(44, 62, 80);
  text("台北市即時雨量看板", 40, 40);
  
  textSize(14);
  if (!rainData) {
    text("正在抓取資料...", 30, 100);
    return;
  }
  if (rainData === "TIMEOUT_OR_OFFLINE") {
    text("連線超時或 API 無回應，請稍後再試", 30, 100);
    return;
  }
  if (rainData === "ERROR" || !Array.isArray(rainData)) {
    text("資料格式異常", 30, 100);
    return;
  }
  
  textStyle(NORMAL);
  fill(127, 140, 141);
  textAlign(LEFT, TOP);
  text(`最後更新時間: ${lastUpdateTime}`, 40, 75);

  // 計算網格佈局
  let cardW = 200;
  let cardH = 60;
  let spacing = 15;
  let colW = cardW + 20;
  let cols = max(1, floor((w - 60) / colW));
  let rows = ceil(rainData.length / cols);
  let totalContentH = 110 + rows * (cardH + spacing) + 40;

  // 限制滾動範圍
  let minScroll = min(0, height - totalContentH);
  dashboardScrollY = constrain(dashboardScrollY, minScroll, 0);

  // 繪製滾動區域與裁剪遮罩
  drawingContext.save(); // 保存原生 Canvas 狀態
  drawingContext.beginPath();
  // 建立裁剪區域，防止卡片滾動時蓋過標題
  drawingContext.rect(0, 105, w, height - 105);
  drawingContext.clip();

  push();
  translate(0, dashboardScrollY);
  
  for (let i = 0; i < rainData.length; i++) {
    let col = i % cols;
    let row = floor(i / cols);
    let xPos = 40 + col * colW;
    let yPos = 110 + row * (cardH + spacing);

    let station = rainData[i];
    let sName = station.stationName || station.StationName || "未知測站";
    let rainVal = (station.rain !== undefined) ? station.rain : (station.Rain || 0);
    
    // 繪製卡片
    fill(255);
    stroke(230); // 改用邊框代替陰影，提升效能
    strokeWeight(1);
    rect(xPos, yPos, cardW, cardH, 8);
    noStroke();
    
    // 測站名稱
    fill(52, 73, 94);
    textSize(15);
    textStyle(BOLD);
    text(sName, xPos + 15, yPos + 15);
    
    // 雨量數值
    textStyle(NORMAL);
    if (rainVal > 0) fill(41, 128, 185); else fill(149, 165, 166);
    textSize(13);
    text(`雨量: ${rainVal} mm`, xPos + 15, yPos + 38);
  }
  pop();
  drawingContext.restore();
}

function drawMap(w) {
  textSize(24);
  textStyle(BOLD);
  textAlign(LEFT, TOP);
  fill(44, 62, 80);
  text("台北市降雨空間分佈", currentSidebarW + 40, 40);

  if (!rainData || rainData === "ERROR" || !myMap || !myMap.map) {
    return;
  }

  drawRainDataOnMap();
  drawLegend(w);
  drawHoverInfo(); // 繪製懸停提示框
}

// 這個函數專門用於在地圖上繪製雨量點，由 Mappa 的 onChange 事件觸發
function drawRainDataOnMap() {
  if (!rainData || rainData === "ERROR" || !myMap || !myMap.map) return;
  
  hoveredStation = null; // 每一幀重置懸停狀態

  for (let station of rainData) {
    let sName = station.stationName || station.StationName || "未知測站";
    // 優先使用提供的對照表，若無則使用原始資料座標
    let lat = stationCoords[sName] ? stationCoords[sName].lat : (station.lat || station.Lat);
    let lon = stationCoords[sName] ? stationCoords[sName].lon : (station.lon || station.Lon);
    let rainVal = (station.rain !== undefined) ? station.rain : (station.Rain || 0);

    if (lon && lat) {
      // 將經緯度轉換為 p5.js 畫布上的像素座標
      const pos = myMap.latLngToPixel(lat, lon);
      let x = pos.x;
      let y = pos.y;
      
      let size = map(rainVal, 0, 50, 12, 100, true);
      
      // 偵測滑鼠是否懸停在圓點內
      if (dist(mouseX, mouseY, x, y) < size / 2 + 5) {
        hoveredStation = { sName, rainVal, x, y, lat, lon };
      }

      // 採用紅色的圓標顯示，若雨量超過 40mm 則閃爍示警
      if (rainVal <= 40 || frameCount % 60 < 30) {
        noStroke();
        fill(255, 0, 0, 80); // 紅色光暈
        circle(x, y, size * 1.4);
        fill(200, 0, 0, 200); // 紅色核心
        circle(x, y, size);
      }
      
      // 顯示站名
      fill(44, 62, 80);
      textSize(11);
      textAlign(CENTER);
      text(sName, x, y + size/2 + 15);
    }
  }
}

function drawHoverInfo() {
  if (hoveredStation) {
    let { sName, rainVal, lat, lon } = hoveredStation;
    let boxW = 180;
    let boxH = 75;
    let bx = mouseX + 15;
    let by = mouseY + 15;

    // 避免超出邊界
    if (bx + boxW > width) bx = mouseX - boxW - 15;
    if (by + boxH > height) by = mouseY - boxH - 15;

    fill(255, 250);
    stroke(200, 0, 0);
    strokeWeight(2);
    rect(bx, by, boxW, boxH, 8);

    noStroke();
    fill(44, 62, 80);
    textAlign(LEFT, TOP);
    textStyle(BOLD);
    text(sName, bx + 12, by + 12);
    textStyle(NORMAL);
    text(`雨量：${rainVal} mm`, bx + 12, by + 32);
    textSize(10);
    fill(127, 140, 141);
    text(`經緯度：${lat.toFixed(4)}, ${lon.toFixed(4)}`, bx + 12, by + 52);
  }
}

function getRainIntensityColor(val) {
  if (val <= 0) return [189, 195, 199];   // 灰色 (無降雨)
  if (val < 10) return [52, 152, 219];   // 淺藍 (小雨)
  if (val < 40) return [41, 128, 185];   // 深藍 (大雨)
  if (val < 100) return [142, 68, 173];  // 紫色 (豪雨)
  return [192, 57, 43];                  // 紅色 (大豪雨)
}

function drawLegend(w) {
  let legendX = w - 170;
  let legendY = height - 200;
  let levels = [
    { label: "無降雨", val: 0 },
    { label: "小雨 (<10)", val: 5 },
    { label: "大雨 (10-40)", val: 25 },
    { label: "豪雨 (40-100)", val: 70 },
    { label: "大豪雨 (>100)", val: 120 }
  ];

  // 圖例背景
  fill(255, 240);
  stroke(220);
  strokeWeight(1);
  rect(legendX, legendY, 150, 180, 10);
  
  noStroke();
  fill(44, 62, 80);
  textSize(14);
  textStyle(BOLD);
  textAlign(LEFT, TOP);
  text("雨量等級 (mm)", legendX + 15, legendY + 15);
  
  textStyle(NORMAL);
  textSize(12);
  for (let i = 0; i < levels.length; i++) {
    let c = getRainIntensityColor(levels[i].val);
    fill(c[0], c[1], c[2]);
    circle(legendX + 25, legendY + 55 + i * 28, 12);
    fill(127, 140, 141);
    text(levels[i].label, legendX + 45, legendY + 48 + i * 28);
  }
}

function drawSidebar() {
  let w = currentSidebarW;
  fill(28, 40, 51);
  noStroke();
  rect(0, 0, w, height);

  // 切換按鈕 (收納按鈕)
  fill(w > 100 ? 52 : 44, 73, 94);
  rect(10, 20, w - 20, 40, 8);
  fill(255);
  textSize(14);
  textAlign(CENTER, CENTER);
  text(w > 150 ? "收起選單 ◀" : "▶", w / 2, 40);

  if (w > 150) {
    textAlign(LEFT, CENTER);
    // 選項：看板
    fill(currentView === "dashboard" ? 41 : 28, 128, 185);
    rect(10, 80, w - 20, 45, 8);
    fill(255);
    text(" 📊 各區雨量看板", 25, 102);

    // 選項：地圖
    fill(currentView === "map" ? 41 : 28, 128, 185);
    rect(10, 135, w - 20, 45, 8);
    fill(255);
    text(" 🗺️ 空間地圖", 25, 157);
  }
}

function mousePressed() {
  dragStartY = mouseY;
  // 檢查是否點擊側邊欄
  if (mouseX < currentSidebarW + 20) {
    // 點擊收納/展開
    if (mouseY > 20 && mouseY < 60) {
      isSidebarOpen = !isSidebarOpen;
    }
    // 點擊選單項目
    if (isSidebarOpen) {
      if (mouseY > 80 && mouseY < 125) currentView = "dashboard";
      if (mouseY > 135 && mouseY < 180) currentView = "map";
    }
  }
}

function mouseWheel(event) {
  if (currentView === "dashboard") {
    // 調整滾動靈敏度
    dashboardScrollY -= event.delta;
    return false; // 防止網頁整體捲動
  } else if (currentView === "map") {
    // 如果滑鼠在地圖區域（不在側邊欄上），則手動控制地圖縮放
    if (mouseX > currentSidebarW && myMap && myMap.map) {
      if (event.delta < 0) {
        myMap.map.zoomIn();
      } else {
        myMap.map.zoomOut();
      }
      return false; // 防止網頁捲動，讓地圖專心縮放
    }
  }
}

function mouseDragged() {
  if (currentView === "dashboard" && mouseX > currentSidebarW) {
    let dy = mouseY - dragStartY;
    dashboardScrollY += dy;
    dragStartY = mouseY;
    return false; // 防止手機頁面震動
  } else if (currentView === "map" && mouseX > currentSidebarW && myMap && myMap.map) {
    // 手動同步地圖平移：計算滑鼠移動量並移動地圖中心
    myMap.map.panBy([pmouseX - mouseX, pmouseY - mouseY], { animate: false });
    return false;
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  if (myMap && myMap.map) {
    myMap.map.invalidateSize(); // 確保地圖底圖跟著視窗縮放
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 * PERCY COMPASS — ESP32-S3 Touch-LCD-2.8C firmware
 * The physical head: 3-way comms bridge for spatial lock
 *
 * Tetrahedral 4-rail comms (3 AI + human):
 *   Rail 0 (WiFi)   — ESP32 ↔ World-Tree server (TCP/HTTP + WS) — backhaul
 *   Rail 1 (BLE)   — ESP32 ↔ human's phone/handheld — pairing link
 *   Rail 2 (Radio) — ESP32 ↔ nRF24L01 (SPI) — mesh between physical nodes
 *   Rail 3 (Human) — the 4th vertex, holding the device
 *
 * Hardware:
 *   - Waveshare ESP32-S3 Touch-LCD-2.8C (240x320 IPS, capacitive touch)
 *   - QMC5883L magnetometer (I2C) — heading
 *   - MPU6050 IMU (I2C) — tilt compensation + acceleration
 *   - nRF24L01+ radio (SPI) — mesh rail
 *
 * Build: Arduino IDE or PlatformIO. Board: "ESP32S3 Dev Module".
 *
 * The compass sends telemetry to /api/compass/telemetry and receives
 * spatial-tensor updates over WebSocket. The 2.8" display shows:
 *   - Compass rose with heading (real-time from magnetometer)
 *   - 4 rail status indicators (WiFi/BLE/Radio/Human)
 *   - Tetrahedral constellation view (3 AI + you)
 *   - Spatial lock status (are we locked to the World-Tree?)
 *
 * ═══════════════════════════════════════════════════════════════════════════ */

#include <WiFi.h>
#include <HTTPClient.h>
#include <WebSocketsClient.h>
#include <Arduino_JSON.h>
#include <Wire.h>
#include <SPI.h>
#include <TFT_eSPI.h>       // Waveshare 2.8C uses ILI9341 + XPT2046 touch
#include <QMC5883LCompass.h>
#include <MPU6050.h>

// ── Radio (nRF24L01) ──
#include <RF24.h>

// ═══════════════════════════════════════════════════════════════════════════
// CONFIG — edit these for your network + server
// ═══════════════════════════════════════════════════════════════════════════

const char* WIFI_SSID     = "WorldTree";
const char* WIFI_PASS     = "your-password";
const char* SERVER_HOST   = "dreamballz.com";   // or local IP like 72.62.121.139
const int    SERVER_PORT   = 3000;
const char* DEVICE_NAME    = "Percy-Compass-01";
const char* DEVICE_ID      = "percy_esp32_AABBCC"; // unique per device (use MAC)

// ── Pin assignments (Waveshare ESP32-S3 Touch-LCD-2.8C) ──
#define I2C_SDA     8
#define I2C_SCL     9
#define Radio_CE    7
#define Radio_CSN   6
#define Radio_SCK   5
#define Radio_MOSI  4
#define Radio_MISO  3

// ── Telemetry cadence ──
const int TELEMETRY_INTERVAL  = 2000;   // ms between HTTP telemetry pushes
const int WS_RECONNECT_DELAY  = 3000;  // ms before WS reconnect attempt
const int SENSOR_READ_INTERVAL = 50;   // ms between sensor reads (20Hz)

// ═══════════════════════════════════════════════════════════════════════════
// GLOBALS
// ═══════════════════════════════════════════════════════════════════════════

TFT_eSPI tft = TFT_eSPI();
QMC5883LCompass compass;
MPU6050 mpu;
RF24 radio(Radio_CE, Radio_CSN);
WebSocketsClient webSocket;

// Sensor state
float heading = 0;       // degrees, tilt-compensated
float pitch = 0;         // degrees
float roll = 0;          // degrees
float tempC = 0;
int16_t ax, ay, az;      // accel raw
int16_t gx, gy, gz;      // gyro raw

// Spatial tensor (received from server)
float tensorState[4][4]; // 4x4: 3 AI + human positions/relations
int tensorTick = 0;
bool spatialLocked = false;

// Comms rail status
enum RailState { RAIL_OFF, RAIL_CONNECTING, RAIL_ONLINE, RAIL_ERROR };
RailState railWifi = RAIL_OFF;
RailState railBle  = RAIL_OFF;
RailState railRadio = RAIL_OFF;
RailState railHuman = RAIL_OFF;

// Timers
unsigned long lastTelemetry = 0;
unsigned long lastSensor = 0;
unsigned long lastWsReconnect = 0;
unsigned long lastDisplay = 0;

// Peer nodes (from radio mesh)
struct PeerNode {
  char id[16];
  float heading;
  float lat, lng;
  int rssi;
  unsigned long lastSeen;
};
PeerNode peers[8];
int peerCount = 0;

// ═══════════════════════════════════════════════════════════════════════════
// SENSOR FUSION — heading + tilt compensation
// ═══════════════════════════════════════════════════════════════════════════

void readSensors() {
  // Magnetometer heading
  compass.read();
  int mx, my, mz;
  compass.getXYZ(&mx, &my, &mz);
  float rawHeading = compass.getAzimuth();

  // IMU for tilt compensation
  mpu.getMotion6(&ax, &ay, &az, &gx, &gy, &gz);

  // Tilt-compensated heading (the key computation)
  // 1. Compute pitch + roll from accelerometer
  float accelMag = sqrt(ax * ax + ay * ay + az * az);
  if (accelMag > 0) {
    pitch = atan2(-(float)ay, sqrt((float)ax * ax + (float)az * az)) * 180.0 / PI;
    roll  = atan2((float)ax, sqrt((float)ay * ay + (float)az * az)) * 180.0 / PI;
  }

  // 2. Tilt-compensate the magnetometer reading
  float rollRad = roll * PI / 180.0;
  float pitchRad = pitch * PI / 180.0;
  float cosR = cos(rollRad), sinR = sin(rollRad);
  float cosP = cos(pitchRad), sinP = sin(pitchRad);

  float mxh = mx * cosP + mz * sinP;
  float myh = mx * sinR * sinP + my * cosR - mz * sinR * cosP;

  heading = atan2(-myh, mxh) * 180.0 / PI;
  if (heading < 0) heading += 360.0;

  // Temperature
  tempC = mpu.getTemperature() / 340.0 + 36.53;

  // Human rail: detect human holding the device (touch + movement)
  bool touching = tft.getTouch(&touchX, &touchY);
  bool moving = abs(ax) + abs(ay) + abs(az) > 20000; // threshold for hand presence
  railHuman = (touching || moving) ? RAIL_ONLINE : RAIL_OFF;
}

int16_t touchX = 0, touchY = 0;

// ═══════════════════════════════════════════════════════════════════════════
// WIFI + HTTP TELEMETRY
// ═══════════════════════════════════════════════════════════════════════════

void connectWiFi() {
  railWifi = RAIL_CONNECTING;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting WiFi");
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    railWifi = RAIL_ONLINE;
    Serial.println(" connected! IP: " + WiFi.localIP().toString());
  } else {
    railWifi = RAIL_ERROR;
    Serial.println(" failed.");
  }
}

void pushTelemetry() {
  if (railWifi != RAIL_ONLINE) return;

  HTTPClient http;
  String url = "http://" + String(SERVER_HOST) + ":" + String(SERVER_PORT) + "/api/compass/telemetry";
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);

  JSONVar obj;
  obj["heading"] = heading;
  obj["pitch"] = pitch;
  obj["roll"] = roll;
  obj["temp"] = tempC;
  obj["battery"] = 100; // analogRead + conversion TODO
  obj["peers"] = peerCount;
  obj["lat"] = 0;  // GPS module optional; 0 = unknown
  obj["lng"] = 0;
  obj["alt"] = 0;
  obj["rail_status"] = "w:" + String((int)railWifi) + ",b:" + String((int)railBle) +
                       ",r:" + String((int)railRadio) + ",h:" + String((int)railHuman);

  String body = JSON.stringify(obj);
  int code = http.POST(body);
  if (code > 0) {
    Serial.println("[telemetry] " + String(code));
  } else {
    Serial.println("[telemetry] failed: " + http.errorToString(code));
  }
  http.end();
}

// ═══════════════════════════════════════════════════════════════════════════
// WEBSOCKET — receive spatial-tensor updates from the World-Tree
// ═══════════════════════════════════════════════════════════════════════════

void wsEvent(WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_DISCONNECTED:
      Serial.println("[ws] disconnected");
      spatialLocked = false;
      break;
    case WStype_CONNECTED:
      Serial.println("[ws] connected — sending auth");
      webSocket.sendTXT("{\"type\":\"auth\",\"guest\":true,\"password\":\"worldtree\"}");
      delay(300);
      webSocket.sendTXT("{\"type\":\"join-room\",\"slug\":\"spatial-bridge\",\"playerName\":\"" + String(DEVICE_NAME) + "\"}");
      delay(100);
      // ◆ Also join the faceforge-device room so FaceForge can push KIDU layouts to us
      webSocket.sendTXT("{\"type\":\"join-room\",\"slug\":\"faceforge-device\",\"playerName\":\"" + String(DEVICE_NAME) + "\"}");
      break;
    case WStype_TEXT: {
      JSONVar msg = JSON.parse((char*)payload);
      if (JSON.typeof(msg) == "undefined") return;

      String type = (const char*)msg["type"];

      // Spatial tensor update from the server
      if (type == "spatial-tensor") {
        JSONVar tensor = msg["tensor"];
        for (int i = 0; i < 4 && i < (int)tensor.length(); i++) {
          for (int j = 0; j < 4; j++) {
            tensorState[i][j] = (float)(double)tensor[i][j];
          }
        }
        tensorTick = (int)(long)msg["tick"];
        spatialLocked = (bool)msg["locked"];
        Serial.println("[ws] spatial-tensor tick=" + String(tensorTick) +
                       " locked=" + String(spatialLocked));
      }

      // KIDU layout push from FaceForge — render on the 2.8" display
      if (type == "kidu-push") {
        // The payload contains RGB565 pixel data for the display
        // Full KIDU rendering would decode the binary and blit to the TFT.
        // For now, log receipt and flash a confirmation.
        Serial.println("[ws] kidu-push received (target=" + String((const char*)msg["target"]) + ")");
        // TODO: decode KIDU payload and render to TFT
      }

      // Player move from a peer (could be another compass node or browser player)
      if (type == "player-move") {
        JSONVar pos = msg["position"];
        // Store nearest peer for display
        if (peerCount < 8) {
          // Update or add peer
          // (simplified — real impl would match by playerId)
        }
      }
      break;
    }
    default: break;
  }
}

void connectWS() {
  String wsUrl = "/" ;
  webSocket.begin(SERVER_HOST, SERVER_PORT, wsUrl);
  webSocket.onEvent(wsEvent);
  webSocket.setReconnectInterval(WS_RECONNECT_DELAY);
  Serial.println("[ws] connecting to " + String(SERVER_HOST) + ":" + String(SERVER_PORT));
}

// ═══════════════════════════════════════════════════════════════════════════
// RADIO MESH (nRF24L01) — the radio rail between physical nodes
// ═══════════════════════════════════════════════════════════════════════════

struct RadioPacket {
  char id[16];
  float heading;
  float lat;
  float lng;
  uint8_t railMask; // bitfield: wifi|ble|radio|human
  uint8_t checksum;
};

void initRadio() {
  SPI.begin(Radio_SCK, Radio_MISO, Radio_MOSI, Radio_CSN);
  if (!radio.begin()) {
    Serial.println("[radio] nRF24L01 not found");
    railRadio = RAIL_ERROR;
    return;
  }
  radio.openReadingPipe(1, 0xF0F0F0F0AALL);
  radio.openWritingPipe(0xF0F0F0F0BBLL);
  radio.setPALevel(RF24_PA_LOW);
  radio.startListening();
  railRadio = RAIL_ONLINE;
  Serial.println("[radio] nRF24L01 online");
}

void radioTx() {
  if (railRadio != RAIL_ONLINE) return;
  radio.stopListening();
  RadioPacket pkt;
  strncpy(pkt.id, DEVICE_ID, 16);
  pkt.heading = heading;
  pkt.lat = 0;
  pkt.lng = 0;
  pkt.railMask = (railWifi == RAIL_ONLINE ? 1 : 0) |
                 (railBle  == RAIL_ONLINE ? 2 : 0) |
                 (railRadio == RAIL_ONLINE ? 4 : 0) |
                 (railHuman == RAIL_ONLINE ? 8 : 0);
  pkt.checksum = (uint8_t)(pkt.heading + pkt.id[0] + pkt.id[1]);
  radio.write(&pkt, sizeof(pkt));
  radio.startListening();
}

void radioRx() {
  if (railRadio != RAIL_ONLINE) return;
  uint8_t pipe;
  if (radio.available(&pipe)) {
    RadioPacket pkt;
    radio.read(&pkt, sizeof(pkt));
    uint8_t chk = (uint8_t)(pkt.heading + pkt.id[0] + pkt.id[1]);
    if (chk == pkt.checksum) {
      // Valid peer packet — store
      bool found = false;
      for (int i = 0; i < peerCount; i++) {
        if (strncmp(peers[i].id, pkt.id, 16) == 0) {
          peers[i].heading = pkt.heading;
          peers[i].lat = pkt.lat;
          peers[i].lng = pkt.lng;
          peers[i].lastSeen = millis();
          found = true;
          break;
        }
      }
      if (!found && peerCount < 8) {
        strncpy(peers[peerCount].id, pkt.id, 16);
        peers[peerCount].heading = pkt.heading;
        peers[peerCount].lat = pkt.lat;
        peers[peerCount].lng = pkt.lng;
        peers[peerCount].lastSeen = millis();
        peerCount++;
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// DISPLAY — 2.8" LCD UI
// ═══════════════════════════════════════════════════════════════════════════

// Colors (RGB565)
#define COL_BG      0x0810
#define COL_CYAN    0x07FF
#define COL_ORANGE  0xFD20
#define COL_GREEN   0x07E0
#define COL_RED     0xF800
#define COL_DIM     0x4208
#define COL_TEXT    0xBDF7
#define COL_PURPLE  0x780F

void drawCompassRose() {
  int cx = 120, cy = 100, r = 80;
  tft.drawCircle(cx, cy, r, COL_DIM);
  tft.drawCircle(cx, cy, r - 5, COL_DIM);

  // Cardinal marks
  for (int a = 0; a < 360; a += 30) {
    float rad = (a - 90) * PI / 180.0;
    int x1 = cx + cos(rad) * (r - 5);
    int y1 = cy + sin(rad) * (r - 5);
    int x2 = cx + cos(rad) * (r - 15);
    int y2 = cy + sin(rad) * (r - 15);
    uint16_t col = (a == 0) ? COL_ORANGE : COL_DIM;
    tft.drawLine(x1, y1, x2, y2, col);
  }

  // N label
  tft.setTextColor(COL_ORANGE, COL_BG);
  tft.setTextSize(1);
  tft.setCursor(cx - 2, cy - r - 8);
  tft.print("N");

  // Heading needle
  float hr = (heading - 90) * PI / 180.0;
  int nx = cx + cos(hr) * (r - 10);
  int ny = cy + sin(hr) * (r - 10);
  tft.drawLine(cx, cy, nx, ny, COL_CYAN);
  tft.fillCircle(cx, cy, 4, COL_CYAN);

  // Heading text
  tft.setTextColor(COL_CYAN, COL_BG);
  tft.setTextSize(2);
  tft.setCursor(80, 190);
  tft.print(String((int)heading));
  tft.setTextSize(1);
  tft.print(" deg");
}

void drawRailStatus() {
  int y = 210;
  int labels[] = {COL_CYAN, COL_PURPLE, COL_ORANGE, COL_GREEN};
  const char* names[] = {"W", "B", "R", "H"};
  RailState states[] = {railWifi, railBle, railRadio, railHuman};

  for (int i = 0; i < 4; i++) {
    int x = 30 + i * 55;
    uint16_t col = (states[i] == RAIL_ONLINE) ? labels[i] : COL_DIM;
    tft.fillCircle(x, y, 8, col);
    tft.setTextColor(col, COL_BG);
    tft.setTextSize(1);
    tft.setCursor(x - 3, y + 12);
    tft.print(names[i]);
  }

  // Spatial lock indicator
  tft.setTextColor(spatialLocked ? COL_GREEN : COL_DIM, COL_BG);
  tft.setTextSize(1);
  tft.setCursor(5, 230);
  tft.print(spatialLocked ? "LOCKED" : "NO LOCK");
}

void drawTensorMini() {
  // 4-node tetrahedra constellation (top right corner)
  int ox = 180, oy = 10;
  tft.setTextColor(COL_TEXT, COL_BG);
  tft.setTextSize(1);
  tft.setCursor(ox, oy);
  tft.print("TETRA");
  // Draw 4 nodes + 6 edges (the tetrahedron)
  int nodes[4][2] = {
    {ox + 30, oy + 20},   // AI 0 (Percy)
    {ox + 50, oy + 50},   // AI 1 (DrXR)
    {ox + 10, oy + 50},   // AI 2 (Xibu)
    {ox + 30, oy + 75}    // Human
  };
  // Edges
  for (int i = 0; i < 4; i++)
    for (int j = i + 1; j < 4; j++)
      tft.drawLine(nodes[i][0], nodes[i][1], nodes[j][0], nodes[j][1], COL_DIM);
  // Nodes
  uint16_t colors[] = {COL_CYAN, COL_ORANGE, COL_PURPLE, COL_GREEN};
  for (int i = 0; i < 4; i++) {
    tft.fillCircle(nodes[i][0], nodes[i][1], 3, colors[i]);
  }
}

void drawDisplay() {
  tft.fillScreen(COL_BG);

  // Title bar
  tft.setTextColor(COL_CYAN, COL_BG);
  tft.setTextSize(1);
  tft.setCursor(5, 5);
  tft.print("PERCY COMPASS");

  drawCompassRose();
  drawTensorMini();
  drawRailStatus();

  // Peer count
  tft.setTextColor(COL_TEXT, COL_BG);
  tft.setTextSize(1);
  tft.setCursor(160, 230);
  tft.print("peers:");
  tft.print(peerCount);
}

// ═══════════════════════════════════════════════════════════════════════════
// SETUP + LOOP
// ═══════════════════════════════════════════════════════════════════════════

void setup() {
  Serial.begin(115200);
  Serial.println("\n=== PERCY COMPASS boot ===");

  // Display
  tft.init();
  tft.setRotation(1);  // landscape 320x240
  tft.fillScreen(COL_BG);
  tft.setTextColor(COL_CYAN, COL_BG);
  tft.setTextSize(1);
  tft.setCursor(10, 10);
  tft.print("PERCY COMPASS booting...");

  // I2C for sensors
  Wire.begin(I2C_SDA, I2C_SCL);

  // Magnetometer
  compass.init();
  compass.setCalibration(-1700, 1700, -1700, 1700, -1700, 1700);

  // IMU
  mpu.initialize();
  if (mpu.testConnection()) {
    Serial.println("[mpu] MPU6050 connected");
  } else {
    Serial.println("[mpu] MPU6050 NOT found");
  }

  // Radio
  initRadio();

  // WiFi
  connectWiFi();

  // WebSocket
  if (railWifi == RAIL_ONLINE) {
    connectWS();
  }

  Serial.println("=== boot complete ===");
}

void loop() {
  unsigned long now = millis();

  // Sensor read (20Hz)
  if (now - lastSensor >= SENSOR_READ_INTERVAL) {
    lastSensor = now;
    readSensors();
  }

  // Telemetry push (2Hz)
  if (now - lastTelemetry >= TELEMETRY_INTERVAL) {
    lastTelemetry = now;
    pushTelemetry();
    radioTx();  // also broadcast via radio mesh
  }

  // Radio RX (non-blocking)
  radioRx();

  // WebSocket maintenance
  if (railWifi == RAIL_ONLINE) {
    webSocket.loop();
  }

  // Display refresh (5Hz — enough for a compass)
  if (now - lastDisplay >= 200) {
    lastDisplay = now;
    drawDisplay();
  }

  // WiFi reconnect
  if (railWifi != RAIL_ONLINE && now - lastWsReconnect >= 5000) {
    lastWsReconnect = now;
    connectWiFi();
    if (railWifi == RAIL_ONLINE) connectWS();
  }
}
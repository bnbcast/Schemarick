/* Static UI, palette, and sketch template constants for Studio. */
import { freezeInDev } from './immutable.ts';
export const CAT_ICON: Record<string, [string, string]> = {
  'Microcontrollers': ['⬢', '#0A84FF'],
  'Sensors': ['◎', '#30D158'],
  'Actuators & Displays': ['✦', '#BF5AF2'],
  'Passive Components': ['∿', '#FF9F0A'],
  'Power & Modules': ['⚡', '#FFD60A'],
  'Phones & Computers': ['▭', '#64D2FF']
};

export const CAT_SHORT: Array<[string, string]> = [
  ['', 'All'],
  ['Microcontrollers', 'MCU'],
  ['Sensors', 'Sens'],
  ['Actuators & Displays', 'Act'],
  ['Passive Components', 'Pass'],
  ['Power & Modules', 'Pwr'],
  ['Phones & Computers', 'PC']
];

export const ROLE_RAIL: Record<string, number> = {
  'esp32-devkit': 3.3,
  'nodemcu-esp8266': 3.3,
  'pi-pico': 3.3,
  'pi-pico-w': 3.3,
  'pi-pico-2': 3.3,
  'stm32-bluepill': 3.3,
  'seeed-xiao-esp32c3': 3.3,
  'seeed-wio-terminal': 3.3,
  'adafruit-feather-esp32': 3.3,
  'waveshare-rp2040-zero': 3.3,
  'adafruit-metro-m4': 3.3,
  'seeed-xiao-rp2040': 3.3,
  'esp32-c3-supermini': 3.3
};

export function catIcon(cat: string): [string, string] {
  return CAT_ICON[cat] || ['▪', '#8A8F98'];
}

export const QUICK_SLUGS: string[] = ['arduino-uno', 'esp32-devkit', 'led-5mm', 'resistor', 'pushbutton', 'potentiometer', 'sg90-servo', 'oled-ssd1306'];
export const CTX_QUICK_SLUGS: string[] = ['resistor', 'led-5mm', 'pushbutton', 'potentiometer', 'arduino-uno', 'breadboard-830', 'breadboard-400', 'breadboard-170'];

interface WireSwatch {
  id: string;
  label: string;
}

export const WIRE_SWATCHES: WireSwatch[] = [
  { id: '#30D158', label: 'Green' },
  { id: '#0A84FF', label: 'Blue' },
  { id: '#FF453A', label: 'Red' },
  { id: '#FF9F0A', label: 'Orange' },
  { id: '#FFD60A', label: 'Yellow' },
  { id: '#BF5AF2', label: 'Purple' },
  { id: '#64D2FF', label: 'Cyan' },
  { id: '#47505E', label: 'Graphite' },
  { id: '#E5E7EB', label: 'White' }
];

export const PRESET_SIGNAL_PALETTE: string[] = ['#30D158', '#0A84FF', '#FFD60A', '#BF5AF2', '#64D2FF', '#FF9F0A'];

export function defaultPresetWireColor(pinA: string | null | undefined, pinB: string | null | undefined, idx: number): string {
  const s = String(pinA || '') + ' ' + String(pinB || '');
  if (/\bGND\b|\bNEG\b|^-$/i.test(s)) return '#47505E';
  if (/\b(5V|VCC|VIN|VBUS|VDD|\+)\b/i.test(s)) return '#FF453A';
  if (/\b3V3|3\.3V\b/i.test(s)) return '#FF9F0A';
  return PRESET_SIGNAL_PALETTE[idx % PRESET_SIGNAL_PALETTE.length] ?? '#888888';
}

interface SketchTemplate {
  id: string;
  name: string;
  code: string;
}

export const SKETCH_TEMPLATES: SketchTemplate[] = [
  { id: 'blink', name: 'Blink LED', code: 'const int LED = 9;\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(LED, HIGH);\n  delay(500);\n  digitalWrite(LED, LOW);\n  delay(500);\n}' },
  { id: 'analog', name: 'Analog in → Serial', code: 'void setup() {\n  Serial.begin(9600);\n}\nvoid loop() {\n  int raw = analogRead(A0);\n  float volt = raw * (5.0 / 1023.0);\n  Serial.print("A0=");\n  Serial.print(raw);\n  Serial.print("  ");\n  Serial.println(volt);\n  delay(500);\n}' },
  { id: 'servo', name: 'Potentiometer → Servo', code: '// Pot across 5V/GND, wiper to A0. Servo SIG to D9.\nconst int SERVO = 9;\nconst int POT = A0;\nvoid setup() {\n  pinMode(SERVO, OUTPUT);\n  Serial.begin(9600);\n}\nvoid loop() {\n  int raw = analogRead(POT);\n  int duty = map(raw, 0, 1023, 0, 255);\n  analogWrite(SERVO, duty);\n  Serial.println(map(raw, 0, 1023, 0, 180));\n  delay(50);\n}' },
  { id: 'dht', name: 'DHT22 monitor', code: '// Wire DHT22 DATA to D2.\nvoid setup() {\n  Serial.begin(9600);\n}\nvoid loop() {\n  float t = dhtTemperature(2);\n  float h = dhtHumidity(2);\n  Serial.print("Temp: ");\n  Serial.print(t);\n  Serial.print(" C   Humidity: ");\n  Serial.println(h);\n  delay(2000);\n}' },
  { id: 'ultrasonic', name: 'Ultrasonic parking sensor', code: '// HC-SR04: TRIG D9, ECHO D8. LEDs via 220 ohm on D5/D6/D7.\nvoid setup() {\n  pinMode(9, OUTPUT);\n  Serial.begin(9600);\n}\nvoid loop() {\n  long us = pulseIn(8, HIGH);\n  long cm = us * 0.0343 / 2;\n  digitalWrite(5, cm > 100);\n  digitalWrite(6, cm <= 100 && cm > 50);\n  digitalWrite(7, cm <= 50);\n  Serial.println(cm);\n  delay(200);\n}' },
  { id: 'button', name: 'Button → LED', code: '// Button from D2 to GND, LED (with 220 ohm) on D9.\nvoid setup() {\n  pinMode(2, INPUT_PULLUP);\n  pinMode(9, OUTPUT);\n}\nvoid loop() {\n  int pressed = digitalRead(2) == LOW;\n  digitalWrite(9, pressed);\n  delay(20);\n}' },
  { id: 'libs-oled', name: 'OLED + DHT libraries', code: '#include <Wire.h>\n#include <Adafruit_SSD1306.h>\n#include <DHT.h>\nAdafruit_SSD1306 display(128, 64, &Wire);\nDHT dht(2, DHT22);\nvoid setup() {\n  Serial.begin(115200);\n  display.begin(0x3C);\n  dht.begin();\n}\nvoid loop() {\n  float t = dht.readTemperature();\n  float h = dht.readHumidity();\n  display.clearDisplay();\n  display.setCursor(0, 0);\n  display.print("Temp ");\n  display.print(t);\n  display.print(" C  Hum ");\n  display.print(h);\n  display.display();\n  Serial.println(t);\n  delay(2000);\n}' },
  { id: 'libs-tour', name: 'Libraries tour (Servo/LCD/EEPROM)', code: '#include <Wire.h>\n#include <Servo.h>\n#include <LiquidCrystal_I2C.h>\n#include <EEPROM.h>\n#include <SoftwareSerial.h>\nServo servo;\nSoftwareSerial sw(10, 11);\nLiquidCrystal_I2C lcd(0x27, 16, 2);\nvoid setup() {\n  Serial.begin(9600);\n  sw.begin(9600);\n  servo.attach(9);\n  lcd.init();\n  lcd.backlight();\n  EEPROM.write(0, 42);\n}\nvoid loop() {\n  servo.write(90);\n  lcd.setCursor(0, 0);\n  lcd.print("EEPROM ");\n  lcd.print(EEPROM.read(0));\n  sw.println("tour");\n  delay(1000);\n}' }
];

export const CODE_BY_MODE: Record<string, string> = {
  blink: 'const int LED = 9;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  digitalWrite(LED, HIGH); delay(500);\n  digitalWrite(LED, LOW);  delay(500);\n}',
  traffic: 'int pins[] = {11, 10, 9}; // G Y R\nvoid setup(){ for(int i=0;i<3;i++) pinMode(pins[i],OUTPUT); }\nvoid loop(){\n  digitalWrite(11,HIGH); delay(2000); digitalWrite(11,LOW);\n  digitalWrite(10,HIGH); delay(700);  digitalWrite(10,LOW);\n  digitalWrite(9,HIGH);  delay(2000); digitalWrite(9,LOW);\n}',
  servoFollow: '#include <Servo.h>\nServo s;\nvoid setup(){ s.attach(9); Serial.begin(9600); }\nvoid loop(){\n  int deg = map(analogRead(A0),0,1023,0,180);\n  s.write(deg); Serial.println(deg); delay(50);\n}',
  sensorLog: 'DHT dht(2, DHT22);\nvoid setup(){ Serial.begin(9600); dht.begin(); }\nvoid loop(){\n  float t = dht.readTemperature();\n  float h = dht.readHumidity();\n  Serial.print(t); Serial.print(" C  "); Serial.println(h);\n  delay(2000);\n}',
  ultrasonic: 'long cm = pulseIn(8, HIGH) * 0.0343 / 2;\n// D5 green >100 · D6 yellow 50–100 · D7 red <50\nSerial.println(cm); delay(200);',
  ldrDimmer: 'int raw = analogRead(A0);\nint pwm = map(raw, 0, 1023, 255, 0);\nanalogWrite(9, pwm);\nSerial.println(raw); delay(100);',
  burglar: 'if (digitalRead(2) == HIGH) { tone(9, 2000); digitalWrite(8,HIGH); }\nelse { noTone(9); digitalWrite(8,LOW); }\ndelay(100);',
  analogLog: 'void setup(){ Serial.begin(9600); }\nvoid loop(){\n  int raw = analogRead(A0);\n  Serial.println(raw); delay(500);\n}'
};

// Deep-freeze shared defaults in development so accidental in-place mutation fails loudly.
for (const shared of [CAT_ICON, CAT_SHORT, ROLE_RAIL, QUICK_SLUGS, CTX_QUICK_SLUGS, WIRE_SWATCHES, PRESET_SIGNAL_PALETTE, SKETCH_TEMPLATES, CODE_BY_MODE]) {
  freezeInDev(shared);
}

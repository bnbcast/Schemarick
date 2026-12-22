/* Pin exact-class Wikimedia Commons photos (Cluster BB research) into data.js as
   img: Special:FilePath URL + imgCredit attribution. Idempotent per slug line. */
import { readFileSync, writeFileSync } from 'node:fs';
const PHOTOS: Record<string, [string, string, string]> = {
  'arduino-uno': ['Arduino Uno - R3.jpg', 'SparkFun Electronics', 'CC BY 2.0'],
  'arduino-nano': ['Arduino Nano.jpg', 'David Mellis', 'CC BY 2.0'],
  'esp32-devkit': ['ESP32 Dev Board.jpg', 'Edwiyanto', 'CC BY-SA 4.0'],
  'nodemcu-esp8266': ['Wemos LoLin NodeMCU V3-2874.jpg', 'Raimond Spekking', 'CC BY-SA 4.0'],
  'pi-pico': ['Raspberry Pi Pico top.jpg', 'Phiarc', 'CC BY-SA 4.0'],
  'stm32-bluepill': ['Core Learning Board module Arduino STM32 F103 C8T6.jpg', 'Popolon', 'CC BY-SA 4.0'],
  'dht22': ['AM2302 (DHT22) digital temperature and humidity sensor module.jpg', 'Suyash Dwivedi', 'CC BY-SA 4.0'],
  'dht11': ['Dht11.jpg', 'Edwiyanto', 'CC BY-SA 4.0'],
  'bme280': ['SparkFun Atmospheric Sensor Breakout - BME280 13676.jpg', 'SparkFun', 'CC BY 2.0'],
  'hc-sr04': ['HC-SR04 ultrasonic distance sensor module pcb.jpg', 'Suyash Dwivedi', 'CC BY-SA 4.0'],
  'pir-hc-sr501': ['Módulo Sensor de Presença PIR (Lente Fresnel - Vista Frontal).png', 'Luiz Augusto Souza de Mesquita', 'CC0'],
  'mpu6050': ['GY-521 MPU-6050 Module 3 Axis Gyroscope + Accelerometer 0487.jpg', 'Nevit Dilmen', 'CC BY-SA 3.0'],
  'ldr': ['GL5528 photoresistors 01.jpg', 'Retired electrician', 'CC0'],
  'led-5mm': ['5mm LED Light-emitting diode White 1480334 5 6HDR Enhancer.jpg', 'Nevit Dilmen', 'CC BY-SA 3.0'],
  'sg90-servo': ['Tower Pro SG90 micro servo motor.jpg', 'Suyash Dwivedi', 'CC BY-SA 4.0'],
  'lcd-16x2': ['16x2 Character LCD Display.jpg', 'oomlout', 'CC BY-SA 2.0'],
  'relay-1ch': ['SRD-05VDC-SL-C 5V one-channel relay module.jpg', 'Suyash Dwivedi', 'CC BY-SA 4.0'],
  'l298n-module': ['Módulo Driver de Motor Ponte H L298N (Vista Superior).png', 'Luiz Augusto Souza de Mesquita', 'CC0'],
  'dc-motor': ['Mini Motor DC (Vista Lateral).png', 'Luiz Augusto Souza de Mesquita', 'CC0'],
  'stepper-28byj48': ['28BYJ-48 unipolar stepper motor with ULN2003 driver.jpg', 'Kushagra Keshari', 'CC BY-SA 4.0'],
  'ws2812b': ['Adafruit NeoPixel Digital RGB.jpg', 'nabseguf', 'CC BY-SA 4.0'],
  'resistor': ['Electronic-Axial-Lead-Resistors-Array.jpg', 'Evan-Amos', 'Public domain'],
  'capacitor': ['Selection of capacitors.jpg', 'WizardTim', 'CC BY 4.0'],
  'potentiometer': ['Potentiometer.jpg', 'Iainf', 'CC BY 2.5'],
  'pushbutton': ['5 x Pushbuttons.jpg', 'oomlout', 'CC BY-SA 2.0'],
  'ne555': ['NE555 DIP & SOIC.jpg', 'Swift.Hg', 'CC BY-SA 3.0'],
  'sn74hc595': ['74HC595.jpg', 'Towel401', 'Public domain'],
  'transistor-2n2222': ['Generic 2N2222A.jpeg', 'MarkMossGH', 'CC0'],
  'diode-1n4148': ['Diode 1n4148.jpg', 'Vonvon', 'CC BY-SA 3.0'],
  'inductor': ['EC24 miniature axial inductors.jpg', 'Retired electrician', 'CC0'],
  'lm7805': ['3-Terminal regulator 7805 7905.jpg', '', 'CC BY-SA 3.0'],
  'cell-18650': ['18650 and 21700 lithium ion battery cell.jpg', 'Sevenethics', 'CC0'],
  'tp4056': ['TP4056 board P1089956.jpg', '-stk', 'CC BY-SA 4.0'],
  'rfid-rc522': ['RFID-RC522 photo.jpg', 'Giacomo Alessandroni', 'CC BY-SA 4.0'],
  'ds3231': ['DS3231 based RTC module.jpg', 'Suyash.dwivedi', 'CC BY-SA 4.0'],
  'lm358': ['LM358 low-cost op amp.jpg', 'Retired electrician', 'CC0'],
  'lm393': ['DOV-1X - National Semiconductor LM393N on printed circuit board-9800.jpg', 'Raimond Spekking', 'CC BY-SA 4.0'],
  'tl431': ['TL431 (TI) in TO-92.jpg', 'Retired electrician', 'CC0'],
  'ds18b20': ['SparkFun DS18B20 1.jpg', 'SparkFun Electronics', 'CC BY 2.0'],
  'adxl345': ['SparkFun Triple-Axis-Accelerometer-Breakout ADXL345 09836- 01c.jpg', 'SparkFun', 'CC BY 2.0'],
  'thermistor-ntc': ['NTC bead.jpg', 'Ansgar Hellwig', 'CC BY-SA 2.0 de'],
  'breadboard-830': ['Electronics-White-Breadboard.jpg', 'Evan-Amos', 'Public domain']
};
let src = readFileSync('src/core/data.ts', 'utf8');
let applied = 0; const missing: string[] = [];
for (const [slug, [file, artist, license]] of Object.entries(PHOTOS)) {
  const url = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(file.replace(/ /g, '_')) + '?width=800';
  const credit = `Photo: ${file.replace(/^File:/, '')}${artist ? ' by ' + artist : ''} · ${license} · Wikimedia Commons`;
  const re = new RegExp(`(slug: '${slug}',)( img: '[^']*',)?( imgCredit: '[^']*',)?`);
  if (!re.test(src)) { missing.push(slug); continue; }
  src = src.replace(re, `$1 img: '${url}', imgCredit: '${credit.replace(/'/g, '')}',`);
  applied++;
}
writeFileSync('src/core/data.ts', src);
console.log('applied', applied, 'missing', missing);

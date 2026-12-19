/* Standard wire color presets matching Arduino, IEC 60446, and DIN 47100 conventions (strict TypeScript). */

export interface WireColorPreset {
  name: string;
  hex: string;
  role: string;
}

export const ARDUINO_WIRE_COLORS: WireColorPreset[] = [
  { name: 'VCC / 5V', hex: '#ef4444', role: 'power' },
  { name: '3.3V', hex: '#f97316', role: 'power' },
  { name: 'GND', hex: '#1e293b', role: 'ground' },
  { name: 'Digital', hex: '#22c55e', role: 'signal' },
  { name: 'PWM', hex: '#eab308', role: 'pwm' },
  { name: 'Analog', hex: '#3b82f6', role: 'analog' },
  { name: 'SDA / I2C', hex: '#a855f7', role: 'bus' },
  { name: 'SCL / I2C', hex: '#ec4899', role: 'bus' },
  { name: 'TX / UART', hex: '#06b6d4', role: 'uart' },
  { name: 'RX / UART', hex: '#f8fafc', role: 'uart' }
];

export const IEC_60446_COLORS: WireColorPreset[] = [
  { name: 'L1 (Brown)', hex: '#78350f', role: 'line' },
  { name: 'L2 (Black)', hex: '#0f172a', role: 'line' },
  { name: 'L3 (Grey)', hex: '#64748b', role: 'line' },
  { name: 'N (Blue)', hex: '#2563eb', role: 'neutral' },
  { name: 'PE (Green/Yellow)', hex: '#16a34a', role: 'earth' }
];

export const DIN_47100_COLORS: WireColorPreset[] = [
  { name: '1 White', hex: '#f8fafc', role: 'pin1' },
  { name: '2 Brown', hex: '#78350f', role: 'pin2' },
  { name: '3 Green', hex: '#16a34a', role: 'pin3' },
  { name: '4 Yellow', hex: '#eab308', role: 'pin4' },
  { name: '5 Grey', hex: '#64748b', role: 'pin5' },
  { name: '6 Pink', hex: '#ec4899', role: 'pin6' },
  { name: '7 Blue', hex: '#2563eb', role: 'pin7' },
  { name: '8 Red', hex: '#dc2626', role: 'pin8' }
];

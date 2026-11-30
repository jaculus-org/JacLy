import { JacDevice } from '@jaculus/device';
import type { Duplex } from '@jaculus/link/stream';
import type { ProjectBundle } from '@jaculus/project';
import { defaultDiagram, JacStreamWokwi } from '@jaculus/wokwi';
import { BluetoothIcon, MonitorIcon, UsbIcon } from 'lucide-react';
import type { AddToConsole } from '@/console';
import { logger } from '@/core';
import type { ConnectionInfo, ConnectionType } from '../types/connection';
import { JacStreamBle } from './streams/ble';
import { JacStreamSerial } from './streams/serial';

export async function getAvailableConnectionTypes(): Promise<ConnectionInfo[]> {
  const types: ConnectionInfo[] = [];
  if (isWebSerialAvailable()) {
    types.push({ type: 'serial', name: 'Web Serial', icon: UsbIcon });
  }
  if (await isWebBLEAvailable()) {
    types.push({ type: 'ble', name: 'Web Bluetooth', icon: BluetoothIcon });
  }
  if (isWokwiAvailable()) {
    types.push({ type: 'wokwi', name: 'Wokwi Simulator', icon: MonitorIcon });
  }
  return types;
}

export class UnknownConnectionTypeError extends Error {
  constructor(type: ConnectionType) {
    super(`Unknown connection type: ${type}`);
    this.name = 'UnknownConnectionTypeError';
  }
}

export async function connectDevice(
  type: ConnectionType,
  addToConsole: AddToConsole,
  onDisconnect: () => void,
  projectPath: string,
  fs: typeof import('fs'),
  getSimulatorBundle: () => Promise<ProjectBundle>,
): Promise<JacDevice> {
  switch (type) {
    case 'serial':
      return connectDeviceWebSerial(addToConsole, onDisconnect);
    case 'ble':
      return connectDeviceWebBLE(addToConsole, onDisconnect);
    case 'wokwi':
      return connectDeviceWokwiSimulator(
        addToConsole,
        onDisconnect,
        projectPath,
        fs,
        getSimulatorBundle,
      );
    default:
      return Promise.reject(new UnknownConnectionTypeError(type));
  }
}

function setupJacDevice(stream: Duplex, addToConsole: AddToConsole): JacDevice {
  const device = new JacDevice(stream, logger);

  device.programOutput.onData((data) => {
    const msg = String.fromCharCode(...data);
    addToConsole('out', msg);
  });

  device.programError.onData((data) => {
    const msg = String.fromCharCode(...data);
    addToConsole('err', msg);
  });

  return device;
}

export function sendToDevice(
  device: JacDevice,
  input: Uint8Array,
  addToConsole: AddToConsole,
): void {
  addToConsole('in', new TextDecoder().decode(input));
  device.programInput.write(input);
}

export function sendToDeviceStr(
  device: JacDevice,
  input: string,
  addToConsole: AddToConsole,
): void {
  addToConsole('in', input);
  device.programInput.write(new TextEncoder().encode(input));
}

// WEB SERIAL

export function isWebSerialAvailable(): boolean {
  return 'serial' in navigator;
}

export async function connectDeviceWebSerial(
  addToConsole: AddToConsole,
  onDisconnect: () => void,
): Promise<JacDevice> {
  const port = await navigator.serial.requestPort();
  await port.open({ baudRate: 921600 });

  const stream = new JacStreamSerial(port, logger);
  const device = setupJacDevice(stream, addToConsole);
  stream.onEnd(() => onDisconnect());

  return device;
}

// WEB BLE

export async function isWebBLEAvailable(): Promise<boolean> {
  return 'bluetooth' in navigator && (await navigator.bluetooth.getAvailability());
}

export async function connectDeviceWebBLE(
  addToConsole: AddToConsole,
  onDisconnect: () => void,
): Promise<JacDevice> {
  const bleDevice = await navigator.bluetooth.requestDevice({
    filters: [
      {
        services: [0xffe0], // Jaculus BLE UART service
      },
    ],
    optionalServices: [],
  });

  const stream = new JacStreamBle(bleDevice, logger);
  const device = setupJacDevice(stream, addToConsole);
  stream.onEnd(() => onDisconnect());

  return device;
}

// WOKWI SIMULATOR

export function isWokwiAvailable(): boolean {
  return true;
}

const simulatorStreams = new WeakMap<JacDevice, JacStreamWokwi>();

export function getSimulatorStream(device: JacDevice | null) {
  return device ? simulatorStreams.get(device) : undefined;
}

function sameSimulatorBundle(previous: ProjectBundle, next: ProjectBundle) {
  if (
    previous.dirs.size !== next.dirs.size ||
    [...next.dirs].some((dir) => !previous.dirs.has(dir)) ||
    Object.keys(previous.files).length !== Object.keys(next.files).length
  ) {
    return false;
  }

  return Object.entries(next.files).every(([path, bytes]) => {
    if (!Object.hasOwn(previous.files, path)) return false;
    const oldBytes = previous.files[path];
    return (
      bytes.length === oldBytes.length && bytes.every((byte, index) => byte === oldBytes[index])
    );
  });
}

export async function runSimulator(device: JacDevice) {
  const stream = getSimulatorStream(device);
  if (!stream) throw new Error('Simulator is not connected');
  await stream.startSimulation();
}

export async function connectDeviceWokwiSimulator(
  addToConsole: AddToConsole,
  onDisconnect: () => void,
  projectPath: string,
  fs: typeof import('fs'),
  getBundle: () => Promise<ProjectBundle>,
): Promise<JacDevice> {
  let baseFirmware: Uint8Array | undefined;
  let lastImage: { bundle: ProjectBundle; firmware: Uint8Array } | undefined;
  const stream = new JacStreamWokwi(logger, {
    handleReadDiagram: async () => {
      const diagramPath = `${projectPath}/diagram.json`;
      try {
        const content = await fs.promises.readFile(diagramPath);
        return content.toString();
      } catch {
        return JSON.stringify(defaultDiagram);
      }
    },
    handleWriteDiagram: async (data: Uint8Array | string) => {
      const diagramPath = `${projectPath}/diagram.json`;
      await fs.promises.writeFile(diagramPath, data);
    },
    handleReadFirmware: async () => {
      const [{ preloadSimulatorFirmware }, bundle] = await Promise.all([
        import('./simulator-firmware'),
        getBundle(),
      ]);
      // FAT timestamps can change even when only the diagram was edited.
      if (lastImage && sameSimulatorBundle(lastImage.bundle, bundle)) return lastImage.firmware;
      if (!baseFirmware) {
        const response = await fetch(`${import.meta.env.BASE_URL}bin/jaculus-esp32s3-quad.uf2`);
        if (!response.ok)
          throw new Error(`Simulator firmware download failed (${response.status})`);
        baseFirmware = new Uint8Array(await response.arrayBuffer());
      }
      const firmware = await preloadSimulatorFirmware(baseFirmware, bundle);
      lastImage = { bundle, firmware };
      return firmware;
    },
  });

  const device = setupJacDevice(stream, addToConsole);
  simulatorStreams.set(device, stream);
  stream.onEnd(() => onDisconnect());
  stream.onError((error) => {
    logger.error(error.message);
    addToConsole('err', `${error.message}\n`);
  });

  return device;
}

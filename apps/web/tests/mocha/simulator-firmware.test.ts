import { readFile } from 'node:fs/promises';
import { expect } from 'chai';
import { FatFsDisk } from 'fatfs-wasm';
import { preloadSimulatorFirmware } from '../../src/device/services/simulator-firmware';

const start = 0x2d000;
const end = 0xc0000;
const encoder = new TextEncoder();

async function readPreloadedStorage(firmware: Uint8Array) {
  const volume = new Uint8Array(0x8f000);
  for (let offset = 0; offset < firmware.length; offset += 512) {
    const header = new DataView(firmware.buffer, firmware.byteOffset + offset, 32);
    const address = header.getUint32(12, true);
    const size = header.getUint32(16, true);
    const logicalOffset = address - start - 4096;
    const from = Math.max(0, logicalOffset);
    const to = Math.min(volume.length, logicalOffset + size);
    if (from < to) {
      volume.set(
        firmware.subarray(offset + 32 + from - logicalOffset, offset + 32 + to - logicalOffset),
        from,
      );
    }
  }
  const bpb = new DataView(volume.buffer);
  expect(bpb.getUint16(11, true)).to.equal(4096);
  bpb.setUint16(11, 512, true);
  bpb.setUint8(13, 8);
  bpb.setUint16(14, 8, true);
  bpb.setUint16(19, 0x8f * 8, true);
  bpb.setUint16(22, 8, true);
  return FatFsDisk.create(volume);
}

describe('ESP32-S3 simulator firmware', () => {
  const path = new URL('../../public/bin/jaculus-esp32s3-quad.uf2', import.meta.url);
  const program = encoder.encode('console.log("simulator boot");');

  it('replaces the sample with the project and nested libraries without changing other partitions', async () => {
    const base = await readFile(path);
    const asset = new Uint8Array([0xff, 0, 1, 0x80]);
    const image = await preloadSimulatorFirmware(base, {
      dirs: new Set(['.', './build', 'build', 'libs/nested', 'libs']),
      files: {
        'build/index.js': program,
        './build/index.js': program,
        'libs/nested/long-asset-name.bin': asset,
      },
    });
    for (let offset = 0; offset < base.length; offset += 512) {
      const address = base.readUInt32LE(offset + 12);
      if (address < start || address >= end) {
        expect(
          Buffer.from(image.subarray(offset, offset + 512)).equals(
            base.subarray(offset, offset + 512),
          ),
        ).to.equal(true);
      }
    }
    const disk = await readPreloadedStorage(image);
    disk.session(() => {
      expect(disk.readFile('/code/build/index.js')).to.deep.equal(program);
      expect(disk.readFile('/code/libs/nested/long-asset-name.bin')).to.deep.equal(asset);
    });
    const original = await readPreloadedStorage(base);
    original.session(() => {
      expect(new TextDecoder().decode(original.readFile('/code/index.js'))).to.include(
        'Hello from timer',
      );
    });
  });

  it('rejects an oversized bundle and paths outside the code directory', async () => {
    const base = await readFile(path);
    for (const [name, bytes, message] of [
      ['index.js', new Uint8Array(700_000), 'storage is full'],
      ['../bad.js', program, 'Invalid simulator program path'],
    ] as const) {
      try {
        await preloadSimulatorFirmware(base, { dirs: new Set(), files: { [name]: bytes } });
        expect.fail('Invalid bundle was accepted');
      } catch (error) {
        expect(String(error)).to.include(message);
      }
    }
  });
});

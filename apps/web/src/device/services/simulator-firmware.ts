import type { ProjectBundle } from '@jaculus/project';
import { FatFsAttrib, FatFsDisk, FatFsMode } from 'fatfs-wasm';

const uf2BlockSize = 512;
const flashSectorSize = 4096;
const partitionTableAddress = 0x8000;
const partitionTableSize = 0xc00;
const codeDirectory = '/code';

type FlashBlock = {
  address: number;
  payload: Uint8Array;
};

function readBlocks(image: Uint8Array): FlashBlock[] {
  if (image.length % uf2BlockSize !== 0) throw new Error('Invalid firmware UF2 length');

  const blocks: FlashBlock[] = [];
  for (let offset = 0; offset < image.length; offset += uf2BlockSize) {
    const header = new DataView(image.buffer, image.byteOffset + offset, uf2BlockSize);
    const size = header.getUint32(16, true);
    if (
      header.getUint32(0, true) !== 0x0a324655 ||
      header.getUint32(4, true) !== 0x9e5d5157 ||
      header.getUint32(508, true) !== 0x0ab16f30 ||
      size === 0 ||
      size > 476
    ) {
      throw new Error('Invalid firmware UF2 block');
    }
    blocks.push({
      address: header.getUint32(12, true),
      payload: image.subarray(offset + 32, offset + 32 + size),
    });
  }
  return blocks.sort((a, b) => a.address - b.address);
}

function extractStorage(blocks: FlashBlock[]) {
  const table = new Uint8Array(partitionTableSize);
  for (const block of blocks) {
    const offset = block.address - partitionTableAddress;
    if (offset < 0 || offset >= table.length) continue;
    table.set(block.payload.subarray(0, table.length - offset), offset);
  }

  const view = new DataView(table.buffer);
  for (let offset = 0; offset < table.length; offset += 32) {
    if (view.getUint16(offset, true) !== 0x50aa) break;
    const label = new TextDecoder().decode(table.subarray(offset + 12, offset + 28)).split('\0')[0];
    if (label !== 'storage' || table[offset + 2] !== 1 || table[offset + 3] !== 0x81) continue;

    const start = view.getUint32(offset + 4, true);
    const size = view.getUint32(offset + 8, true);
    const end = start + size;
    const storageBlocks = blocks.filter((block) => block.address >= start && block.address < end);
    let next = start;
    for (const block of storageBlocks) {
      if (block.address !== next) throw new Error('Incomplete simulator storage partition');
      next += block.payload.length;
    }
    if (next !== end || size < 5 * flashSectorSize || size % flashSectorSize !== 0) {
      throw new Error('Invalid simulator storage partition size');
    }

    const data = new Uint8Array(size);
    for (const block of storageBlocks) data.set(block.payload, block.address - start);
    return { start, storageBlocks, data };
  }
  throw new Error('Simulator firmware does not have a FAT storage partition');
}

function openLogicalVolume(storage: Uint8Array) {
  // The bundled ESP-IDF image has an initial dummy sector and three trailing
  // wear-levelling sectors. Refuse rotated or different layouts.
  const stateOffset = storage.length - 3 * flashSectorSize;
  const state = new DataView(storage.buffer, storage.byteOffset + stateOffset);
  const image = storage.subarray(flashSectorSize, stateOffset);
  const bpb = new DataView(image.buffer, image.byteOffset, image.byteLength);
  const sectorCount = bpb.getUint16(19, true);
  const clusterSectors = bpb.getUint8(13);
  if (
    state.getUint32(0, true) !== 0 ||
    state.getUint32(4, true) * flashSectorSize !== stateOffset ||
    bpb.getUint16(11, true) !== flashSectorSize ||
    bpb.getUint16(510, true) !== 0xaa55 ||
    sectorCount * flashSectorSize !== image.length ||
    clusterSectors === 0 ||
    clusterSectors > 16 ||
    bpb.getUint16(17, true) % (flashSectorSize / 32) !== 0
  ) {
    throw new Error('Unsupported simulator FAT or wear-levelling layout');
  }

  // FatFs WASM uses 512-byte sectors. Rescale the BPB for mounting while
  // keeping cluster sizes, offsets and FAT entries unchanged in bytes.
  const originalHeader = image.slice(0, 512);
  const ratio = flashSectorSize / 512;
  bpb.setUint16(11, 512, true);
  bpb.setUint8(13, clusterSectors * ratio);
  for (const field of [14, 19, 22]) {
    bpb.setUint16(field, bpb.getUint16(field, true) * ratio, true);
  }
  return { image, originalHeader };
}

function removeDirectory(disk: FatFsDisk, path: string) {
  const dir = disk.openDir(path);
  try {
    for (const entry of [...dir]) {
      const child = `${path}/${entry.name}`;
      if (entry.attrib & FatFsAttrib.DIR) removeDirectory(disk, child);
      else disk.unlink(child);
    }
  } finally {
    dir.close();
  }
  disk.unlink(path);
}

function programPath(path: string) {
  const parts = path.split('/');
  if (parts.some((part) => !part || part === '..' || /[\\:\0]/.test(part))) {
    throw new Error(`Invalid simulator program path: ${path}`);
  }
  return [codeDirectory, ...parts.filter((part) => part !== '.')].join('/');
}

export async function preloadSimulatorFirmware(firmware: Uint8Array, bundle: ProjectBundle) {
  const result = new Uint8Array(firmware);
  const { start, storageBlocks, data } = extractStorage(readBlocks(result));
  const { image, originalHeader } = openLogicalVolume(data);
  const disk = await FatFsDisk.create(image);
  disk.session(() => {
    removeDirectory(disk, codeDirectory);
    disk.mkdir(codeDirectory);
    const dirs = new Set([...bundle.dirs].map(programPath));
    dirs.delete(codeDirectory);
    for (const dir of [...dirs].sort()) disk.mkdir(dir);

    // getFlashFiles can include both the collected file and a ./-prefixed main entry.
    const files = new Map(
      Object.entries(bundle.files).map(([name, bytes]) => [programPath(name), bytes]),
    );
    for (const [name, bytes] of files) {
      const file = disk.open(name, FatFsMode.WRITE | FatFsMode.CREATE_NEW);
      try {
        if (file.write(bytes) !== bytes.length) {
          throw new Error(`Simulator storage is full while writing ${name}`);
        }
      } finally {
        file.close();
      }
    }
  });

  image.set(originalHeader);
  for (const block of storageBlocks) {
    const offset = block.address - start;
    block.payload.set(data.subarray(offset, offset + block.payload.length));
  }
  return result;
}

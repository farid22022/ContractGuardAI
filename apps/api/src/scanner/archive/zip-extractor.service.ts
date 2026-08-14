import { BadRequestException, Injectable } from '@nestjs/common';
import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { inflateRawSync } from 'zlib';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;
const MAX_ARCHIVE_SIZE = 20 * 1024 * 1024;
const MAX_UNCOMPRESSED_SIZE = 50 * 1024 * 1024;

@Injectable()
export class ZipExtractorService {
  async extract(buffer: Buffer) {
    if (buffer.length > configuredMaxArchiveSize()) {
      throw new BadRequestException({
        code: 'ARCHIVE_TOO_LARGE',
        message: 'Source archive is too large.'
      });
    }

    const root = await mkdtemp(path.join(os.tmpdir(), 'contractguard-scan-'));
    try {
      for (const entry of readZipEntries(buffer)) {
        const destination = safeDestination(root, entry.filePath);
        await mkdir(path.dirname(destination), { recursive: true });
        await writeFile(destination, entry.data);
      }
      return {
        root,
        cleanup: async () => {
          await rm(root, { recursive: true, force: true });
        }
      };
    } catch (error) {
      await rm(root, { recursive: true, force: true });
      throw error;
    }
  }
}

function readZipEntries(buffer: Buffer) {
  const eocdOffset = findEndOfCentralDirectory(buffer);
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  if (totalEntries > configuredMaxEntries()) {
    throw invalidArchive('Archive contains too many files.');
  }
  const centralDirectoryOffset = buffer.readUInt32LE(eocdOffset + 16);
  const entries: Array<{ filePath: string; data: Buffer }> = [];
  let cursor = centralDirectoryOffset;
  let totalUncompressedSize = 0;

  for (let index = 0; index < totalEntries; index += 1) {
    if (buffer.readUInt32LE(cursor) !== CENTRAL_DIRECTORY_SIGNATURE) {
      throw invalidArchive('Invalid ZIP central directory.');
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const filePath = buffer.subarray(cursor + 46, cursor + 46 + fileNameLength).toString('utf8');
    cursor += 46 + fileNameLength + extraLength + commentLength;

    if (filePath.endsWith('/')) {
      continue;
    }
    assertSafeArchivePath(filePath);

    if (buffer.readUInt32LE(localHeaderOffset) !== LOCAL_FILE_SIGNATURE) {
      throw invalidArchive('Invalid ZIP local file header.');
    }

    const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    const data = compressionMethod === 0
      ? compressed
      : compressionMethod === 8
        ? inflateRawSync(compressed)
        : null;

    if (!data) {
      throw invalidArchive('Only stored and deflated ZIP entries are supported.');
    }
    totalUncompressedSize += data.length;
    if (totalUncompressedSize > configuredMaxUncompressedSize()) {
      throw invalidArchive('Archive expands beyond the configured limit.');
    }

    entries.push({ filePath, data });
  }

  return entries;
}

function findEndOfCentralDirectory(buffer: Buffer) {
  const lowerBound = Math.max(0, buffer.length - 0xffff - 22);
  for (let offset = buffer.length - 22; offset >= lowerBound; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) {
      return offset;
    }
  }
  throw invalidArchive('Invalid ZIP archive.');
}

function safeDestination(root: string, archivePath: string) {
  assertSafeArchivePath(archivePath);
  const destination = path.resolve(root, archivePath);
  const resolvedRoot = path.resolve(root);
  if (destination !== resolvedRoot && !destination.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw invalidArchive('Archive entry escapes the scan directory.');
  }
  return destination;
}

function assertSafeArchivePath(archivePath: string) {
  const normalized = archivePath.replace(/\\/g, '/');
  if (
    normalized.includes('\0')
    || normalized.startsWith('/')
    || /^[a-zA-Z]:/.test(normalized)
    || normalized.split('/').includes('..')
  ) {
    throw invalidArchive('Archive contains an unsafe file path.');
  }
}

function invalidArchive(message: string) {
  return new BadRequestException({
    code: 'INVALID_SOURCE_ARCHIVE',
    message
  });
}

function configuredMaxArchiveSize() {
  const value = Number(process.env.SCANNER_MAX_ARCHIVE_SIZE_BYTES);
  return Number.isFinite(value) && value > 0 ? value : MAX_ARCHIVE_SIZE;
}

function configuredMaxUncompressedSize() {
  const value = Number(process.env.SCANNER_MAX_UNCOMPRESSED_BYTES);
  return Number.isFinite(value) && value > 0 ? value : MAX_UNCOMPRESSED_SIZE;
}

function configuredMaxEntries() {
  const value = Number(process.env.SCANNER_MAX_ARCHIVE_ENTRIES);
  return Number.isFinite(value) && value > 0 ? value : 5000;
}

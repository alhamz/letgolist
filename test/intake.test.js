import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { CatalogScanner } from '../src/scanner/scanner.js';
import { IntakeManager } from '../src/scanner/intake.js';

function createTempWorkspace() {
  const root = mkdtempSync(join(tmpdir(), 'letgolist-intake-'));
  mkdirSync(join(root, 'Sales', 'Intake'), { recursive: true });
  mkdirSync(join(root, 'data'), { recursive: true });
  return root;
}

test('CatalogScanner ignores loose media inside Sales/Intake/', () => {
  const root = createTempWorkspace();
  try {
    writeFileSync(join(root, 'Sales', 'Intake', 'IMG_001.jpg'), 'fake-jpg');
    writeFileSync(join(root, 'Sales', 'Intake', '.gitkeep'), '');

    const scanner = new CatalogScanner({ projectRoot: root });
    const res = scanner.scan();

    assert.equal(res.total_lots_discovered, 0);
    assert.equal(res.items.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('IntakeManager lists staged media and groups selected files into a scanned draft lot', () => {
  const root = createTempWorkspace();
  try {
    writeFileSync(join(root, 'Sales', 'Intake', 'photo1.jpg'), 'jpg-1');
    writeFileSync(join(root, 'Sales', 'Intake', 'photo2.png'), 'png-2');
    writeFileSync(join(root, 'Sales', 'Intake', 'other.jpg'), 'jpg-other');
    writeFileSync(join(root, 'Sales', 'Intake', '.DS_Store'), 'ignored');

    const intake = new IntakeManager({ projectRoot: root });
    const stagedBefore = intake.listStaged();
    assert.equal(stagedBefore.length, 3);

    const grouped = intake.stageLot({
      category: 'Peripherals',
      name: 'LogitechMXKeys',
      files: ['photo1.jpg', 'photo2.png'],
    });

    assert.equal(grouped.targetDir, 'Sales/Peripherals/LogitechMXKeys');
    assert.deepEqual(grouped.movedFiles, [
      'Sales/Peripherals/LogitechMXKeys/photo1.jpg',
      'Sales/Peripherals/LogitechMXKeys/photo2.png',
    ]);
    assert.equal(grouped.discoveredLotId, 'peripherals-logitechmxkeys');
    assert.equal(existsSync(join(root, 'Sales', 'Intake', 'photo1.jpg')), false);
    assert.equal(existsSync(join(root, 'Sales', 'Intake', 'other.jpg')), true);

    const stagedAfter = intake.listStaged();
    assert.equal(stagedAfter.length, 1);
    assert.equal(stagedAfter[0].name, 'other.jpg');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('IntakeManager rejects Intake as target category and path traversal', () => {
  const root = createTempWorkspace();
  try {
    writeFileSync(join(root, 'Sales', 'Intake', 'a.jpg'), 'jpg');
    const intake = new IntakeManager({ projectRoot: root });

    assert.throws(
      () => intake.stageLot({ category: 'Intake', name: 'Bad', files: 'all' }),
      /cannot be "Intake"/
    );
    assert.throws(
      () => intake.stageLot({ category: '..', name: 'Bad', files: 'all' }),
      /Invalid category/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

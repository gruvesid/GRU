/**
 * Generates a small PDF floor-plan style diagram for PhysIQ Vision + layout validation tests.
 * Text matches the manufacturing demo seed asset: "Demo Conveyor" (external_id A-1).
 *
 * Run from repo: cd apps/api && npx tsx scripts/generate-physiq-sample-floorplan.ts
 */
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';

const outDir = path.join(__dirname, '../../../docs/Gruveon/PhysIQ/samples');
const outFile = path.join(outDir, 'physiq-test-floorplan.pdf');

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const doc = new PDFDocument({ size: [612, 400], margin: 36 });
const stream = fs.createWriteStream(outFile);
doc.pipe(stream);

doc.fontSize(18).fillColor('#111').text('PhysIQ sample floor plan (for UI testing)', 40, 36, { width: 520 });
doc.fontSize(10).fillColor('#444').text('Upload this PDF to a Vision project, wait for OCR, then use it on site-demo (Demo Conveyor).', 40, 68, { width: 520 });

// Machine block with label matching seed asset name (OCR should find this)
doc.rect(80, 120, 220, 100).stroke('#333');
doc.fontSize(16).fillColor('#000').text('Demo Conveyor', 100, 155, { width: 200 });

doc.fontSize(11).fillColor('#555').text('Ext: A-1', 100, 188);

doc.fontSize(9).fillColor('#888').text('Gruveon PhysIQ — docs/Gruveon/PhysIQ/samples/', 40, 340, { width: 520 });

doc.end();

stream.on('finish', () => {
  console.log('Wrote', outFile);
});

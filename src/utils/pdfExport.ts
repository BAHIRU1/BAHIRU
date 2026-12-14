import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';
import { formatEthiopicFileDate } from './ethiopianCalendar';

export interface ExportPdfOptions {
  element: HTMLElement;
  filePrefix: string;
  orientation?: 'landscape' | 'portrait';
}

function getSafeRowBoundariesInCanvasPx(
  blockEl: HTMLElement,
  canvasHeight: number
): number[] {
  const blockRect = blockEl.getBoundingClientRect();
  const blockHeight = Math.max(1, blockEl.offsetHeight || blockRect.height);
  const scaleFactor = canvasHeight / blockHeight;

  const rowEls = blockEl.querySelectorAll('tr, [data-pdf-row]');
  const cuts: number[] = [];
  rowEls.forEach((row) => {
    const r = row.getBoundingClientRect();
    const bottomCss = r.bottom - blockRect.top;
    if (bottomCss > 0 && bottomCss < blockHeight) {
      cuts.push(Math.round(bottomCss * scaleFactor));
    }
  });
  return Array.from(new Set(cuts)).sort((a, b) => a - b);
}

export async function exportHtmlElementToPdf({
  element,
  filePrefix,
  orientation = 'landscape',
}: ExportPdfOptions): Promise<string> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();
  const marginX = 8;
  const marginTop = 8;
  const marginBottom = 10;
  const usableWidthMm = pageWidthMm - marginX * 2;
  const usableHeightMm = pageHeightMm - marginTop - marginBottom;

  const rawBlocks = Array.from(
    element.querySelectorAll<HTMLElement>('[data-pdf-block]')
  );
  const blocks = rawBlocks.length > 0 ? rawBlocks : [element];

  const captureWidth = Math.max(element.scrollWidth, element.offsetWidth, 1080);

  let cursorYMm = marginTop;
  let hasContentOnCurrentPage = false;

  for (const block of blocks) {
    if (block.offsetHeight === 0 || block.offsetWidth === 0) continue;

    const forcePageBreakBefore =
      hasContentOnCurrentPage && block.hasAttribute('data-pdf-break-before');
    if (forcePageBreakBefore) {
      pdf.addPage();
      cursorYMm = marginTop;
      hasContentOnCurrentPage = false;
    }

    const blockTargetWidth = Math.max(block.scrollWidth, block.offsetWidth, 1120);
    const canvas = await html2canvas(block, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      allowTaint: false,
      logging: false,
      windowWidth: Math.max(captureWidth, blockTargetWidth),
      onclone: (_clonedDoc, clonedEl) => {
        if (clonedEl instanceof HTMLElement) {
          clonedEl.style.width = `${blockTargetWidth}px`;
          clonedEl.style.overflow = 'visible';
          clonedEl.querySelectorAll<HTMLElement>('.overflow-x-auto').forEach((scrollBox) => {
            scrollBox.style.overflow = 'visible';
            scrollBox.style.width = '100%';
          });
        }
      },
    });

    if (canvas.width === 0 || canvas.height === 0) continue;

    const pxPerMm = canvas.width / usableWidthMm;
    const blockHeightMm = canvas.height / pxPerMm;
    const remainingMm = marginTop + usableHeightMm - cursorYMm;

    // Fits whole on the remaining area OR fits on a fresh single page
    if (blockHeightMm <= remainingMm) {
      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      pdf.addImage(imgData, 'JPEG', marginX, cursorYMm, usableWidthMm, blockHeightMm);
      cursorYMm += blockHeightMm + 3;
      hasContentOnCurrentPage = true;
      continue;
    }

    if (blockHeightMm <= usableHeightMm) {
      if (hasContentOnCurrentPage) {
        pdf.addPage();
      }
      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      pdf.addImage(imgData, 'JPEG', marginX, marginTop, usableWidthMm, blockHeightMm);
      cursorYMm = marginTop + blockHeightMm + 3;
      hasContentOnCurrentPage = true;
      continue;
    }

    // Multi-page block (e.g. long Gantt chart or 14-region + all-zones table):
    // Start cleanly at top of a page if current page already has content
    if (hasContentOnCurrentPage) {
      pdf.addPage();
      cursorYMm = marginTop;
      hasContentOnCurrentPage = false;
    }

    const safeCuts = getSafeRowBoundariesInCanvasPx(block, canvas.height);
    const maxSlicePx = Math.floor(usableHeightMm * pxPerMm);

    let yPx = 0;
    while (yPx < canvas.height) {
      const targetEndPx = Math.min(canvas.height, yPx + maxSlicePx);
      let sliceEndPx = targetEndPx;

      if (targetEndPx < canvas.height && safeCuts.length > 0) {
        let bestCut = -1;
        for (const c of safeCuts) {
          if (c > yPx + 60 && c <= targetEndPx) {
            bestCut = c;
          }
        }
        if (bestCut > yPx) {
          sliceEndPx = bestCut;
        }
      }

      const sliceHeightPx = Math.max(1, sliceEndPx - yPx);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = sliceHeightPx;
      const ctx = sliceCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(
          canvas,
          0,
          yPx,
          canvas.width,
          sliceHeightPx,
          0,
          0,
          canvas.width,
          sliceHeightPx
        );
        const sliceData = sliceCanvas.toDataURL('image/jpeg', 0.94);
        const sliceHeightMm = sliceHeightPx / pxPerMm;
        if (yPx > 0) {
          pdf.addPage();
        }
        pdf.addImage(sliceData, 'JPEG', marginX, marginTop, usableWidthMm, sliceHeightMm);
        cursorYMm = marginTop + sliceHeightMm + 3;
        hasContentOnCurrentPage = true;
      }

      yPx = sliceEndPx;
    }
  }

  // Stamp clean page numbers across all generated pages
  const totalPages = pdf.getNumberOfPages();
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  for (let p = 1; p <= totalPages; p += 1) {
    pdf.setPage(p);
    pdf.text(
      `Page ${p} / ${totalPages}`,
      pageWidthMm - marginX,
      pageHeightMm - 4,
      { align: 'right' }
    );
  }

  const filename = `${filePrefix}-${formatEthiopicFileDate()}.pdf`;
  pdf.save(filename);
  return filename;
}

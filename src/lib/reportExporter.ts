import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calcRecipeCost,
  formatCurrency,
  formatDateTime,
  formatNumber,
  getStockStatus,
} from './validation';
import {
  MOVEMENT_LABELS,
  type CurrencyCode,
  type Material,
  type Movement,
  type ProductionBatch,
  type Recipe,
} from '../types/workshop';

interface ReportPayload {
  workshopName: string;
  currency: CurrencyCode;
  materials: Material[];
  recipes: Recipe[];
  movements: Movement[];
  batches: ProductionBatch[];
}

function getFileStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildMetrics(data: ReportPayload) {
  const totalValue = data.materials.reduce((s, m) => s + m.stock * m.unitCost, 0);
  const lowItems = data.materials.filter((m) => m.stock > 0 && m.stock <= m.minStock);
  const outItems = data.materials.filter((m) => m.stock <= 0);
  const reorderValue = [...outItems, ...lowItems].reduce((s, m) => {
    const suggested = Math.max(m.minStock * 2 - m.stock, m.minStock);
    return s + suggested * m.unitCost;
  }, 0);
  const totalBatchesCost = data.batches.reduce((s, b) => s + b.totalCost, 0);
  return { totalValue, lowItems, outItems, reorderValue, totalBatchesCost };
}

export function exportManagementExcel(data: ReportPayload): void {
  const wb = XLSX.utils.book_new();
  const metrics = buildMetrics(data);
  const materialsMap = new Map(data.materials.map((m) => [m.id, m]));
  const dateLabel = new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date());

  // 1. Resumen Ejecutivo
  const summaryRows = [
    ['REPORTE GERENCIAL DE INVENTARIO Y PRODUCCIÓN'],
    ['Taller', data.workshopName],
    ['Fecha de emisión', dateLabel],
    ['Moneda', data.currency],
    [],
    ['INDICADOR', 'VALOR'],
    ['Total de SKUs registrados', data.materials.length],
    ['Valor total del inventario', Number(metrics.totalValue.toFixed(2))],
    ['Materiales agotados (stock = 0)', metrics.outItems.length],
    ['Materiales en alerta de stock bajo', metrics.lowItems.length],
    ['Inversión estimada de reposición', Number(metrics.reorderValue.toFixed(2))],
    ['Fórmulas de producción activas', data.recipes.filter((r) => r.active).length],
    ['Lotes de producción registrados', data.batches.length],
    ['Costo acumulado de lotes', Number(metrics.totalBatchesCost.toFixed(2))],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 38 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen Ejecutivo');

  // 2. Inventario
  const invRows = data.materials.map((m) => {
    const status = getStockStatus(m.stock, m.minStock);
    return {
      SKU: m.sku,
      'Código de barras': m.barcode || '-',
      Material: m.name,
      Categoría: m.category,
      Estado: status === 'agotado' ? 'AGOTADO' : status === 'bajo' ? 'STOCK BAJO' : 'ÓPTIMO',
      Stock: m.stock,
      Mínimo: m.minStock,
      Unidad: m.unit,
      'Costo unitario': Number(m.unitCost.toFixed(2)),
      'Valor total': Number((m.stock * m.unitCost).toFixed(2)),
      Proveedor: m.supplier || '-',
      Ubicación: m.location || '-',
    };
  });
  const wsInv = XLSX.utils.json_to_sheet(invRows);
  wsInv['!cols'] = [
    { wch: 14 }, { wch: 16 }, { wch: 30 }, { wch: 18 }, { wch: 14 },
    { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 14 }, { wch: 14 },
    { wch: 24 }, { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsInv, 'Inventario');

  // 3. Alertas de Stock Bajo
  const alertRows = [...metrics.outItems, ...metrics.lowItems].map((m) => {
    const suggested = Math.max(m.minStock * 2 - m.stock, m.minStock);
    return {
      Prioridad: m.stock <= 0 ? 'CRÍTICO' : 'BAJO',
      SKU: m.sku,
      Material: m.name,
      'Stock actual': m.stock,
      Mínimo: m.minStock,
      'Compra sugerida': Number(suggested.toFixed(2)),
      Unidad: m.unit,
      'Costo unitario': Number(m.unitCost.toFixed(2)),
      'Costo estimado reposición': Number((suggested * m.unitCost).toFixed(2)),
      Proveedor: m.supplier || '-',
    };
  });
  const wsAlerts = XLSX.utils.json_to_sheet(
    alertRows.length > 0
      ? alertRows
      : [{ Estado: 'Sin alertas de stock bajo al momento de exportar.' }]
  );
  wsAlerts['!cols'] = [
    { wch: 12 }, { wch: 14 }, { wch: 28 }, { wch: 12 }, { wch: 10 },
    { wch: 15 }, { wch: 8 }, { wch: 14 }, { wch: 22 }, { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAlerts, 'Alertas Stock Bajo');

  // 4. Fórmulas y Costos
  const recRows = data.recipes.map((r) => {
    const costs = calcRecipeCost(r.ingredients, materialsMap, r.estimatedLaborCost, r.yieldQty);
    return {
      Código: r.code,
      Fórmula: r.name,
      Categoría: r.category,
      Estado: r.active ? 'Activa' : 'Inactiva',
      Rendimiento: `${r.yieldQty} ${r.yieldUnit}`,
      'N° Ingredientes': r.ingredients.length,
      'Costo materiales': costs.materialsCost,
      'Mano de obra': Number(r.estimatedLaborCost.toFixed(2)),
      'Costo total lote': costs.totalCost,
      'Costo por unidad': costs.costPerUnit,
      Ingredientes: r.ingredients
        .map((i) => `${i.materialName} (${i.quantity} ${i.unit})`)
        .join('; '),
    };
  });
  const wsRec = XLSX.utils.json_to_sheet(
    recRows.length > 0 ? recRows : [{ Estado: 'Sin fórmulas registradas.' }]
  );
  wsRec['!cols'] = [
    { wch: 14 }, { wch: 28 }, { wch: 16 }, { wch: 10 }, { wch: 14 },
    { wch: 15 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRec, 'Fórmulas y Costos');

  // 5. Movimientos y Lotes
  const movRows = data.movements.map((mv) => ({
    Fecha: formatDateTime(mv.createdAt),
    Tipo: MOVEMENT_LABELS[mv.type] || mv.type,
    SKU: mv.sku,
    Material: mv.materialName,
    Cantidad: mv.quantity,
    Unidad: mv.unit,
    'Stock anterior': mv.previousStock,
    'Stock nuevo': mv.newStock,
    Referencia: mv.reference || '-',
    Notas: mv.notes || '-',
  }));
  const wsMov = XLSX.utils.json_to_sheet(
    movRows.length > 0 ? movRows : [{ Estado: 'Sin movimientos registrados.' }]
  );
  wsMov['!cols'] = [
    { wch: 20 }, { wch: 20 }, { wch: 14 }, { wch: 28 }, { wch: 10 },
    { wch: 8 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMov, 'Movimientos');

  XLSX.writeFile(wb, `TallerBase_Reporte_${getFileStamp()}.xlsx`);
}

export function exportManagementPdf(
  data: ReportPayload,
  scope: 'completo' | 'inventario' | 'alertas' | 'recetas' = 'completo'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const metrics = buildMetrics(data);
  const materialsMap = new Map(data.materials.map((m) => [m.id, m]));
  const dateLabel = new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date());

  // Header bar
  doc.setFillColor(17, 24, 39);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('TallerBase', 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const titles = {
    completo: 'Reporte Gerencial Integral de Inventarios y Producción',
    inventario: 'Reporte de Valoración de Inventario',
    alertas: 'Reporte de Alertas de Stock Bajo y Reposición',
    recetas: 'Reporte de Fórmulas de Producción y Costeo',
  };
  doc.text(titles[scope], 14, 19);
  doc.setFontSize(9);
  doc.text(`${data.workshopName}  |  ${dateLabel}`, 14, 24);

  let cursorY = 36;
  doc.setTextColor(17, 24, 39);

  // Executive KPI Table
  autoTable(doc, {
    startY: cursorY,
    head: [['Indicador', 'Valor', 'Indicador', 'Valor']],
    body: [
      [
        'Total de SKUs',
        String(data.materials.length),
        'Valor del inventario',
        formatCurrency(metrics.totalValue, data.currency),
      ],
      [
        'Agotados / Stock bajo',
        `${metrics.outItems.length} / ${metrics.lowItems.length}`,
        'Reposición estimada',
        formatCurrency(metrics.reorderValue, data.currency),
      ],
      [
        'Fórmulas activas',
        String(data.recipes.filter((r) => r.active).length),
        'Lotes producidos',
        String(data.batches.length),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [29, 78, 216], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [17, 24, 39] },
    columnStyles: {
      1: { fontStyle: 'bold', halign: 'right' },
      3: { fontStyle: 'bold', halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  cursorY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 72;
  cursorY += 8;

  // Low stock section
  if (scope === 'completo' || scope === 'alertas') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Alertas de Stock Bajo y Reposición Sugerida', 14, cursorY);
    cursorY += 3;

    const alertRows = [...metrics.outItems, ...metrics.lowItems].map((m) => {
      const suggested = Math.max(m.minStock * 2 - m.stock, m.minStock);
      return [
        m.stock <= 0 ? 'CRÍTICO' : 'BAJO',
        m.sku,
        m.name,
        `${formatNumber(m.stock)} / ${formatNumber(m.minStock)} ${m.unit}`,
        `${formatNumber(suggested)} ${m.unit}`,
        formatCurrency(suggested * m.unitCost, data.currency),
      ];
    });

    autoTable(doc, {
      startY: cursorY,
      head: [['Nivel', 'SKU', 'Material', 'Actual / Mín.', 'Sugerido', 'Costo Est.']],
      body:
        alertRows.length > 0
          ? alertRows
          : [['OK', '-', 'No hay materiales en stock bajo o agotados.', '-', '-', '-']],
      theme: 'striped',
      headStyles: { fillColor: [180, 83, 9], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
      margin: { left: 14, right: 14 },
    });

    cursorY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;
    cursorY += 8;
  }

  // Inventory section
  if (scope === 'completo' || scope === 'inventario') {
    if (cursorY > 235) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Inventario Actual y Valoración', 14, cursorY);
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      head: [['SKU', 'Material', 'Categoría', 'Stock', 'Costo Unit.', 'Valor Total', 'Estado']],
      body: data.materials.map((m) => {
        const st = getStockStatus(m.stock, m.minStock);
        return [
          m.sku,
          m.name,
          m.category,
          `${formatNumber(m.stock)} ${m.unit}`,
          formatCurrency(m.unitCost, data.currency),
          formatCurrency(m.stock * m.unitCost, data.currency),
          st === 'agotado' ? 'Agotado' : st === 'bajo' ? 'Stock bajo' : 'Óptimo',
        ];
      }),
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], fontSize: 8 },
      bodyStyles: { fontSize: 7.8 },
      columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
      margin: { left: 14, right: 14 },
    });

    cursorY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY + 20;
    cursorY += 8;
  }

  // Recipes section
  if (scope === 'completo' || scope === 'recetas') {
    if (cursorY > 235) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Fórmulas de Producción y Costo por Lote', 14, cursorY);
    cursorY += 3;

    const recipeRows = data.recipes.map((r) => {
      const c = calcRecipeCost(r.ingredients, materialsMap, r.estimatedLaborCost, r.yieldQty);
      return [
        r.code,
        r.name,
        `${formatNumber(r.yieldQty)} ${r.yieldUnit}`,
        String(r.ingredients.length),
        formatCurrency(c.materialsCost, data.currency),
        formatCurrency(r.estimatedLaborCost, data.currency),
        formatCurrency(c.totalCost, data.currency),
        formatCurrency(c.costPerUnit, data.currency),
      ];
    });

    autoTable(doc, {
      startY: cursorY,
      head: [['Código', 'Fórmula', 'Rend.', 'Ing.', 'Materiales', 'M. Obra', 'Total Lote', 'Costo Unit.']],
      body:
        recipeRows.length > 0
          ? recipeRows
          : [['-', 'Sin fórmulas registradas', '-', '-', '-', '-', '-', '-']],
      theme: 'striped',
      headStyles: { fillColor: [29, 78, 216], fontSize: 8 },
      bodyStyles: { fontSize: 7.8 },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
      },
      margin: { left: 14, right: 14 },
    });
  }

  // Page numbers footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(
      `Generado con TallerBase · Página ${i} de ${pageCount}`,
      14,
      doc.internal.pageSize.getHeight() - 8
    );
  }

  doc.save(`TallerBase_${scope}_${getFileStamp()}.pdf`);
}

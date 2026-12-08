
export const exportEnquiries = async (rows) => {
  if (!rows.length) {
    throw new Error('There are no enquiries to export.');
  }

  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Enquiries');

  sheet.columns = [
    { header: 'Sr. No.', key: 'serialNo', width: 10 },
    { header: 'Enquiry ID', key: 'id', width: 16 },
    { header: 'Date', key: 'date', width: 16 },
    { header: 'Client / Vessel', key: 'client', width: 28 },
    { header: 'Service area', key: 'area', width: 28 },
    { header: 'Job type', key: 'job', width: 22 },
    { header: 'Urgency', key: 'urgency', width: 14 },
    { header: 'Summary', key: 'summary', width: 55 },
    { header: 'Status', key: 'status', width: 16 },
  ];

  sheet.addRows(
    rows.map((row, index) => ({
      serialNo: index + 1,
      id: row.id,
      date: row.date,
      client: row.client,
      area: row.area,
      job: row.job,
      urgency: row.urgency,
      summary: row.summary,
      status: row.status,
    }))
  );

  sheet.getRow(1).font = {
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };

  sheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF193663' },
  };

  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = 'A1:I1';

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  );

  const link = document.createElement('a');
  link.href = url;
  link.download = 'mercury-enquiries.xlsx';
  link.click();

  URL.revokeObjectURL(url);
};

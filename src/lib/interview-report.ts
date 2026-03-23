import jsPDF from "jspdf";

type DownloadInterviewReportInput = {
  report: string;
  jobRole: string;
  durationMinutes: number;
};

export const downloadInterviewReport = ({ report, jobRole, durationMinutes }: DownloadInterviewReportInput) => {
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text("Interview Performance Report", 14, 18);

  doc.setFontSize(11);
  doc.text(`Target role: ${jobRole}`, 14, 30);
  doc.text(`Interview duration: ${durationMinutes} min`, 14, 37);
  doc.text(`Generated at: ${new Date().toLocaleString()}`, 14, 44);

  let y = 54;
  const lines = doc.splitTextToSize(report, 182);

  doc.setFontSize(12);
  for (const line of lines) {
    if (y > 278) {
      doc.addPage();
      y = 16;
    }
    doc.text(line, 14, y);
    y += 6;
  }

  doc.save("interview-report.pdf");
};

import jsPDF from "jspdf";
import type { AnalysisPayload } from "@/types/app";

export const downloadAnalysisReport = (analysis: AnalysisPayload) => {
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text("Resume Analysis Report", 14, 18);

  doc.setFontSize(12);
  doc.text(`Resume Score: ${analysis.resumeScore}/100`, 14, 30);
  doc.text(`ATS Score: ${analysis.atsScore}/100`, 14, 38);

  let y = 50;
  const writeList = (title: string, items: string[]) => {
    doc.setFont(undefined, "bold");
    doc.text(title, 14, y);
    y += 7;
    doc.setFont(undefined, "normal");
    items.slice(0, 8).forEach((item) => {
      const lines = doc.splitTextToSize(`• ${item}`, 180);
      doc.text(lines, 14, y);
      y += lines.length * 6;
      if (y > 270) {
        doc.addPage();
        y = 18;
      }
    });
    y += 4;
  };

  writeList("Strengths", analysis.strengths);
  writeList("Weaknesses", analysis.weaknesses);
  writeList("Missing Skills", analysis.missingSkills);
  writeList("Suggestions", analysis.suggestions);
  writeList("Interview Questions", analysis.interviewQuestions);

  doc.save("resume-analysis-report.pdf");
};

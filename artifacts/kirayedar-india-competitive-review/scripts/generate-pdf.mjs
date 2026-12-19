import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { jsPDF } from "jspdf";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const data = JSON.parse(fs.readFileSync(path.join(root, "src/data/report-data.json"), "utf8"));
const outputDir = path.resolve(root, "../../generated-artifacts");
const outputPath = path.join(outputDir, "my-kirayedar-india-market-review.pdf");

const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
const page = { width: 612, height: 792, margin: 36, content: 540 };
const ink = [25, 37, 41];
const muted = [94, 108, 110];
const teal = [19, 104, 96];
const pale = [239, 246, 243];
const line = [215, 225, 221];
const amber = [177, 113, 27];
let pageNumber = 0;
let y = 0;

function text(value, x, top, width, size = 10, color = ink, options = {}) {
  doc.setFont("helvetica", options.bold ? "bold" : "normal");
  doc.setFontSize(size);
  doc.setTextColor(...color);
  const lines = doc.splitTextToSize(String(value), width);
  const lineHeight = size * (options.leading ?? 1.42);
  doc.text(lines, x, top, { baseline: "top" });
  return top + lines.length * lineHeight;
}

function startPage(section, title, subtitle = "") {
  if (pageNumber > 0) doc.addPage();
  pageNumber += 1;
  doc.setFillColor(...teal);
  doc.rect(0, 0, page.width, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...teal);
  doc.text("MY KIRAYEDAR  /  INDIA MARKET REVIEW", page.margin, 27);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...muted);
  doc.text(section.toUpperCase(), page.width - page.margin, 27, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(21);
  doc.setTextColor(...ink);
  const titleLines = doc.splitTextToSize(title, page.content);
  doc.text(titleLines, page.margin, 49, { baseline: "top" });
  y = 49 + titleLines.length * 24;
  if (subtitle) {
    y = text(subtitle, page.margin, y + 4, page.content, 9.2, muted);
  }
  doc.setDrawColor(...line);
  doc.line(page.margin, y + 9, page.width - page.margin, y + 9);
  y += 25;
}

function footer() {
  const savedY = y;
  doc.setDrawColor(...line);
  doc.line(page.margin, page.height - 28, page.width - page.margin, page.height - 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text(`${data.date} · Public vendor claims are cited; see sources and methodology.`, page.margin, page.height - 16);
  doc.text(`${pageNumber} / 9`, page.width - page.margin, page.height - 16, { align: "right" });
  y = savedY;
}

function sectionTitle(label, top = y) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...teal);
  doc.text(label.toUpperCase(), page.margin, top, { baseline: "top" });
  doc.setDrawColor(...line);
  doc.line(page.margin, top + 15, page.width - page.margin, top + 15);
  return top + 23;
}

function bullet(label, detail, top = y, width = page.content, size = 9.1) {
  doc.setFillColor(...teal);
  doc.circle(page.margin + 3, top + 7, 2.4, "F");
  let next = text(label, page.margin + 12, top, width - 12, size, ink, { bold: true, leading: 1.34 });
  next = text(detail, page.margin + 12, next + 2, width - 12, size, muted, { leading: 1.38 });
  return next + 7;
}

function card(label, detail, top = y, options = {}) {
  const x = options.x ?? page.margin;
  const width = options.width ?? page.content;
  const padding = options.padding ?? 11;
  const labelLines = doc.splitTextToSize(label, width - padding * 2);
  const bodyLines = doc.splitTextToSize(detail, width - padding * 2);
  const labelHeight = labelLines.length * 12;
  const bodyHeight = bodyLines.length * (options.size ?? 8.8) * 1.35;
  const height = padding + labelHeight + 6 + bodyHeight + padding;
  doc.setFillColor(...(options.fill ?? pale));
  doc.roundedRect(x, top, width, height, 6, 6, "F");
  text(label, x + padding, top + padding - 1, width - padding * 2, 9.5, options.labelColor ?? teal, { bold: true, leading: 1.25 });
  text(detail, x + padding, top + padding + labelHeight + 4, width - padding * 2, options.size ?? 8.8, muted, { leading: 1.35 });
  return top + height + (options.gap ?? 8);
}

function drawTable({ x = page.margin, top, widths, headers, rows, fontSize = 8.1, lineHeight = 10, rowPadding = 5, headerFill = teal, cellAlign = [] }) {
  const totalWidth = widths.reduce((a, b) => a + b, 0);
  doc.setFillColor(...headerFill);
  doc.rect(x, top, totalWidth, 24, "F");
  let colX = x;
  headers.forEach((header, index) => {
    text(header, colX + 5, top + 5, widths[index] - 10, 7.7, [255, 255, 255], { bold: true, leading: 1.2 });
    colX += widths[index];
  });
  let rowY = top + 24;
  rows.forEach((row, rowIndex) => {
    const wrapped = row.map((value, index) => doc.splitTextToSize(String(value), widths[index] - 10));
    const maxLines = Math.max(...wrapped.map((items) => items.length));
    const rowHeight = Math.max(22, maxLines * lineHeight + rowPadding * 2);
    if (rowIndex % 2 === 0) {
      doc.setFillColor(248, 250, 249);
      doc.rect(x, rowY, totalWidth, rowHeight, "F");
    }
    colX = x;
    wrapped.forEach((lines, index) => {
      doc.setFont("helvetica", index === 0 ? "bold" : "normal");
      doc.setFontSize(fontSize);
      doc.setTextColor(...(index === 0 ? ink : muted));
      const options = cellAlign[index] === "center" ? { align: "center" } : {};
      const tx = cellAlign[index] === "center" ? colX + widths[index] / 2 : colX + 5;
      doc.text(lines, tx, rowY + rowPadding, { baseline: "top", ...options });
      colX += widths[index];
    });
    doc.setDrawColor(...line);
    doc.line(x, rowY + rowHeight, x + totalWidth, rowY + rowHeight);
    rowY += rowHeight;
  });
  return rowY;
}

function drawPill(label, x, top, color = teal) {
  doc.setFillColor(color[0], color[1], color[2]);
  doc.roundedRect(x, top, 27, 18, 4, 4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(label, x + 13.5, top + 5, { align: "center", baseline: "top" });
}

function safeFooter() {
  if (y > page.height - 45) {
    throw new Error(`Page ${pageNumber} content overflow: y=${Math.round(y)}pt`);
  }
  footer();
}

doc.setProperties({
  title: data.title,
  subject: "India-focused landlord software competitor comparison and product recommendations",
  author: "My Kirayedar market review",
  keywords: "India, landlord, rent tracking, property management, competitor analysis",
});

// 1. Executive summary
startPage("Summary", data.title, data.subtitle);
y = text(data.executiveSummary, page.margin, y, page.content, 10, ink, { leading: 1.48 }) + 12;
y = sectionTitle("Positioning hypothesis", y);
y = card("A landlord-first digital notebook", data.positioning, y);
y = sectionTitle("Three recommended moves", y + 1);
for (const item of data.recommendations) {
  y = bullet(`${item.rank}. ${item.title}`, `${item.detail} ${item.why}`, y, page.content, 8.65);
}
y = card("Pricing reality", data.pricingAnalysis, y, { fill: [251, 245, 233], labelColor: amber, size: 8.35, gap: 0 });
safeFooter();

// 2. India competitor landscape
startPage("India landscape", "What Indian landlords can choose", "Six India-facing products, compared using public product pages and the inspected My Kirayedar app.");
y = text("Funding, employee count and broad review sentiment were not independently verified, so no guesses are included. Vendor descriptions below are claims, not hands-on test results.", page.margin, y, page.content, 8.8, muted) + 10;
const directRows = data.directCompetitors.map((item) => [
  `${item.name}\n${item.segment}`,
  item.price,
  item.strength,
  item.tradeoff,
]);
y = drawTable({
  top: y,
  widths: [91, 103, 166, 180],
  headers: ["PRODUCT / SEGMENT", "PRICE SNAPSHOT", "PUBLICLY STATED FIT", "TRADEOFF / EVIDENCE LIMIT"],
  rows: directRows,
  fontSize: 8,
  lineHeight: 9.4,
  rowPadding: 5.5,
});
y += 9;
y = text("RentOK rating note: the Google Play manager listing snapshot was 3.7/5 with about 1.12K reviews; its website shows a different rating figure. Ratings are platform/time snapshots. No sentiment conclusion is drawn. [S2, S3]", page.margin, y, page.content, 8, muted, { leading: 1.3 }) + 4;
safeFooter();

// 3. Feature matrix
startPage("Feature matrix", "Feature fit against the landlord notebook", "Y = stated/present · P = partial or narrower · N = confirmed absent in inspected My Kirayedar code · ? = not clear in reviewed sources.");
const matrixWidths = [150, ...Array(7).fill((page.content - 150) / 7)];
const matrixHeaders = ["Capability / fit weight", ...data.competitorKeys.map((item) => item.label)];
const matrixRows = data.featureRows.map((row) => [`${row.feature} (${row.weight}/5)`, ...data.competitorKeys.map((item) => row.values[item.id])]);
y = drawTable({ top: y, widths: matrixWidths, headers: matrixHeaders, rows: matrixRows, fontSize: 7.4, lineHeight: 9, rowPadding: 5 });
y += 10;
y = sectionTitle("How to read this", y);
y = text("Weights reflect the owner’s stated scope: a small Indian landlord’s recordbook. They are prioritization hypotheses, not survey results. “?” means the public page or code reviewed did not clearly state the capability; it is not proof the product lacks it. Rows cite [P1, S1–S8].", page.margin, y, page.content, 8.8, muted) + 10;
y = card("The clearest gap", "My Kirayedar tracks payments and can export CSV, but it does not generate a month-specific PDF bill/receipt. Local billing products make that capability visible; it is a targeted improvement, not a reason to add online collection.", y, { fill: [251, 245, 233], labelColor: amber });
safeFooter();

// 4. Positioning map
startPage("Positioning", "The niche to test", data.positionMap.notes);
const plot = { x: 93, y: y + 38, width: 430, height: 390 };
doc.setFillColor(248, 250, 249);
doc.roundedRect(plot.x, plot.y, plot.width, plot.height, 4, 4, "F");
doc.setDrawColor(...line);
doc.setLineWidth(0.8);
doc.line(plot.x + plot.width / 2, plot.y, plot.x + plot.width / 2, plot.y + plot.height);
doc.line(plot.x, plot.y + plot.height / 2, plot.x + plot.width, plot.y + plot.height / 2);
doc.setDrawColor(...muted);
doc.line(plot.x, plot.y + plot.height, plot.x + plot.width, plot.y + plot.height);
doc.line(plot.x, plot.y, plot.x, plot.y + plot.height);
doc.setFont("helvetica", "normal");
doc.setFontSize(8);
doc.setTextColor(...muted);
doc.text("Simple landlord notebook", plot.x, plot.y + plot.height + 13);
doc.text("Automation / operating-suite breadth", plot.x + plot.width, plot.y + plot.height + 13, { align: "right" });
doc.text("PG / multi-unit operator", plot.x, plot.y - 12);
doc.text("Independent landlord", plot.x, plot.y + plot.height + 26);
const offsets = {
  "My Kirayedar": [8, -7],
  RentalFlo: [-4, -13],
  Bhadaa: [-4, 13],
  MyRentMitra: [-53, -12],
  RoomRental: [-53, 15],
  TenantsFlo: [9, -9],
  RentOK: [-39, 16],
};
for (const point of data.positionMap.points) {
  const px = plot.x + point.x * plot.width;
  const py = plot.y + (1 - point.y) * plot.height;
  const own = point.name === "My Kirayedar";
  doc.setFillColor(...(own ? teal : [49, 96, 133]));
  doc.circle(px, py, own ? 5.5 : 4.5, "F");
  const [ox, oy] = offsets[point.name] ?? [8, -6];
  doc.setFont("helvetica", own ? "bold" : "normal");
  doc.setFontSize(8);
  doc.setTextColor(...(own ? teal : ink));
  doc.text(point.name, px + ox, py + oy);
}
y = plot.y + plot.height + 57;
y = card("Interpretation", "My Kirayedar is deliberately toward the simple, owner-led corner. The opportunity is a stronger month-end rent record and a trustworthy private notebook—not matching the feature count of PG suites. RentalFlo is a nearby simplicity comparison; Bhadaa and MyRentMitra are stronger public billing references; RentOK, TenantsFlo and RoomRental lean toward broader operations. Positions are analyst estimates from public claims, not measured quality. [P1, P2, S1-S8]", y);
safeFooter();

// 5. Zoho article global references
startPage("Global references", "The nine tools in Zoho’s 2026 guide", "The cited article is Zoho-authored and commercially motivated; these are context references, not a neutral ranking or India-direct competitor set. [S9]");
const globalRows = data.globalBenchmarks.map((item) => [
  item.name,
  item.category,
  item.indiaFit,
  `${item.price} ${item.source}`,
]);
y = drawTable({
  top: y,
  widths: [75, 113, 182, 170],
  headers: ["PRODUCT", "JOB / SEGMENT", "INDIA FIT", "PRICE SNAPSHOT"],
  rows: globalRows,
  fontSize: 7.2,
  lineHeight: 8.5,
  rowPadding: 4,
});
y += 7;
y = text("All prices above are USD and were captured from public vendor pages or the Zoho guide on November 5, 2026. Tiers, minimums and promotions can change. They are not directly comparable to INR plans or Indian payment workflows.", page.margin, y, page.content, 8, muted, { leading: 1.3 }) + 4;
safeFooter();

// 6. White space and Kano
startPage("Opportunity", "Where to improve without becoming a suite", "Keep the product inside the small-landlord notebook job. Validate each addition before widening scope.");
y = sectionTitle("Whitespace", y);
for (const item of data.whiteSpace) {
  y = card(item.title, item.detail, y, { size: 8.6, gap: 7 });
}
y = sectionTitle("Kano view — hypotheses to validate", y + 2);
for (const item of data.kano) {
  y = card(`${item.type}: ${item.items}`, item.status, y, {
    size: 8.1,
    gap: 6,
    fill: item.type === "Basics" ? [239, 246, 243] : item.type === "Performance" ? [243, 246, 250] : [251, 245, 233],
    labelColor: item.type === "Delighters" ? amber : teal,
  });
}
y = text("Avoid for this product: tenant screening/KYC, AI legal advice, e-signature suites, tenant portals, automatic rent collection/autopay, late-fee automation and PG bed/food/attendance management. These can add sensitive data, operational load and a different customer job. [P2, S1-S8]", page.margin, y + 2, page.content, 8, muted, { leading: 1.3 });
safeFooter();

// 7. Plan, pricing and validation
startPage("Action plan", "What to do next", "Build only after the core landlord path is reliable on signed-in Android and iPhone devices.");
for (const item of data.actionPlan) {
  y = card(`${item.when.toUpperCase()} — ${item.action}`, `${item.measure} ${item.source}`, y, { size: 8.6 });
}
y = sectionTitle("Price decision", y + 2);
y = card("Do not compete on price alone", data.pricingAnalysis, y, { fill: [251, 245, 233], labelColor: amber, size: 8.2 });
y = sectionTitle("Questions for 5–8 Indian landlords", y + 2);
for (const question of data.validationQuestions) {
  y = bullet(question, "", y, page.content, 8.3);
}
y = text("Recommended order: first verify the existing app, then prototype the receipt, then test whether the paid value justifies the current price. The interview count is a suggested research sample, not evidence already collected.", page.margin, y + 1, page.content, 8, muted, { leading: 1.3 });
safeFooter();

// 8. Methodology and first part of source register
startPage("Sources 1 of 2", "Sources and research limits", "Public information was checked November 5, 2026. Vendor pages support vendor-stated claims only.");
y = sectionTitle("Methodology", y);
for (const item of data.methodology) {
  y = bullet(item, "", y, page.content, 7.4);
}
y = sectionTitle("Source register · part 1", y + 1);
for (const source of data.sources.slice(0, 9)) {
  const label = `[${source.id}] ${source.name}${source.note ? ` — ${source.note}` : ""}`;
  y = text(label, page.margin, y, page.content, 7.1, ink, { bold: true, leading: 1.16 });
  y = text(source.url, page.margin + 9, y + 1, page.content - 9, 6.45, muted, { leading: 1.12 }) + 2;
}
safeFooter();

// 9. Final source register page
startPage("Sources 2 of 2", "Source register, continued", "Use vendor pages for the latest package limits and prices; marketing pages can change.");
for (const source of data.sources.slice(9)) {
  const label = `[${source.id}] ${source.name}${source.note ? ` — ${source.note}` : ""}`;
  y = text(label, page.margin, y, page.content, 7.35, ink, { bold: true, leading: 1.18 });
  y = text(source.url, page.margin + 9, y + 1, page.content - 9, 6.75, muted, { leading: 1.15 }) + 5;
}
y += 8;
y = card("Evidence boundary", "No competitor account signups, purchases, interviews, funding data or hands-on tests were used. The report distinguishes current app code, owner-provided decisions and public vendor claims. Research recommendations are hypotheses to validate, not proof of demand.", y, { fill: [243, 246, 250], labelColor: teal, size: 8.3 });
safeFooter();

if (pageNumber !== 9) throw new Error(`Expected 9 pages; generated ${pageNumber}.`);
fs.mkdirSync(outputDir, { recursive: true });
doc.save(outputPath);
console.log(`Generated ${outputPath}`);

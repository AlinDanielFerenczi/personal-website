const DATE_COLUMN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  row.push(field.replace(/\r$/, ""));
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

export function readScoreData(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error("CSV has no score rows.");

  const headers = rows[0].map((header) => header.trim().replace(/^\uFEFF/, ""));
  const headerIndex = Object.fromEntries(
    headers.map((header, index) => [header.toLowerCase(), index]),
  );
  const required = ["scoretype", "topic", "category"];
  if (required.some((header) => headerIndex[header] === undefined)) {
    throw new Error(
      "CSV does not match LinkedIn inferred credibility score format.",
    );
  }

  const dates = headers.filter((header) => DATE_COLUMN.test(header)).sort();
  if (!dates.length) throw new Error("CSV has no dated score columns.");

  const records = rows.slice(1).map((cells) => {
    const values = Object.fromEntries(
      headers.map((header, index) => [header, cells[index]?.trim() ?? ""]),
    );
    return {
      scoreType: cells[headerIndex.scoretype]?.trim() ?? "",
      topic: cells[headerIndex.topic]?.trim() ?? "",
      category: cells[headerIndex.category]?.trim() ?? "",
      values,
    };
  });

  return { dates, records };
}

export function latestScore(record, dates) {
  for (let index = dates.length - 1; index >= 0; index -= 1) {
    const raw = record.values[dates[index]];
    if (raw !== "" && Number.isFinite(Number(raw)))
      return { date: dates[index], value: Number(raw) };
  }
  return null;
}

export function summarizeScores(data) {
  const notability = data.records.filter(
    (record) => record.scoreType.toLowerCase() === "notability",
  );
  const aggregateRecord = notability.find(
    (record) => record.category.toLowerCase() === "aggregated notability score",
  );
  const tierRecord = notability.find(
    (record) => record.category.toLowerCase() === "discrete notability tier",
  );
  const excluded = new Set([
    "aggregated notability score",
    "discrete notability tier",
  ]);
  const criteria = notability
    .filter((record) => !excluded.has(record.category.toLowerCase()))
    .map((record) => ({
      label: record.category,
      ...latestScore(record, data.dates),
    }))
    .filter((record) => Number.isFinite(record.value))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));

  const topics = data.records
    .filter(
      (record) => record.category.toLowerCase() === "topic normalized score",
    )
    .map((record) => ({
      label: record.topic,
      ...latestScore(record, data.dates),
    }))
    .filter((record) => record.label && Number.isFinite(record.value))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));

  const timeline = aggregateRecord
    ? data.dates
        .filter((date) => aggregateRecord.values[date] !== "")
        .map((date) => ({ date, value: Number(aggregateRecord.values[date]) }))
        .filter((point) => Number.isFinite(point.value))
    : [];

  return {
    aggregate: aggregateRecord
      ? latestScore(aggregateRecord, data.dates)
      : null,
    tier: tierRecord ? latestScore(tierRecord, data.dates) : null,
    criteria,
    topics,
    timeline,
  };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderSummary(target, summary) {
  target.replaceChildren();
  const cards = [
    [
      "Aggregated notability",
      summary.aggregate
        ? `${summary.aggregate.value.toFixed(2)} / 5`
        : "Not recorded",
    ],
    [
      "Notability tier",
      summary.tier ? `${summary.tier.value} / 4` : "Not recorded",
    ],
    [
      "Strongest topic",
      summary.topics[0] ? summary.topics[0].label : "Not recorded",
    ],
    [
      "Latest snapshot",
      summary.aggregate?.date ??
        summary.tier?.date ??
        summary.topics[0]?.date ??
        "Not recorded",
    ],
  ];
  for (const [label, value] of cards) {
    const card = element("div", "score-card");
    card.append(element("span", "", label), element("strong", "", value));
    target.append(card);
  }
}

function renderBars(target, values, maximum, limit = values.length) {
  target.replaceChildren();
  if (!values.length) {
    target.append(
      element("p", "empty-chart", "No matching scores found in this CSV."),
    );
    return;
  }

  for (const item of values.slice(0, limit)) {
    const row = element("div", "bar-row");
    const heading = element("div", "bar-heading");
    heading.append(
      element("span", "", item.label),
      element("strong", "", item.value.toFixed(2)),
    );
    const track = element("div", "bar-track");
    const fill = element("span", "bar-fill");
    fill.style.width = `${Math.max(0, Math.min(100, (item.value / maximum) * 100))}%`;
    track.append(fill);
    row.append(heading, track);
    target.append(row);
  }
}

function svgElement(tag, attributes = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes))
    node.setAttribute(name, value);
  return node;
}

function renderTimeline(target, description, points) {
  target.replaceChildren();
  if (!points.length) {
    target.append(
      element("p", "empty-chart", "No aggregate history found in this CSV."),
    );
    description.textContent = "";
    return;
  }

  const width = 720;
  const height = 260;
  const padding = 36;
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;
  const x = (index) =>
    padding +
    (points.length === 1
      ? usableWidth / 2
      : (index / (points.length - 1)) * usableWidth);
  const y = (value) =>
    height - padding - (Math.max(0, Math.min(5, value)) / 5) * usableHeight;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": "Aggregated notability score history from zero to five",
  });

  for (let value = 0; value <= 5; value += 1) {
    const lineY = y(value);
    svg.append(
      svgElement("line", {
        x1: padding,
        y1: lineY,
        x2: width - padding,
        y2: lineY,
        class: "chart-grid-line",
      }),
    );
    const label = svgElement("text", {
      x: 8,
      y: lineY + 4,
      class: "chart-axis-label",
    });
    label.textContent = String(value);
    svg.append(label);
  }

  const coordinates = points
    .map((point, index) => `${x(index)},${y(point.value)}`)
    .join(" ");
  svg.append(
    svgElement("polyline", { points: coordinates, class: "timeline-line" }),
  );
  for (const [index, point] of points.entries()) {
    const circle = svgElement("circle", {
      cx: x(index),
      cy: y(point.value),
      r: 5,
      class: "timeline-point",
    });
    const title = svgElement("title");
    title.textContent = `${point.date}: ${point.value.toFixed(2)}`;
    circle.append(title);
    svg.append(circle);
  }

  target.append(svg);
  description.textContent = `${points.length} recorded snapshot${points.length === 1 ? "" : "s"}, from ${points[0].date} to ${points.at(-1).date}.`;
}

function renderResults(data) {
  const summary = summarizeScores(data);
  renderSummary(document.querySelector("#score-summary"), summary);
  renderBars(document.querySelector("#notability-chart"), summary.criteria, 5);
  renderBars(document.querySelector("#topics-chart"), summary.topics, 4, 10);
  renderTimeline(
    document.querySelector("#timeline-chart"),
    document.querySelector("#timeline-description"),
    summary.timeline,
  );
  document.querySelector("#score-results").hidden = false;
}

async function openFile(file) {
  const status = document.querySelector("#tool-status");
  document.querySelector("#score-results").hidden = true;
  if (!file) return;
  if (file.size > MAX_FILE_SIZE) {
    status.textContent =
      "File is larger than 5 MB. Choose the CSV alone, not the full archive.";
    return;
  }

  try {
    renderResults(readScoreData(await file.text()));
    status.textContent = `Showing ${file.name}. File processed on this device.`;
  } catch (error) {
    status.textContent =
      error instanceof Error ? error.message : "Unable to read this CSV.";
  }
}

function initializeReader() {
  const input = document.querySelector("#score-file");
  const drop = document.querySelector("#file-drop");
  if (!input || !drop) return;

  input.addEventListener("change", () => openFile(input.files?.[0]));
  for (const eventName of ["dragenter", "dragover"]) {
    drop.addEventListener(eventName, (event) => {
      event.preventDefault();
      drop.classList.add("is-dragging");
    });
  }
  for (const eventName of ["dragleave", "drop"]) {
    drop.addEventListener(eventName, (event) => {
      event.preventDefault();
      drop.classList.remove("is-dragging");
    });
  }
  drop.addEventListener("drop", (event) =>
    openFile(event.dataTransfer?.files[0]),
  );
}

if (typeof document !== "undefined") initializeReader();

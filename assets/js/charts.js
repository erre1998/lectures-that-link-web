// Visualizations of precomputed XSLT results. No scientific reclassification.
(() => {
    "use strict";
    const byId = id => document.getElementById(id);
    const number = new Intl.NumberFormat("en");
    const count = n => Number.isInteger(n) && n >= 0;
    const categories = [
        { key: "female", label: "Female", marker: "circle" },
        { key: "male", label: "Male", marker: "square" },
        { key: "nonBinary", label: "Non-binary", marker: "triangle" },
        { key: "withoutKnownGender", label: "No known gender", marker: "diamond" },
        { key: "multipleGenderCategories", label: "Multiple categories", marker: "cross" }
    ];
    const ns = "http://www.w3.org/2000/svg";

    function svg(tag, attributes = {}, text = "") {
        const node = document.createElementNS(ns, tag);
        for (const [key, value] of Object.entries(attributes)) {
            node.setAttribute(key, String(value));
        }
        if (text) node.textContent = text;
        return node;
    }

    function marker(shape, x, y) {
        const r = 3.5;
        const attrs = { class: "gender-marker" };
        if (shape === "circle") return svg("circle", { ...attrs, cx: x, cy: y, r });
        if (shape === "square") return svg("rect", { ...attrs, x: x-r, y: y-r, width: 2*r, height: 2*r });
        if (shape === "triangle") return svg("path", { ...attrs, d: `M${x} ${y-r-1} L${x+r+1} ${y+r} H${x-r-1} Z` });
        if (shape === "diamond") return svg("path", { ...attrs, d: `M${x} ${y-r-1} L${x+r+1} ${y} L${x} ${y+r+1} L${x-r-1} ${y} Z` });
        return svg("path", { ...attrs, d: `M${x-r} ${y-r} L${x+r} ${y+r} M${x-r} ${y+r} L${x+r} ${y-r}`, style: "fill:none" });
    }

    function speakerChart(entries) {
        if (!Array.isArray(entries) || !entries.every(e => e && Number.isInteger(e.lectures) && e.lectures > 0 && count(e.speakers))) {
            throw new Error("Invalid speaker frequency data.");
        }
        const maximum = Math.max(0, ...entries.map(e => e.speakers));
        const rows = document.createDocumentFragment();
        for (const entry of entries) {
            const row = document.createElement("li");
            const label = document.createElement("span");
            label.className = "chart-year";
            label.textContent = number.format(entry.lectures);
            const track = document.createElement("span");
            track.className = "chart-track";
            track.setAttribute("aria-hidden", "true");
            const bar = document.createElement("span");
            bar.className = "chart-bar";
            bar.style.width = `${maximum ? entry.speakers / maximum * 100 : 0}%`;
            track.append(bar);
            const value = document.createElement("span");
            value.className = "chart-value";
            value.textContent = number.format(entry.speakers);
            row.setAttribute("aria-label", `${entry.lectures} lecture records: ${entry.speakers} speaker IDs`);
            row.append(label, track, value);
            rows.append(row);
        }
        byId("speaker-chart-scale").textContent = `Lecture records per speaker ID · scale: 0–${number.format(maximum)} speaker IDs`;
        byId("speaker-chart").replaceChildren(rows);
        byId("speaker-visualization").hidden = false;
        byId("speaker-distribution-table").closest("details").open = false;
    }

    function genderChart(entries) {
        if (!Array.isArray(entries) || !entries.every(e => e && Number.isInteger(e.year) && count(e.total) && categories.every(c => count(e[c.key]) && e[c.key] <= e.total))) {
            throw new Error("Invalid annual gender data.");
        }
        const years = [...entries].sort((a, b) => a.year - b.year);
        if (new Set(years.map(e => e.year)).size !== years.length) throw new Error("Duplicate years.");
        const chart = byId("gender-chart");
        const controls = byId("gender-chart-controls");
        const legend = byId("gender-chart-legend");
        const message = byId("gender-chart-message");
        const maxTotal = Math.max(0, ...years.map(e => e.total));
        // Round up to a readable integer axis, stable when categories change.
        const step = Math.max(1, Math.ceil(maxTotal / 5 / 10) * 10);
        const maximum = 5 * step;
        const left = 55, right = 696, top = 18, bottom = 252;
        const first = years[0]?.year ?? 0;
        const last = years.at(-1)?.year ?? first;
        const x = year => first === last ? (left + right) / 2 : left + (year - first) / (last - first) * (right - left);
        const y = value => bottom - value / maximum * (bottom - top);
        byId("gender-chart-scale").textContent = `Absolute lecture records · fixed scale: 0–${number.format(maximum)}`;

        function render() {
            const selected = new Set([...controls.querySelectorAll("input:checked")].map(input => input.value));
            const visible = categories.filter(c => selected.has(c.key));
            chart.replaceChildren(
                svg("title", { id: "gender-svg-title" }, "Annual lecture records by recorded speaker gender"),
                svg("desc", { id: "gender-svg-desc" }, `Selected categories: ${visible.map(c => c.label).join(", ") || "none"}. Absolute counts on a fixed scale. The data table contains exact values for all categories.`)
            );
            legend.replaceChildren();
            message.textContent = !years.length ? "No annual data available." : !visible.length ? "Select at least one category to display a line." : "";
            for (let i = 0; i <= 5; i++) {
                const value = i * step;
                chart.append(svg("line", { class: "grid-line", x1: left, x2: right, y1: y(value), y2: y(value) }), svg("text", { x: left-9, y: y(value)+4, "text-anchor": "end" }, number.format(value)));
            }
            chart.append(svg("line", { class: "axis-line", x1: left, x2: right, y1: bottom, y2: bottom }), svg("line", { class: "axis-line", x1: left, x2: left, y1: top, y2: bottom }));
            // Limit axis labels, not the observations represented by the chart.
            const every = Math.max(1, Math.ceil(years.length / 12));
            for (const [i, entry] of years.entries()) {
                if (i % every === 0 || i === years.length - 1) chart.append(svg("text", { x: x(entry.year), y: bottom+19, "text-anchor": "middle" }, String(entry.year)));
            }
            chart.append(svg("text", { x: (left+right)/2, y: 292, "text-anchor": "middle" }, "Year"));
            for (const category of visible) {
                const group = svg("g", { class: `gender-${category.key}` });
                // Missing years interrupt the line; zero observations remain visible.
                const path = years.map((e,i) => `${i && e.year === years[i-1].year + 1 ? "L" : "M"}${x(e.year)} ${y(e[category.key])}`).join(" ");
                group.append(svg("path", { class: "gender-series", d: path }));
                for (const entry of years) {
                    const point = marker(category.marker, x(entry.year), y(entry[category.key]));
                    point.append(svg("title", {}, `${entry.year} · ${category.label}: ${number.format(entry[category.key])}`));
                    group.append(point);
                }
                chart.append(group);
                const item = document.createElement("li");
                const key = svg("svg", { viewBox: "0 0 44 18", "aria-hidden": "true" });
                const sample = svg("g", { class: `gender-${category.key}` });
                sample.append(svg("path", { class: "gender-series", d: "M2 9 H42" }), marker(category.marker, 22, 9));
                key.append(sample);
                item.append(key, document.createTextNode(category.label));
                legend.append(item);
            }
        }
        controls.addEventListener("change", render);
        render();
        byId("gender-visualization").hidden = false;
        byId("gender-per-year").closest("details").open = false;
    }

    // Share charts display the original XSLT shares, not a new analysis.
    const percentage = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
    const institutionLabels = new Map([
        ["university", "University"],
        ["research_institution", "Research institution"],
        ["glam", "GLAM"],
        ["company", "Company"],
        ["other", "Other"],
        ["self-employment", "Self-employment"]
    ]);

    const geographyLabels = new Map([
        ["local", "Local"], ["national", "National"],
        ["European", "European"], ["other continents", "Other continents"]
    ]);

    // Real buttons keep drill-down links keyboard accessible. A count check in
    // lectures.js guards against mismatched analysis and lecture exports.
    function exploreButton(text, label, filters, expected, className = "", lectureIds = undefined) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `analysis-explore ${className}`;
        button.textContent = text;
        button.setAttribute("aria-label", `Explore ${label}: ${number.format(expected)} lecture records`);
        button.addEventListener("click", () => document.dispatchEvent(new CustomEvent("lecture:explore", {
            detail: { label, filters, expected, lectureIds }
        })));
        return button;
    }

    function linkAnnualChart(prefix, entries) {
        const list = byId(`${prefix}-chart`);
        const select = byId(`${prefix}-category`);
        const formats = { total: null, inPerson: "in person", online: "online",
            ...(prefix === "delivery" ? { canceled: "canceled" } : { hybrid: "hybrid" }) };
        const byYear = new Map(entries.map(entry => [String(entry.year), entry]));
        function linkRows() {
            const field = select.value;
            if (!Object.hasOwn(formats, field)) return;
            for (const row of list.children) {
                const label = row.querySelector(".chart-year:not(button)");
                if (!label) continue;
                const year = label.textContent;
                const expected = byYear.get(year)?.[field];
                if (!Number.isInteger(expected) || expected < 1) continue;
                const filters = { from: year, to: year };
                if (formats[field]) filters[prefix] = formats[field];
                const description = `${prefix === "delivery" ? "Lecture delivery" : "Audience participation"} · ${select.selectedOptions[0].textContent} · ${year}`;
                label.replaceWith(exploreButton(year, description, filters, expected, "chart-year"));
            }
        }
        // app.js replaces the rows when the annual category changes.
        new MutationObserver(linkRows).observe(list, { childList: true });
        linkRows();
    }

    function linkGenderTable(entries) {
        const table = byId("gender-per-year");
        const byYear = new Map(entries.map(entry => [String(entry.year), entry]));
        const columns = [[1, "female", "female", "Female"], [2, "male", "male", "Male"],
            [3, "nonBinary", "non-binary", "Non-binary"], [6, "total", null, "All lecture records"]];
        function linkRows() {
            for (const row of table.rows) {
                const year = row.cells[0]?.textContent;
                const entry = byYear.get(year);
                if (!entry) continue;
                for (const [index, key, gender, label] of columns) {
                    const cell = row.cells[index];
                    const expected = entry[key];
                    if (!cell || cell.querySelector("button") || !Number.isInteger(expected) || expected < 1) continue;
                    const filters = { from: year, to: year };
                    if (gender) filters.gender = gender;
                    cell.replaceChildren(exploreButton(number.format(expected), `Recorded speaker gender · ${label} · ${year}`, filters, expected));
                }
            }
        }
        new MutationObserver(linkRows).observe(table, { childList: true });
        linkRows();
    }

    function shareChart(prefix, analysis, field, label, {
        limit = Infinity, selector = prefix, tableId = null,
        noun = "categories", rank = true, drilldown = null
    } = {}) {
        const select = byId(`${selector}-series`);
        const list = byId(`${prefix}-chart`);
        const message = byId(`${prefix}-chart-message`);
        const valid = summary => summary && count(summary.total) &&
            Array.isArray(summary[field]) && summary[field].every(e =>
                e && typeof label(e) === "string" && count(e.lectures) &&
                e.lectures <= summary.total && (summary.total === 0
                    ? e.share === null
                    : Number.isFinite(e.share) && e.share >= 0 && e.share <= 1));
        if (!analysis || !valid(analysis.overall) || !Array.isArray(analysis.perSeries) ||
            !analysis.perSeries.every(e => valid(e) && typeof e.seriesId === "string")) {
            throw new Error(`Invalid ${prefix} chart data.`);
        }
        const summaries = new Map([["all", analysis.overall],
            ...analysis.perSeries.map(e => [`series:${e.seriesId}`, e])]);

        function render() {
            const summary = summaries.get(select.value);
            if (!summary) return;
            // Sorting and limiting are display operations only. Keep all data in the table.
            const available = summary[field].filter(e => limit === Infinity || e.lectures > 0);
            const entries = [...available];
            if (rank) entries.sort((a, b) =>
                b.lectures - a.lectures || label(a).localeCompare(label(b), "en"));
            const displayed = entries.slice(0, limit);
            const rows = document.createDocumentFragment();
            for (const entry of summary.total ? displayed : []) {
                const row = document.createElement("li");
                const name = document.createElement("span");
                name.className = "share-label";
                name.textContent = label(entry);
                const value = document.createElement("span");
                value.className = "share-value";
                value.textContent = `${number.format(entry.lectures)} · ${percentage.format(entry.share)}`;
                const track = document.createElement("span");
                track.className = "share-track";
                track.setAttribute("aria-hidden", "true");
                const bar = document.createElement("span");
                bar.className = "share-bar";
                if (prefix === "geography") bar.dataset.connection = entry.type;
                bar.style.width = `${entry.share * 100}%`;
                track.append(bar);
                if (drilldown && entry.lectures > 0) {
                    const [key, getValue] = drilldown;
                    const filters = { [key]: getValue(entry) };
                    if (select.value !== "all") filters.series = summary.seriesId;
                    const description = `${label(entry)} · ${select.selectedOptions[0].textContent}`;
                    row.append(exploreButton(label(entry), description, filters, entry.lectures, "share-label", entry.lectureIds), value, track);
                } else {
                    row.append(name, value, track);
                }
                rows.append(row);
            }
            list.replaceChildren(rows);
            message.textContent = summary.total === 0 ? "No lecture records in this selection. Shares are undefined."
                : !displayed.length ? `No recorded ${noun} in this selection.`
                : limit !== Infinity ? `Showing ${number.format(displayed.length)} of ${number.format(available.length)} recorded ${noun}. The data table contains the full distribution.` : "";
        }
        select.addEventListener("change", render);
        render();
        byId(`${prefix}-visualization`).hidden = false;
        if (tableId) byId(tableId).closest("details").open = false;
    }

    function linkQualityGroups(prefix, analysis, key, ids) {
        const select = byId(`${prefix}-series`);
        const summaries = new Map([["all", analysis.overall],
            ...analysis.perSeries.map(e => [`series:${e.seriesId}`, e])]);
        function render() {
            const summary = summaries.get(select.value);
            if (!summary) return;
            for (const group of summary.selectionGroups ?? []) {
                const node = byId(ids[group.id]);
                if (!node || node.querySelector("button") || group.lectures < 1 ||
                    !Array.isArray(group.lectureIds) || node.textContent.trim() !== number.format(group.lectures)) continue;
                const filters = { [key]: group.id };
                if (select.value !== "all") filters.series = summary.seriesId;
                const description = `${group.label} · ${select.selectedOptions[0].textContent}`;
                node.replaceChildren(exploreButton(number.format(group.lectures), description, filters,
                    group.lectures, "", group.lectureIds));
            }
        }
        const observer = new MutationObserver(render);
        for (const id of Object.values(ids)) observer.observe(byId(id), { childList: true, characterData: true, subtree: true });
        select.addEventListener("change", () => {
            // Remove stale buttons before the observer links the newly rendered counts.
            for (const id of Object.values(ids)) {
                const node = byId(id);
                if (node.querySelector("button")) node.textContent = node.textContent;
            }
            render();
        });
        render();
    }

    // Coverage uses a genuine partition of the corpus, not the overlapping connection shares.
    function geographyCoverage(analysis) {
        const select = byId("geography-series");
        const chart = byId("geo-donut");
        const legend = byId("geo-donut-legend");
        const summaries = new Map([["all", analysis.overall], ...analysis.perSeries.map(e => [`series:${e.seriesId}`, e])]);
        function render() {
            const summary = summaries.get(select.value);
            if (!summary || !count(summary.total) || !count(summary.withoutKnownConnection) || summary.withoutKnownConnection > summary.total) return;
            const total = summary.total;
            const unknown = summary.withoutKnownConnection;
            const known = total - unknown;
            const title = svg("title", { id: "geo-donut-title" }, "Coverage of geographical connections");
            const desc = svg("desc", { id: "geo-donut-desc" }, total ? `${known} of ${total} lecture records with at least one known connection; ${unknown} without a known connection.` : "No lecture records in this selection; shares undefined.");
            chart.replaceChildren(title, desc);
            legend.replaceChildren();
            byId("geo-coverage-table").replaceChildren();
            const radius = 75, circumference = 2 * Math.PI * radius;
            if (total) {
                chart.append(svg("circle", { cx: 140, cy: 110, r: radius, class: "donut-unknown", fill: "none", "stroke-width": 34 }));
                if (known) chart.append(svg("circle", { cx: 140, cy: 110, r: radius, class: "donut-known", fill: "none", "stroke-width": 34,
                    "stroke-dasharray": `${circumference * known / total} ${circumference}`, transform: "rotate(-90 140 110)" }));
            } else chart.append(svg("circle", { cx: 140, cy: 110, r: radius, class: "donut-empty", fill: "none", "stroke-width": 34 }));
            for (const [selector,label,value] of [[".donut-known","At least one known connection",known],[".donut-unknown","No known connection",unknown]]) {
                chart.querySelector(selector)?.append(svg("title", {}, `${label}: ${number.format(value)} (${total ? percentage.format(value/total) : "–"})`));
            }
            chart.append(svg("text", { x: 140, y: 108, "text-anchor": "middle", class: "donut-total" }, number.format(total)),
                svg("text", { x: 140, y: 130, "text-anchor": "middle", class: "donut-caption" }, "lecture records"));
            for (const [key, label, value] of [["known", "At least one known connection", known], ["unknown", "No known connection", unknown]]) {
                const row = document.createElement("li");
                const swatch = document.createElement("span"); swatch.className = `donut-swatch ${key}`; swatch.setAttribute("aria-hidden", "true");
                const text = document.createElement("span"); text.textContent = `${label}: ${number.format(value)} · ${total ? percentage.format(value / total) : "–"}`;
                row.append(swatch, text); legend.append(row);
                const tableRow = document.createElement("tr");
                const heading = document.createElement("th"); heading.scope = "row"; heading.textContent = label;
                const absolute = document.createElement("td"); absolute.textContent = number.format(value);
                const relative = document.createElement("td"); relative.textContent = total ? percentage.format(value / total) : "–";
                tableRow.append(heading, absolute, relative); byId("geo-coverage-table").append(tableRow);

            }
        }
        select.addEventListener("change", render); render(); byId("geography-coverage").hidden = false;
    }

    // Deterministic collision-free circle packing; a common scale preserves area ratios.
    function packTopics(entries) {
        const circles = [];
        for (const entry of entries) {
            const r = Math.sqrt(entry.lectures);
            let best = null;
            if (!circles.length) best = { x: 0, y: 0 };
            else {
                // Evaluate tangencies around placed circles. A small proportional gap keeps circles separate.
                for (const other of circles) {
                    const distance = r + other.r + 0.8;
                    for (let a = 0; a < 96; a++) {
                        const angle = a * 2 * Math.PI / 96;
                        const x = other.x + distance * Math.cos(angle), y = other.y + distance * Math.sin(angle);
                        if (circles.some(c => Math.hypot(x-c.x, y-c.y) < c.r + r + 0.75)) continue;
                        const score = Math.hypot(x / 1.35, y);
                        if (!best || score < best.score) best = { x, y, score };
                    }
                }
                if (!best) best = { x: Math.max(...circles.map(c => c.x + c.r)) + r + 0.8, y: 0 };
            }
            circles.push({ ...entry, x: best.x, y: best.y, r });
        }
        if (!circles.length) return [];
        const left = Math.min(...circles.map(c => c.x-c.r)), right = Math.max(...circles.map(c => c.x+c.r));
        const top = Math.min(...circles.map(c => c.y-c.r)), bottom = Math.max(...circles.map(c => c.y+c.r));
        const scale = Math.min(524/(right-left), 352/(bottom-top));
        return circles.map(c => ({ ...c, x: 280 + (c.x-(left+right)/2)*scale, y: 195 + (c.y-(top+bottom)/2)*scale, r: c.r*scale }));
    }

    function topicBubbles(analysis) {
        const select = byId("topic-series"), chart = byId("topic-bubbles");
        const summaryNode = byId("topic-bubble-summary");
        const summaries = new Map([["all", analysis.overall], ...analysis.perSeries.map(e => [`series:${e.seriesId}`, e])]);
        const bubbleButton = byId("topic-view-bubbles"), barButton = byId("topic-view-bars");
        function mode(bubbles) {
            bubbleButton.setAttribute("aria-pressed", String(bubbles)); barButton.setAttribute("aria-pressed", String(!bubbles));
            byId("topic-bubble-panel").hidden = !bubbles; byId("topic-bar-panel").hidden = bubbles;
        }
        bubbleButton.addEventListener("click", () => mode(true)); barButton.addEventListener("click", () => mode(false));
        function render() {
            const summary = summaries.get(select.value);
            if (!summary) return;
            const entries = [...summary.topics].filter(e => count(e.lectures) && e.lectures > 0)
                .sort((a,b) => b.lectures-a.lectures || a.topic.localeCompare(b.topic,"en")).slice(0,10);
            chart.replaceChildren();
            const defaultText = entries.length ? `Showing ${entries.length} of ${number.format(summary.topics.length)} topics. Sizes are relative within this selection; the table gives exact values.` : "No recorded topics in this selection.";
            summaryNode.textContent = defaultText;
            const context = document.createElement("canvas").getContext("2d");
            for (const c of packTopics(entries)) {
                const description = `${c.topic}: ${number.format(c.lectures)} lecture records (${percentage.format(c.share)} of ${number.format(summary.total)})`;
                const group = svg("g", { class: "topic-bubble", role: "button", tabindex: 0, "aria-label": `Explore ${description}` });
                group.append(svg("title", {}, description), svg("circle", { cx: c.x, cy: c.y, r: c.r }));
                // Keep labels within the circle; full labels remain available by focus, tooltip and table.
                // Measure labels in the browser, preserving word boundaries wherever possible.
                let layout = null;
                if (c.r >= 17 && context) {
                    const maxFont = Math.min(15, Math.floor(c.r / 3));
                    for (let fontSize = maxFont; fontSize >= 9 && !layout; fontSize--) {
                        context.font = `600 ${fontSize}px system-ui, sans-serif`;
                        const width = c.r * 1.64;
                        const lines = [];
                        let line = "", valid = true;
                        for (const word of c.topic.split(/\s+/)) {
                            if (context.measureText(word).width > width) { valid = false; break; }
                            const joined = line ? `${line} ${word}` : word;
                            if (context.measureText(joined).width > width) { lines.push(line); line = word; }
                            else line = joined;
                        }
                        if (line) lines.push(line);
                        const lineHeight = fontSize * 1.15;
                        if (!valid || lines.length > 3 || lines.length * lineHeight > c.r * 1.15) continue;
                        const showCount = c.r >= 32 && (lines.length + 1) * lineHeight <= c.r * 1.35;
                        layout = { fontSize, lines, lineHeight, showCount };
                    }
                    if (!layout && c.r >= 24) {
                        const fontSize = 10;
                        context.font = `600 ${fontSize}px system-ui, sans-serif`;
                        let shortened = c.topic;
                        while (shortened && context.measureText(shortened + "…").width > c.r * 1.55) shortened = shortened.slice(0,-1);
                        layout = { fontSize, lines: [shortened + "…"], lineHeight: 12, showCount: c.r >= 32 };
                    }
                }
                if (layout) {
                    const {fontSize, lines, lineHeight, showCount} = layout;
                    const y = c.y - (lines.length - 1 + Number(showCount)) * lineHeight / 2 + fontSize * .32;
                    const label = svg("text", { x:c.x, y, "font-size":fontSize, "text-anchor":"middle", class:"bubble-label" });
                    for (const [i,line] of lines.entries()) label.append(svg("tspan", { x:c.x, dy:i ? lineHeight : 0 },line));
                    group.append(label);
                    if (showCount) group.append(svg("text", { x:c.x, y:y+lines.length*lineHeight, "font-size":Math.max(9,fontSize-2), "text-anchor":"middle", class:"bubble-value" }, number.format(c.lectures)));
                }
                const open = () => {
                    const filters = { topic: c.topic };
                    if (select.value !== "all") filters.series = summary.seriesId;
                    document.dispatchEvent(new CustomEvent("lecture:explore", { detail: { label: `${c.topic} · ${select.selectedOptions[0].textContent}`, filters, expected: c.lectures, lectureIds: c.lectureIds } }));
                };
                group.addEventListener("click", open);
                group.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
                for (const event of ["focus", "pointerenter"]) group.addEventListener(event, () => { summaryNode.textContent = description; });
                for (const event of ["blur", "pointerleave"]) group.addEventListener(event, () => { summaryNode.textContent = defaultText; });
                chart.append(group);
            }
        }
        select.addEventListener("change", render); render(); mode(true);
        // Every topic remains accessible in the paginated, searchable data table.
        const table = byId("topic-table");
        function linkRows() {
            const summary = summaries.get(select.value);
            if (!summary) return;
            const topics = new Map(summary.topics.map(e => [e.topic,e]));
            for (const row of table.rows) {
                const cell = row.querySelector("th");
                if (!cell || cell.querySelector("button")) continue;
                const entry = topics.get(cell.textContent);
                if (!entry || !entry.lectures) continue;
                const filters = { topic: entry.topic };
                if (select.value !== "all") filters.series = summary.seriesId;
                cell.replaceChildren(exploreButton(entry.topic, `${entry.topic} · ${select.selectedOptions[0].textContent}`, filters, entry.lectures, "", entry.lectureIds));
            }
        }
        new MutationObserver(linkRows).observe(table,{childList:true}); linkRows();
    }

    async function init() {
        try {
            const data = await window.lectureData.loadAnalyses();
            // Independent chart failures must not suppress other visualizations.
            const tasks = [
                () => linkAnnualChart("delivery", data.lecturesPerYear),
                () => linkAnnualChart("audience", data.audiencePerYear),
                () => linkGenderTable(data.genderPerYear),
                () => speakerChart(data.speakerAnalysis?.lecturesPerSpeakerDistribution),
                () => genderChart(data.genderPerYear),
                () => shareChart("institution", data.institutionTypeAnalysis, "types", e => institutionLabels.get(e.type), { tableId: "institution-type-table", drilldown: ["institution-type", e => e.type] }),
                () => shareChart("discipline", data.disciplineAnalysis, "disciplines", e => e.label || e.id, { limit: 10, tableId: "discipline-table", noun: "disciplines", drilldown: ["discipline", e => e.id] }),
                () => shareChart("geography", data.geographicalAnalysis, "connections", e => geographyLabels.get(e.type), { tableId: "geography-table", rank: false, drilldown: ["geo-connection", e => e.type] }),
                () => shareChart("topic-area", data.topicAnalysis, "topicAreas", e => e.label, { selector: "topic", tableId: "topic-area-table", rank: false, drilldown: ["topic-area", e => e.id] }),
                () => geographyCoverage(data.geographicalAnalysis),
                () => topicBubbles(data.topicAnalysis),
                () => linkQualityGroups("geography", data.geographicalAnalysis, "geo-quality", {
                    withoutHostCity: "geography-no-host", withoutAffiliationId: "geography-no-id",
                    unresolvedAffiliation: "geography-unresolved", incompleteAffiliationGeography: "geography-incomplete",
                    withoutKnownConnection: "geography-no-known", multipleConnectionTypes: "geography-multiple" }),
                () => linkQualityGroups("topic", data.topicAnalysis, "topic-quality", {
                    withoutTopics: "topic-without", withoutTopicArea: "topic-no-area", multipleTopicAreas: "topic-multiple" }),
                () => shareChart("topic-top", data.topicAnalysis, "topics", e => e.topic, { selector: "topic", limit: 10, noun: "topics", drilldown: ["topic", e => e.topic] })
            ];
            for (const task of tasks) {
                try { task(); } catch (error) { console.error("Unable to render chart.", error); }
            }
        } catch (error) {
            // Tables and other existing analyses remain available via app.js.
            console.error("Unable to load analysis charts.", error);
        }
    }
    init();
})();

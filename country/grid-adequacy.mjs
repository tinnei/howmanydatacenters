const number = new Intl.NumberFormat('en', { maximumFractionDigits: 3 });
const signed = new Intl.NumberFormat('en', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });

export async function loadGridAdequacy(iso, fetchData = fetch) {
  const response = await fetchData('/data/grid-adequacy.json');
  if (!response.ok) throw new Error('Grid adequacy dataset unavailable');
  const dataset = await response.json();
  if (dataset.schemaVersion !== 1) throw new Error('Unsupported grid adequacy dataset');
  return Object.hasOwn(dataset.countries, iso) ? dataset.countries[iso] : null;
}

export function estimateDependableCapacityMw(peak) {
  const demand = peak.demandCases.find(row => row.label === peak.referenceDemandCase);
  const estimate = peak.dependableCapacity;
  const percent = demand?.marginPctBySupplyCase[estimate?.supplyCase];
  if (!Number.isFinite(percent) || percent === 0 || !Number.isFinite(estimate?.peakDayMarginMw)) return null;
  return estimate.peakDayMarginMw * (1 + 100 / percent);
}

function append(parent, tag, text) {
  const element = parent.ownerDocument.createElement(tag);
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

function source(parent, profile, key) {
  const {label, url} = profile.sources[key];
  append(append(parent, 'p'), 'a', label).href = url;
}

function table(parent, caption, headings, rows) {
  const grid = append(parent, 'table');
  append(grid, 'caption', caption);
  const head = append(append(grid, 'thead'), 'tr');
  for (const label of headings) append(head, 'th', label).scope = 'col';
  const body = append(grid, 'tbody');
  for (const [label, ...values] of rows) {
    const row = append(body, 'tr');
    append(row, 'th', label).scope = 'row';
    for (const value of values) append(row, 'td', value);
  }
}

function renderPeak(root, profile) {
  const peak = profile.peak;
  append(root, 'h3', 'Peak power and dependable supply');
  append(root, 'p', `${number.format(peak.observed.mw)} MW observed on ${peak.observed.date}. ${number.format(peak.forecastMw)} MW median peak forecast for ${peak.period} (data frozen ${peak.dataFreeze}).`);
  const capacity = estimateDependableCapacityMw(peak);
  if (capacity !== null) {
    const gw = (capacity / 1000).toFixed(peak.dependableCapacity.precisionGw);
    append(root, 'p', `About ${gw} GW of de-rated resources on the forecast peak day, inferred from the published margin and rounded percentage. De-rating adjusts capacity for expected availability. ${peak.dependableCapacity.basis}`);
  }

  const label = append(root, 'label', 'Peak demand scenario ');
  const select = append(label, 'select');
  for (const row of peak.demandCases) {
    const option = append(select, 'option', row.label);
    option.selected = row.label === peak.referenceDemandCase;
  }
  const output = append(root, 'div');
  output.setAttribute('aria-live', 'polite');
  const scale = Math.max(1, ...peak.demandCases.flatMap(row => Object.values(row.marginPctBySupplyCase).map(Math.abs)));

  function update() {
    output.replaceChildren();
    const demand = peak.demandCases[select.selectedIndex];
    for (const supply of peak.supplyCases) {
      const margin = demand.marginPctBySupplyCase[supply.id];
      const row = append(output, 'div');
      row.className = 'adequacy-scenario';
      append(row, 'strong', supply.label);
      append(row, 'p', Number.isFinite(margin) ? `${signed.format(margin)}% of demand plus reserve` : 'Margin unavailable');
      if (Number.isFinite(margin)) {
        const track = append(row, 'div');
        track.className = 'adequacy-track';
        track.setAttribute('aria-hidden', 'true');
        const fill = append(track, 'span');
        fill.style.width = `${50 * Math.abs(margin) / scale}%`;
        fill.style[margin < 0 ? 'right' : 'left'] = '50%';
      }
      if (demand.label === peak.referenceDemandCase) {
        append(row, 'p', `${signed.format(supply.minimumMarginMw)} MW minimum margin · ${number.format(supply.winterLoleHours)} modeled hours of insufficient supply over the winter (LOLE)`);
      }
    }
  }
  select.addEventListener('change', update);
  update();
  append(root, 'p', 'The chart compares de-rated resources with forecast demand plus operating reserve. Bars to the left of zero show a shortfall in the modeled scenario. A positive national margin cannot establish whether a site can connect.');
  source(root, profile, peak.source);
}

export function renderGridAdequacy(root, profile) {
  root.replaceChildren();
  append(root, 'p', `${profile.jurisdiction} · Sources reviewed ${profile.reviewedOn}`);
  renderPeak(root, profile);

  const loads = profile.loadProjection;
  append(root, 'h3', 'Projected data centre demand');
  table(root, `${loads.label} (${loads.unit})`, ['Year', 'Low', 'Median', 'High'],
    loads.rows.map(row => [row.year, ...[row.low, row.median, row.high].map(value => number.format(value))]));
  append(root, 'p', loads.basis);
  source(root, profile, loads.source);

  append(root, 'h3', 'Annual renewable generation and storage');
  const renewables = profile.renewables;
  append(root, 'p', `Renewables supplied ${number.format(renewables.gridMixPct)}% of the ${renewables.year} electricity mix. Annual TWh and annual mix shares describe energy over time. Peak MW measures power at a given moment.`);
  source(root, profile, renewables.source);
  if (renewables.generation) {
    const generation = renewables.generation;
    append(root, 'p', `CSO recorded ${number.format(generation.windTwh)} TWh of wind generation and ${number.format(generation.gridScaleSolarTwh)} TWh from grid-scale solar in ${renewables.year}.`);
    source(root, profile, generation.source);
  }
  const storage = profile.storage;
  table(root, 'Storage portfolio', ['Year', 'Power (MW)', 'Energy (MWh)'],
    storage.rows.map(row => [row.year, number.format(row.mw), number.format(row.mwh)]));
  append(root, 'p', storage.basis);
  source(root, profile, storage.source);
  append(root, 'p', `The winter outlook includes ${storage.winterAddition.mw} MW of new batteries delivered through the Capacity Market.`);
  source(root, profile, storage.winterAddition.source);

  append(root, 'h3', 'Local connection availability');
  for (const region of profile.network) {
    append(root, 'h4', region.title);
    append(root, 'p', region.detail);
    source(root, profile, region.source);
  }
  append(root, 'p', 'The map’s plant locations and capacities come from a historical inventory. They do not establish operating capacity today or which sites receive power from a plant.');
}

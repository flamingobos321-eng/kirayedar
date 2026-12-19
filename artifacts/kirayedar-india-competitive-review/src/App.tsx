import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, ChevronDown, Command, FileText, Menu, X } from 'lucide-react';
import report from './data/report-data.json';

type ReportData = typeof report;
const data = report as ReportData;
const CitationNavigation = createContext<(sourceId: string) => void>(() => {});

const pageTitles = [
  'At a glance',
  'India competitor landscape',
  'Feature matrix',
  'Positioning map',
  'Global references',
  'Whitespace & Kano',
  'Action plan',
  'Methodology & sources',
  'Source register · continued',
];

const pageKickers = [
  '01 / Decision brief',
  '02 / Direct competitors',
  '03 / Product coverage',
  '04 / Market shape',
  '05 / Zoho guide · nine references',
  '06 / Opportunity & priority',
  '07 / Recommended sequence',
  '08 / Evidence notes',
  '09 / Evidence register',
];

function sourceIdRefs(value: string): string[] {
  const ranges = value.match(/\b(?:P\d+|S\d+)(?:-[PS]?\d+)?\b/g) || [];
  const ids = ranges.flatMap((range) => {
    const match = /^([PS])(\d+)(?:-([PS])?(\d+))?$/.exec(range);
    if (!match) return [];
    const [, startPrefix, startNumber, endPrefix, endNumber] = match;
    if (!endNumber) return [`${startPrefix}${startNumber}`];
    const prefix = endPrefix || startPrefix;
    const start = Number(startNumber);
    const end = Number(endNumber);
    const direction = start <= end ? 1 : -1;
    return Array.from({ length: Math.abs(end - start) + 1 }, (_, index) => `${prefix}${start + index * direction}`);
  });
  return [...new Set(ids)];
}

function Citation({ value }: { value: string }) {
  const navigateToSource = useContext(CitationNavigation);
  const ids = sourceIdRefs(value);
  return (
    <span className="citation">
      {ids.map((id, index) => (
        <span key={`${id}-${index}`}>
          {index > 0 ? ', ' : ''}
          <a href={`#source-${id}`} aria-label={`Jump to source ${id}`} onClick={(event) => { event.preventDefault(); navigateToSource(id); }}>{id}</a>
        </span>
      ))}
    </span>
  );
}

function CiteText({ text }: { text: string }) {
  const parts = text.split(/(\[(?:P\d|S\d+)(?:,\s*(?:P\d|S\d+)|-[SP]\d+)*\])/g);
  return <>{parts.map((part, i) => part.startsWith('[') ? <Citation key={i} value={part} /> : part)}</>;
}

function Label({ children, tone = 'teal' }: { children: ReactNode; tone?: 'teal' | 'amber' | 'muted' }) {
  return <span className={`evidence-label label-${tone}`}>{children}</span>;
}

function SectionHeading({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: ReactNode }) {
  return (
    <div className="section-heading">
      <div className="eyebrow">{eyebrow}</div>
      <h2 className="serif">{title}</h2>
      {intro && <p className="intro">{intro}</p>}
    </div>
  );
}

function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>{children}</div>;
}

function PageContent({ index }: { index: number }) {
  if (index === 0) return <SummaryPage />;
  if (index === 1) return <CompetitorPage />;
  if (index === 2) return <MatrixPage />;
  if (index === 3) return <MapPage />;
  if (index === 4) return <GlobalPage />;
  if (index === 5) return <WhitespacePage />;
  if (index === 6) return <ActionPage />;
  if (index === 7) return <MethodPage />;
  return <SourcesPage />;
}

function SummaryPage() {
  return (
    <div className="summary-content">
      <div className="cover-meta"><span>INDIA MARKET REVIEW</span><span>{data.date}</span></div>
      <div className="cover-rule" />
      <div className="cover-title-block">
        <div className="eyebrow">A focused comparison for small Indian landlords</div>
        <h1 className="serif">A better month-end<br /><em>starts with a better record.</em></h1>
        <p className="cover-subtitle">{data.title}</p>
      </div>
      <div className="summary-grid">
        <div className="summary-main">
          <SectionHeading eyebrow="The readout" title="Keep the notebook. Improve the close." />
          <p className="body-copy">{data.executiveSummary}</p>
          <div className="position-statement">
            <span className="eyebrow">Product position</span>
            <p>{data.positioning}</p>
          </div>
        </div>
        <aside className="summary-aside">
          <div className="aside-index mono">01—03</div>
          <div className="aside-note"><span className="note-mark">01</span><p>Build a rent bill and shareable receipt—without processing payments.</p></div>
          <div className="aside-note"><span className="note-mark">02</span><p>Make UPI, bank and cash references explicit in the ledger.</p></div>
          <div className="aside-note"><span className="note-mark">03</span><p>Keep documents private; remove unnecessary identity prompts.</p></div>
        </aside>
      </div>
      <div className="summary-bottom">
        <div><Label>Inspected app facts</Label><p>Tenant, rent, expense, reminder and document records are already connected in one owner-led workspace. <Citation value="[P1]" /></p></div>
        <div><Label tone="amber">Owner-provided decision</Label><p>India-first, landlord-owned recordkeeping; not a tenant portal or rent-collection platform. <Citation value="[P2]" /></p></div>
      </div>
      <div className="price-note">
        <strong>Pricing needs a like-for-like test.</strong>
        <span>{data.pricingAnalysis}</span>
      </div>
    </div>
  );
}

function CompetitorPage() {
  return (
    <>
      <SectionHeading eyebrow="Direct comparison · India-facing" title="Different products, different jobs." intro={<>Six public-facing products sit around the landlord notebook. Price and feature statements below reflect reviewed public pages; they are not hands-on tests.</>} />
      <div className="legend-strip">
        <Label>Vendor claim</Label><span>Public product page or pricing statement</span>
        <Label tone="amber">Inspected app fact</Label><span>My Kirayedar source inspection</span>
        <Label tone="muted">Owner decision</Label><span>Product scope or pricing memory</span>
      </div>
      <div className="competitor-list">
        {data.directCompetitors.filter((item) => item.id !== 'mk').map((item, i) => (
          <article className="competitor-row" key={item.id}>
            <div className="competitor-number mono">{String(i + 1).padStart(2, '0')}</div>
            <div className="competitor-name"><h3>{item.name}</h3><p>{item.segment}</p></div>
            <div className="competitor-detail">
              <div className="detail-line"><Label>Vendor claim</Label><p>{item.strength}</p></div>
              <div className="detail-line"><Label tone="amber">Price / evidence</Label><p>{item.price}</p></div>
              <div className="detail-line"><Label tone="muted">Trade-off / gap</Label><p>{item.tradeoff}</p></div>
              <Citation value={item.source} />
            </div>
          </article>
        ))}
      </div>
      <div className="callout-inline"><strong>My Kirayedar</strong><p>{data.directCompetitors.find((item) => item.id === 'mk')?.strength} The inspected app does not have a monthly PDF bill/receipt, tenant portal or online rent collection. <Citation value="[P1, P2]" /></p></div>
    </>
  );
}

function MatrixPage() {
  const keys = data.competitorKeys;
  return (
    <>
      <SectionHeading eyebrow="Coverage comparison · public evidence" title="The notebook is strong on the record." intro={<>The matrix separates confirmed presence from partial workflows and gaps in public evidence. “?” is not evidence of absence.</>} />
      <div className="matrix-legend">{Object.entries(data.featureLegend).map(([key, label]) => <span key={key}><b className={`matrix-mark mark-${key}`}>{key}</b>{label}</span>)}</div>
      <TableWrap label="Competitor feature matrix">
        <table className="matrix-table">
          <thead><tr><th scope="col">Feature / scope fit</th><th scope="col">Wt.</th>{keys.map((key) => <th scope="col" key={key.id}>{key.label}</th>)}</tr></thead>
          <tbody>{data.featureRows.map((row, index) => (
            <tr key={row.feature} className={index > 5 ? 'out-of-scope-row' : ''}>
              <th scope="row"><span>{row.feature}</span><small>{row.weightNote}</small></th>
              <td className="weight mono">{row.weight}</td>
              {keys.map((key) => <td key={key.id}><span className={`matrix-mark mark-${row.values[key.id as keyof typeof row.values]}`}>{row.values[key.id as keyof typeof row.values]}</span></td>)}
            </tr>
          ))}</tbody>
        </table>
      </TableWrap>
      <div className="matrix-foot"><span>Weights 1–5 are fit to the owner’s stated scope, not measured demand. <Citation value="[P2]" /></span><span>Evidence coverage: public pages + inspected app <Citation value="[P1, S1-S8]" /></span></div>
    </>
  );
}

function MapPage() {
  const map = data.positionMap;
  return (
    <>
      <SectionHeading eyebrow="Analyst estimate · based on public descriptions" title="The opening is the lower-left corner." intro={map.notes} />
      <div className="map-layout">
        <div className="position-map" role="img" aria-label="Positioning map comparing landlord independence with workflow breadth">
          <div className="map-y-title">{map.yAxis}</div>
          <div className="map-plot">
            <div className="plot-quadrant q1">Independent<br />landlord</div><div className="plot-quadrant q2">Operator breadth</div>
            <div className="plot-gridline horizontal" /><div className="plot-gridline vertical" />
            {map.points.map((point) => <div key={point.name} className={`map-point ${point.name === 'My Kirayedar' ? 'map-point-focus' : ''}`} style={{ left: `${point.x * 100}%`, bottom: `${point.y * 100}%` }} title={`${point.name} ${point.source}`}><span className="point-dot" /><span className="point-name">{point.name}</span></div>)}
          </div>
          <div className="map-x-title">{map.xAxis}</div>
        </div>
        <div className="map-notes">
          <div className="map-note-focus"><span className="eyebrow">A niche to test, not declare</span><p>My Kirayedar sits toward a simpler, independent-landlord workflow. That is a credible direction only if landlords value fewer steps over tenant-facing operations.</p><Citation value="[P1, P2, S1-S8]" /></div>
          <div className="map-note-key"><span className="map-dot-key" /> My Kirayedar <span className="map-dot-key other" /> Other products</div>
          <p className="small-muted">Coordinates only organize the two decision axes; they do not measure product quality. <Citation value="[P1, P2, S1-S8]" /></p>
        </div>
      </div>
      <div className="map-conclusion"><strong>Do not compete on suite breadth.</strong><span>Win the month-end record: accurate partial balances, a clear receipt and owner-controlled sharing.</span></div>
    </>
  );
}

function GlobalPage() {
  return (
    <>
      <SectionHeading eyebrow="Zoho Creator Decode · 2026 list" title="Nine global references. Not nine India rivals." intro={<>Zoho’s guide is a useful reference set for category breadth. These products solve different jobs and geographies; each is treated separately from the India-direct landscape.</>} />
      <div className="zoho-banner"><span className="eyebrow">Guide source</span><p>Rental management software: Top 9 platforms for 2026 <Citation value="[S9]" /></p><a href={data.sources.find((s) => s.id === 'S9')?.url} target="_blank" rel="noreferrer">Open Zoho article <ArrowUpRight size={14} /></a></div>
      <div className="global-list">
        {data.globalBenchmarks.map((item, i) => (
          <article className="global-row" key={item.name}>
            <span className="global-num mono">{String(i + 1).padStart(2, '0')}</span>
            <div className="global-main"><h3>{item.name}</h3><p>{item.category}</p><div className="global-fit"><span className="eyebrow">India fit</span><span>{item.indiaFit}</span></div></div>
            <div className="global-price"><span className="eyebrow">Price reference</span><p>{item.price}</p><Citation value={item.source} /></div>
          </article>
        ))}
      </div>
      <p className="small-muted endnote">Prices are shown as reported in reviewed sources and may vary by plan, currency, minimums and terms. <Citation value="[S9-S17]" /></p>
    </>
  );
}

function WhitespacePage() {
  return (
    <>
      <SectionHeading eyebrow="Product opportunity" title="Whitespace is restraint, plus a better close." intro="Three choices can make the notebook more useful without turning it into an operations suite." />
      <div className="whitespace-list">
        {data.whiteSpace.map((item, i) => <article key={item.title} className="whitespace-row"><div className="whitespace-no mono">0{i + 1}</div><div><h3 className="serif">{item.title}</h3><p>{item.detail}</p></div></article>)}
      </div>
      <div className="kano-heading"><span className="eyebrow">Prioritize by user value</span><h3 className="serif">A Kano-shaped roadmap</h3></div>
      <div className="kano-table">
        {data.kano.map((item, index) => <div className="kano-row" key={item.type}><div className={`kano-type kano-${index}`}><span>{String(index + 1).padStart(2, '0')}</span><b>{item.type}</b></div><div className="kano-items"><p>{item.items}</p><small>{item.status}</small></div></div>)}
      </div>
    </>
  );
}

function ActionPage() {
  return (
    <>
      <SectionHeading eyebrow="Recommended sequence" title="Prove the path. Then make it shareable." intro="A narrow sequence keeps the product dependable while testing the most concrete gap." />
      <div className="action-timeline">
        {data.actionPlan.map((item, i) => <article className="action-step" key={item.when}>
          <div className="action-index"><span className="mono">0{i + 1}</span><div className="timeline-line" /></div>
          <div className="action-content"><div className="action-when">{item.when}</div><h3 className="serif">{item.action}</h3><div className="measure"><span className="eyebrow">Measure</span><p>{item.measure}</p></div><Citation value={item.source} /></div>
        </article>)}
      </div>
      <div className="questions-block"><div className="eyebrow">Questions for landlord validation</div><ol>{data.validationQuestions.map((question, i) => <li key={question}><span className="mono">{String(i + 1).padStart(2, '0')}</span>{question}</li>)}</ol></div>
      <div className="scope-guard"><strong>Keep the boundary clear.</strong><span>Recordkeeping and manual sharing only. No online rent collection, autopay, tenant verification or automatic capacity charges. <Citation value="[P1, P2]" /></span></div>
    </>
  );
}

function MethodPage() {
  return (
    <>
      <SectionHeading eyebrow="How to read this report" title="Evidence is not the same as certainty." intro="The comparison is deliberately bounded by the sources reviewed and the product scope supplied." />
      <div className="method-list">{data.methodology.map((item, i) => <div className="method-row" key={item}><span className="mono">{String(i + 1).padStart(2, '0')}</span><p>{item}</p></div>)}</div>
      <div className="evidence-key">
        <h3 className="serif">Evidence labels</h3>
        <div><Label>Vendor claim</Label><p>Marketing-page feature and plan statements captured on the report date; not hands-on verified.</p></div>
        <div><Label tone="amber">Inspected app facts</Label><p>Behavior visible in My Kirayedar source; not a signed-device test.</p></div>
        <div><Label tone="muted">Owner-provided decisions</Label><p>Scope and pricing choices from project context; not live store metadata verification.</p></div>
      </div>
      <div className="source-register-title"><span className="eyebrow">Source register · 1 of 2</span><h3 className="serif">Product & India market</h3></div>
      <SourceEntries ids={['P1', 'P2', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7']} />
    </>
  );
}

function SourceEntries({ ids }: { ids: string[] }) {
  const sources = data.sources.filter((source) => ids.includes(source.id));
  return <div className="sources-list">{sources.map((source) => <article key={source.id} id={`source-${source.id}`} className="source-entry">
    <span className="source-id mono">{source.id}</span><div className="source-copy"><strong>{source.name}</strong>{source.note && <p>{source.note}</p>}
      {source.url.startsWith('http') ? <a href={source.url} target="_blank" rel="noreferrer" className="source-url">{source.url}<ArrowUpRight size={13} /></a> : <span className="source-context">{source.url}</span>}
    </div>
  </article>)}</div>;
}

function SourcesPage() {
  return (
    <>
      <SectionHeading eyebrow="Evidence register · continued" title="Global reference & pricing sources." intro="External vendor URLs open in a new tab. Pricing and feature statements should be rechecked before a product or pricing decision." />
      <SourceEntries ids={['S8', 'S9', 'S10', 'S11', 'S12', 'S13', 'S14', 'S15', 'S16', 'S17']} />
      <div className="source-close">
        <div className="closing-mark">MK</div><div><span className="eyebrow">End of report</span><h3 className="serif">A private notebook.<br />A more useful month-end.</h3><p>{data.title} · {data.date}</p></div>
      </div>
    </>
  );
}

function App() {
  const [page, setPage] = useState(0);
  const [navOpen, setNavOpen] = useState(false);
  const [sourceToFocus, setSourceToFocus] = useState<string | null>(null);
  const goToPage = (next: number) => setPage(Math.max(0, Math.min(pageTitles.length - 1, next)));
  const goToSource = (sourceId: string) => {
    setSourceToFocus(sourceId);
    const sourceNumber = Number(sourceId.slice(1));
    const sourcePage = sourceId.startsWith('P') || sourceNumber <= 7 ? 7 : 8;
    goToPage(sourcePage);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); setPage((value) => Math.min(8, value + 1)); }
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); setPage((value) => Math.max(0, value - 1)); }
      if (event.key === 'Home') { event.preventDefault(); setPage(0); }
      if (event.key === 'End') { event.preventDefault(); setPage(8); }
      if (event.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (sourceToFocus) {
      document.getElementById(`source-${sourceToFocus}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setSourceToFocus(null);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [page, sourceToFocus]);

  return (
    <CitationNavigation.Provider value={goToSource}>
    <main className="report-shell">
      <header className="topbar">
        <a className="brand" href="#top" onClick={(event) => { event.preventDefault(); goToPage(0); }} aria-label="My Kirayedar report home"><span className="brand-monogram">MK</span><span>MY KIRAYEDAR <small>MARKET REVIEW</small></span></a>
        <div className="topbar-center"><BookOpen size={15} /><span>India market review</span><span className="topbar-divider">/</span><span className="topbar-current">{pageTitles[page]}</span></div>
        <button className="mobile-menu" onClick={() => setNavOpen(!navOpen)} aria-label={navOpen ? 'Close contents menu' : 'Open contents menu'} aria-expanded={navOpen}>{navOpen ? <X size={19} /> : <Menu size={19} />}</button>
        <div className="topbar-hint"><Command size={13} /> <span>← →</span></div>
      </header>

      <div className={`reader-layout ${navOpen ? 'nav-open' : ''}`}>
        <aside className="contents" aria-label="Report pages">
          <div className="contents-head"><span className="eyebrow">Contents</span><span className="mono">09 PAGES</span></div>
          <nav>
            {pageTitles.map((title, index) => <button key={title} className={`contents-link ${page === index ? 'active' : ''}`} onClick={() => { goToPage(index); setNavOpen(false); }} aria-current={page === index ? 'page' : undefined} data-testid={`page-nav-${index + 1}`}>
              <span className="contents-num mono">{String(index + 1).padStart(2, '0')}</span><span>{title}</span>{page === index && <span className="active-arrow">↗</span>}
            </button>)}
          </nav>
          <div className="contents-foot"><FileText size={14} /><span>Research note<br /><b>India · {data.date}</b></span></div>
        </aside>

        <section className="reader-main" id="top">
          <div className="reader-toolbar"><div className="page-location"><span className="mono">PAGE {String(page + 1).padStart(2, '0')}</span><span className="toolbar-slash">/</span><span>{pageTitles[page]}</span></div><div className="progress-track" aria-label={`Page ${page + 1} of 9`}><span style={{ width: `${((page + 1) / 9) * 100}%` }} /></div></div>
          <article className="paper page-enter" key={page} aria-label={`Page ${page + 1}: ${pageTitles[page]}`}>
            <div className="paper-head"><span>{pageKickers[page]}</span><span>MY KIRAYEDAR <i>·</i> {data.date}</span></div>
            <div className="paper-body"><PageContent index={page} /></div>
            <footer className="paper-foot"><span>CONFIDENTIAL · PRODUCT STRATEGY</span><span>{String(page + 1).padStart(2, '0')} <b>/</b> 09</span></footer>
          </article>
          <div className="page-controls">
            <button className="prev-next" onClick={() => goToPage(page - 1)} disabled={page === 0} aria-label="Previous page"><ArrowLeft size={16} /><span>Previous</span></button>
            <div className="page-dots" aria-label={`Page ${page + 1} of 9`}>{pageTitles.map((title, i) => <button key={title} aria-label={`Go to page ${i + 1}: ${title}`} aria-current={i === page ? 'step' : undefined} className={i === page ? 'selected' : ''} onClick={() => goToPage(i)} />)}</div>
            <button className="prev-next next" onClick={() => goToPage(page + 1)} disabled={page === 8} aria-label="Next page"><span>Next</span><ArrowRight size={16} /></button>
          </div>
          <div className="keyboard-note"><ChevronDown size={13} /> Use arrow keys to move between pages</div>
        </section>
      </div>
      {navOpen && <button className="nav-scrim" aria-label="Close navigation menu" onClick={() => setNavOpen(false)} />}
    </main>
    </CitationNavigation.Provider>
  );
}

export default App;

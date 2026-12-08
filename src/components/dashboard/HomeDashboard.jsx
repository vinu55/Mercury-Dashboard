
import {
  Sparkles,
  Plus,
  FileText,
  Link2,
  X,
  BriefcaseBusiness,
  Clock3,
  Activity,
  Check,
  Search,
  Filter,
  ArrowUpRight,
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  Cell,
} from "recharts";
import AIWorkingOverlay from '../common/AIWorkingOverlay.jsx';

export default function HomeDashboard({
  // AI intake
  intakeQueue,
  intakeFileRef,
  addIntakeFiles,
  isAdmin,
  intakeAnalyzing,
  intakeNoteDraft,
  setIntakeNoteDraft,
  intakeLinkDraft,
  setIntakeLinkDraft,
  addIntakeLink,
  addIntakeNote,
  removeIntakeItem,
  intakeAnalysisError,
  intakeRetryAvailable,
  analyzeIntakeQueue,

  // Statistics and charts
  rows,
  areaFilter,
  setAreaFilter,
  chartData,
  handleChartClick,
  projectActivityTotal,
  activityGradient,
  projectActivityData,
  calendarEvents,
  setActiveDashboardSection,
  openDivisionEnquiry,
  HomeCalendarWidget,

  // Enquiry table
  filtered,
  query,
  setQuery,
  statusFilter,
  setStatusFilter,
  areas,
  MARINE_PHASES,
  homeStageLabel,
  marineWorkflowProjects,
  areaColor,
  loadingRows,
}) {
  return (
    <>
      <AIWorkingOverlay open={intakeAnalyzing} title="Analyzing enquiry sources" description="AI is reviewing the uploaded files, notes, and links to prepare the intake report." note="Your original files are saved with this enquiry." />
      <section className="panel home-intake-card">
        <div className="home-intake-heading">
          <div className="home-intake-title">
            <span className="home-intake-icon">
              <Sparkles size={17} />
            </span>
            <div>
              <h2>AI Document &amp; Text Intake</h2>
              <p>
                AI reads the files, extracts enquiry details, and drafts an
                intake report.
              </p>
            </div>
          </div>
          <span className="home-intake-count">
            {intakeQueue.length} queued
          </span>
        </div>

        <div className="home-intake-prompt-wrap">
          <div className="home-intake-prompt-bar">
            <span className="home-intake-prompt-icon" aria-hidden="true"><Sparkles size={17}/></span>
            <input
              className="home-intake-prompt-input"
              type="text"
              value={intakeNoteDraft}
              onChange={(event) => setIntakeNoteDraft(event.target.value)}
              placeholder="Paste an email, requisition note, or enquiry detail..."
              aria-label="Paste an email, requisition note, or enquiry detail"
              disabled={!isAdmin || intakeAnalyzing}
              onKeyDown={(event) => { if (event.key === 'Enter' && intakeNoteDraft.trim()) { event.preventDefault(); addIntakeNote(); } }}
            />
            <input
              ref={intakeFileRef}
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
              hidden
              onChange={(event) => { addIntakeFiles(event.target.files); event.target.value = ''; }}
            />
            <button className="home-intake-bar-button add-file" type="button" disabled={!isAdmin || intakeAnalyzing} onClick={() => intakeFileRef.current?.click()}><Plus size={15}/>Add File</button>
            <button className="home-intake-bar-button add-note" type="button" disabled={!isAdmin || intakeAnalyzing || !intakeNoteDraft.trim()} onClick={addIntakeNote}><FileText size={14}/>Add Note</button>
            <button className="home-intake-analyze" type="button" disabled={!isAdmin || intakeQueue.length === 0 || intakeAnalyzing} onClick={analyzeIntakeQueue}>
              {intakeAnalyzing ? <><span className="spinner small"/>Analyzing…</> : <><Sparkles size={15}/>Analyze ({intakeQueue.length} {intakeQueue.length === 1 ? 'item' : 'items'})</>}
            </button>
          </div>
          <div className="home-intake-link-row">
            <Link2 size={15} aria-hidden="true" />
            <input type="url" value={intakeLinkDraft} onChange={(event) => setIntakeLinkDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && intakeLinkDraft.trim()) { event.preventDefault(); addIntakeLink(); } }} placeholder="Add a source website link to this enquiry…" aria-label="Source website link" disabled={!isAdmin || intakeAnalyzing}/>
            <button className="home-intake-bar-button" type="button" disabled={!isAdmin || intakeAnalyzing || !intakeLinkDraft.trim()} onClick={addIntakeLink}><Link2 size={14}/>Add Link</button>
          </div>
          <span className="home-intake-supported">PDF, Word, PowerPoint, Excel, CSV, images, text · 20 MB each</span>
        </div>

        {intakeQueue.length > 0 && (
          <div className="home-intake-queue" aria-label="Queued intake items">
            {intakeQueue.map((item) => {
              const ext = item.kind === 'link' ? 'LINK' : item.kind === 'text' ? 'TEXT' : item.name.split('.').pop().toUpperCase();
              const kind = item.kind === 'text' ? 'text' : /^(png|jpe?g|webp)$/i.test(ext) ? 'image' : 'file';
              return <div className="home-intake-queue-item" key={item.id}>
                <span className={`home-intake-type ${item.kind === 'link' ? 'link' : kind}`}>{item.kind === 'link' ? 'LINK' : kind === 'image' ? 'IMAGE' : item.kind === 'text' ? 'TEXT' : ext}</span>
                {item.kind === 'link' ? <a className="home-intake-item-name" href={item.url} target="_blank" rel="noreferrer" title={item.url}>{item.url}</a> : <span className="home-intake-item-name" title={item.name}>{item.kind === 'text' ? item.text : item.name}</span>}
                <button type="button" aria-label={`Remove ${item.name}`} disabled={intakeAnalyzing} onClick={() => removeIntakeItem(item.id)}><X size={15}/></button>
              </div>;
            })}
          </div>
        )}

        {intakeAnalysisError && <div className="home-intake-error"><b>AI analysis could not finish.</b><span>{intakeAnalysisError}</span>{intakeRetryAvailable && <button type="button" disabled={intakeAnalyzing} onClick={() => analyzeIntakeQueue({ retrySaved: true })}>{intakeAnalyzing ? 'Retrying…' : 'Retry AI Analysis'}</button>}</div>}

        {!isAdmin && (
          <div className="home-intake-readonly">
            Administrator access is required to add or analyze enquiry inputs.
          </div>
        )}
      </section>

      <section className="stats-grid">
        <article className="stat-card">
          <div className="stat-top">
            <span>Total enquiries</span>
            <BriefcaseBusiness size={18} />
          </div>
          <div className="stat-value">{rows.length}</div>
          <div className="stat-foot">Across all service areas</div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span>Needs attention</span>
            <Clock3 size={18} />
          </div>
          <div className="stat-value">
            {rows.filter(
              (row) => row.status === "New" || row.urgency === "High"
            ).length}
          </div>
          <div className="stat-foot">
            {rows.filter((row) => row.urgency === "High").length} high-priority {rows.filter((row) => row.urgency === "High").length === 1 ? "enquiry" : "enquiries"}
          </div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span>In progress</span>
            <Activity size={18} />
          </div>
          <div className="stat-value">
            {rows.filter((row) => row.status === "In progress").length}
          </div>
          <div className="stat-foot">Currently being handled</div>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span>Closed enquiries</span>
            <Check size={18} />
          </div>
          <div className="stat-value">
            {rows.filter((row) => row.status === "Closed").length}
          </div>
          <div className="stat-foot">Successfully completed</div>
        </article>
      </section>

      <section className="home-dashboard-overview">
        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h2>Enquiries by division</h2>
              <p>Click a bar to filter enquiries by division</p>
            </div>
            {areaFilter !== "All service areas" && (
              <button
                className="clear-chart-filter"
                onClick={() => setAreaFilter("All service areas")}
              >
                Clear filter <X size={13} />
              </button>
            )}
          </div>

          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 12, right: 12, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--chart-grid)"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--chart-text)", fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--chart-text)", fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: "var(--chart-hover)" }}
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--line)",
                    borderRadius: 9,
                    color: "var(--text)",
                  }}
                />
                <Bar
                  dataKey="total"
                  radius={[5, 5, 0, 0]}
                  barSize={38}
                  cursor="pointer"
                  onClick={handleChartClick}
                >
                  {chartData.map((item) => (
                    <Cell
                      key={item.name}
                      fill={item.color}
                      opacity={
                        areaFilter === "All service areas" ||
                        areaFilter === item.area
                          ? 1
                          : 0.3
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-legend">
            {chartData.map((item) => (
              <button
                key={item.area}
                className={areaFilter === item.area ? "active" : ""}
                aria-pressed={areaFilter === item.area}
                onClick={() => handleChartClick(item)}
              >
                <i style={{ background: item.color }} />
                {item.name}
              </button>
            ))}
          </div>
        </article>

        <article className="panel home-project-activity-card">
          <div className="panel-heading">
            <div>
              <h2>Project activity</h2>
              <p>Active Marine enquiries by workflow stage</p>
            </div>
          </div>
          <div className="home-project-activity-content">
            <div
              className="home-stage-donut"
              role="img"
              aria-label={`${projectActivityTotal} active Marine projects by stage`}
              style={{ background: activityGradient }}
            >
              <div>
                <b>{projectActivityTotal}</b>
                <span>active</span>
              </div>
            </div>
            <div className="home-stage-legend">
              {projectActivityData.map((item) => (
                <div key={item.label}>
                  <i style={{ background: item.color }} />
                  <span>{item.label}</span>
                  <b>{item.count}</b>
                  <small>
                    {projectActivityTotal
                      ? Math.round(
                          (item.count / projectActivityTotal) * 100
                        )
                      : 0}
                    %
                  </small>
                </div>
              ))}
            </div>
          </div>
        </article>

        <HomeCalendarWidget
          events={calendarEvents}
          onOpen={() => setActiveDashboardSection("calendar")}
        />
      </section>

      <section className="panel table-panel">
        <div className="table-heading">
          <div>
            <div className="table-title">
              <h2>Enquiries</h2>
              <span className="count-pill">{filtered.length}</span>
            </div>
            <p>
              {areaFilter === "All service areas"
                ? "All incoming service enquiries"
                : `Filtered by ${areaFilter}`}
            </p>
          </div>

          <div className="table-controls">
            <label className="search-box">
              <Search size={15} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search enquiries"
              />
            </label>

            <select
              value={areaFilter}
              onChange={(event) => setAreaFilter(event.target.value)}
            >
              <option>All service areas</option>
              {areas.map((area) => (
                <option key={area.name}>{area.name}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option>All stages</option>
              {MARINE_PHASES.map((phase, index) => (
                <option key={phase.id} value={homeStageLabel(index)}>
                  {homeStageLabel(index)}
                </option>
              ))}
            </select>

            <button
              className="reset-button"
              onClick={() => {
                setQuery("");
                setAreaFilter("All service areas");
                setStatusFilter("All stages");
              }}
            >
              <Filter size={14} />
              Reset
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>MASTER ID</th>
                <th>CLIENT / VESSEL OR SUBJECT</th>
                <th>SERVICE / ITEM</th>
                <th>DIVISION</th>
                <th>STAGE / STATUS</th>
                <th>DOCS</th>
                <th>PROPOSAL STATUS</th>
                <th>ADVANCE</th>
                <th>DATE</th>
                <th>ACTION</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((row) => {
                const workflowProject = marineWorkflowProjects.find(
                  (project) =>
                    project.id === row.id && !project.archived
                );
                const stageIndex = workflowProject?.stageIndex ?? row.stageIndex;
                const hasMarineStage = Number.isInteger(Number(stageIndex));
                const documentCount = workflowProject?.documents?.length ?? row.projectDocuments?.length ?? 0;
                const proposalStatus = workflowProject?.proposalStatus || row.proposalStatus || '';
                const advanceStatus = workflowProject?.advanceStatus || row.advanceStatus || '';
                const advanceDetails = workflowProject?.advanceDetails || row.advanceDetails || {};
                const advanceLabel = advanceStatus === 'received' ? 'Advance Done' : advanceStatus === 'not_received' ? 'Not Received' : '';
                const divisionLabel = /marine/i.test(row.area || '') ? 'Marine'
                  : /land/i.test(row.area || '') ? 'Land'
                    : /bioenergy/i.test(row.area || '') ? 'Bioenergy'
                      : /solar/i.test(row.area || '') ? 'Solar Energy' : null;

                return (
                  <tr key={row.dbId}>
                    <td>
                      <b className="id-text">{row.id}</b>
                    </td>

                    <td>
                      <div className="client-cell">
                        <span
                          className="client-avatar"
                          style={{
                            color: areaColor(row.area),
                            background: `${areaColor(row.area)}18`,
                          }}
                        >
                          {(row.client || row.subject || "?").slice(0, 1).toUpperCase()}
                        </span>
                        <b>{row.client || row.subject || "—"}</b>
                        {row.vessel && <small>{row.vessel}</small>}
                      </div>
                    </td>

                    <td>
                      <span>{row.service || row.item || row.job || "—"}</span>
                    </td>

                    <td>
                      <span className="area-badge">
                        <i style={{ background: areaColor(row.area) }} />
                        {row.area || "—"}
                      </span>
                    </td>

                    <td>
                      <span className={`home-stage-select stage-${hasMarineStage ? stageIndex : "status"}`}>
                        {hasMarineStage ? homeStageLabel(stageIndex) : (row.status || "—")}
                      </span>
                    </td>

                    <td><span className="home-doc-count">{documentCount}</span></td>
                    <td>{proposalStatus && <span className="home-proposal-status">{proposalStatus}</span>}</td>
                    <td>{advanceStatus && <span className={`advance-status-pill advance-${advanceStatus}`}>{advanceLabel}</span>}</td>

                    <td><span className="date-text">{row.date || "—"}</span></td>
                    <td>
                      {divisionLabel && <button
                        type="button"
                        className={`home-division-action home-division-action-${divisionLabel.toLowerCase().replace(/\s+/g, '-')}`}
                        aria-label={`Open ${divisionLabel} enquiry ${row.id}`}
                        onClick={() => openDivisionEnquiry(row)}
                      >
                        Open {divisionLabel} <ArrowUpRight size={14} />
                      </button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {loadingRows && (
            <div className="empty-state">
              <span className="spinner" />
              <b>Loading enquiries…</b>
            </div>
          )}

          {!loadingRows && filtered.length === 0 && (
            <div className="empty-state">
              <FileText size={22} />
              <b>No enquiries found</b>
              <span>Try another search or change the filters.</span>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

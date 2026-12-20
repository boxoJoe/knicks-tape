// NFL standings for Giants fans: the NFC East, the NFC playoff picture (seeds
// 1-7 and the hunt), every division, and the draft order if the season ended today.
import { useState } from 'react'
import { Chips, Section } from '../../components/ui'
import { confTable, divisionTable, draftOrder, recordText, type StandTeam } from '../../data/nfl'
import { useApp } from '../../state'
import { isNyg, NflCrest } from './parts'

type View = 'div' | 'nfc' | 'afc' | 'all' | 'draft'
const CLINCH: Record<string, string> = { z: '1 seed + bye', '*': '1 seed + bye', y: 'won division', x: 'playoff spot', e: 'eliminated' }
const DIVS = ['NFC East', 'NFC North', 'NFC South', 'NFC West', 'AFC East', 'AFC North', 'AFC South', 'AFC West']

export function GiantsStandings() {
  const { giants } = useApp()
  const [view, setView] = useState<View>('div')
  const rows = giants.standings
  if (!rows.length) return <p className="empty">Standings load with the next refresh.</p>
  return (
    <div className="screen league">
      <Chips
        value={view}
        options={[
          { id: 'div', label: 'NFC East' },
          { id: 'nfc', label: 'NFC playoffs' },
          { id: 'afc', label: 'AFC playoffs' },
          { id: 'all', label: 'All divisions' },
          { id: 'draft', label: 'Draft order' },
        ]}
        onChange={setView}
      />
      {view === 'div' && <Table rows={divisionTable(rows, 'NFC East')} full />}
      {(view === 'nfc' || view === 'afc') && <Picture rows={confTable(rows, view === 'nfc' ? 'NFC' : 'AFC')} />}
      {view === 'all' &&
        DIVS.map((d) => (
          <Section key={d} title={d}>
            <Table rows={divisionTable(rows, d)} />
          </Section>
        ))}
      {view === 'draft' && <Draft rows={rows} />}
      <p className="sample">
        From ESPN. Clinched: z/* = top seed, y = division, x = playoff spot, e = eliminated.
      </p>
    </div>
  )
}

function Table({ rows, full }: { rows: StandTeam[]; full?: boolean }) {
  return (
    <div className="scroll">
      <table className="stand wide-t">
        <thead>
          <tr>
            <th className="tl">Team</th>
            <th>W-L-T</th>
            <th>PCT</th>
            <th>Div</th>
            <th>Conf</th>
            <th>Home</th>
            <th>Road</th>
            <th>PF</th>
            <th>PA</th>
            <th>Diff</th>
            <th>Strk</th>
            {full && <th>Seed</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.team.id} className={isNyg(r.team.id) ? 'me' : ''}>
              <td className="tl team-c">
                <NflCrest abbr={r.team.abbr} id={r.team.id} size="xs" />
                <span>
                  {r.team.short}
                  {r.clinch && <sup className="cl">{r.clinch}</sup>}
                </span>
              </td>
              <td>{recordText(r)}</td>
              <td>{r.pct}</td>
              <td>{r.divRec}</td>
              <td>{r.confRec}</td>
              <td>{r.home}</td>
              <td>{r.road}</td>
              <td>{r.pf}</td>
              <td>{r.pa}</td>
              <td className={r.diff.startsWith('-') ? 'neg' : 'pos'}>{r.diff}</td>
              <td className={r.strk.startsWith('W') ? 'pos' : 'neg'}>{r.strk}</td>
              {full && <td>{r.seed || '–'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Picture({ rows }: { rows: StandTeam[] }) {
  const inn = rows.filter((r) => r.seed && r.seed <= 7)
  const hunt = rows.filter((r) => !r.seed || r.seed > 7)
  const line = (r: StandTeam) => (
    <li key={r.team.id} className={`seed-row${isNyg(r.team.id) ? ' me' : ''}${r.clinch === 'e' ? ' out' : ''}`}>
      <span className="seed">{r.seed || '–'}</span>
      <NflCrest abbr={r.team.abbr} id={r.team.id} size="xs" />
      <span className="seed-team">
        <b>{r.team.short}</b>
        <small>
          {r.div}
          {r.clinch ? ` · ${CLINCH[r.clinch] ?? r.clinch}` : ''}
        </small>
      </span>
      <span className="seed-rec">{recordText(r)}</span>
    </li>
  )
  return (
    <>
      <Section title="In the playoffs">
        <ol className="seeds">{inn.map(line)}</ol>
        <p className="legend-note">1 seed gets the only bye. 2-4 are division winners, 5-7 wild cards.</p>
      </Section>
      <Section title="In the hunt">
        <ol className="seeds">{hunt.map(line)}</ol>
      </Section>
    </>
  )
}

function Draft({ rows }: { rows: StandTeam[] }) {
  const order = draftOrder(rows)
  return (
    <Section title="If the season ended today">
      <ol className="seeds draft">
        {order.map((r, i) => (
          <li key={r.team.id} className={`seed-row${isNyg(r.team.id) ? ' me' : ''}`}>
            <span className="seed">{i + 1}</span>
            <NflCrest abbr={r.team.abbr} id={r.team.id} size="xs" />
            <span className="seed-team">
              <b>{r.team.short}</b>
              <small>{r.seed && r.seed <= 7 ? 'Playoff team (final spot depends on the playoffs)' : r.conf}</small>
            </span>
            <span className="seed-rec">{recordText(r)}</span>
          </li>
        ))}
      </ol>
      <p className="legend-note">Non-playoff teams pick 1-18, worst record first. The NFL breaks ties by strength of schedule; this list uses point differential until that's known.</p>
    </Section>
  )
}

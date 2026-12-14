import { useBracket } from '../lib/data.js'
import { roundLabel } from '../lib/rounds.js'
import { useContest } from './ContestContext.jsx'
import MatchupCard from './MatchupCard.jsx'

// The most matchups a round can have and still get the stage: the Final Four
// and the Championship.
export const STAGE_MAX = 2

// The bracket's last rounds, at the top of the page: with four pets left the
// live matchups were the smallest cards on it, beside two columns of finished
// rounds. Here each is drawn large, the two pets side by side, and the board
// below becomes the record of how they got here. A link to one matchup
// (#/bracket?m=<id>) lands on its card here.
export default function LiveStage({ round, byId, focus = null }) {
  const c = useContest()
  const { matchups, totalsByRound } = useBracket(c.rounds, { openRoundId: round.id })
  const live = matchups.filter((m) => m.round_id === round.id).sort((a, b) => a.slot - b.slot)
  if (!live.length) return null
  const label = roundLabel(round.seq, c.bracketSize)
  return (
    <section className={`stage${live.length === 1 ? ' solo' : ''}`} aria-label={`The ${label}: voting now`}>
      {live.map((m) => (
        <div className={`bracket-slot${m.id === focus ? ' is-focus' : ''}`} id={`matchup-${m.id}`} key={m.id}>
          <MatchupCard matchup={m} totals={totalsByRound.get(m.round_id)} byId={byId} round={round} live big />
        </div>
      ))}
    </section>
  )
}

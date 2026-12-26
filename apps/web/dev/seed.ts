import { save, type Snapshot } from '../src/store'
import fixture from '../../../e2e/fixtures/fern-lane.json'

export async function seed(current: Snapshot | undefined) {
  const session = { configured: false, user: null }
  const url = new URL(location.href)
  const reset = url.searchParams.has('reset')
  if (reset) {
    url.searchParams.delete('reset')
    history.replaceState(null, '', url)
  }
  if (current && (!reset || !confirm('Replace this browser’s development herd with Fern Lane?'))) {
    return { session, snapshot: current }
  }
  const snapshot = await save(session, current?.version ?? 0, fixture.data as Snapshot['data'])
  return { session, snapshot }
}

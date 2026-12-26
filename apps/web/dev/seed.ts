import { isHerd } from '@rabbitry/core/model'
import type { saveLocal, Snapshot } from '../src/store'
import fixture from '../../../e2e/fixtures/fern-lane.json'

export async function seed(current: Snapshot | undefined, save: typeof saveLocal) {
  const url = new URL(location.href)
  const reset = url.searchParams.has('reset')
  if (reset) {
    url.searchParams.delete('reset')
    history.replaceState(history.state, '', url)
  }
  if (current && (!reset || !confirm('Replace this browser’s development herd with Fern Lane?'))) {
    return current
  }
  if (!isHerd(fixture.data)) throw new Error('Invalid development fixture')
  return save(current?.version ?? 0, fixture.data)
}

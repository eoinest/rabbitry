import { noGreebling } from './no-greebling.mjs'
import { requireOxfordComma } from './require-oxford-comma.mjs'

export default {
  meta: { name: 'rabbitry' },
  rules: {
    'no-greebling': noGreebling,
    'require-oxford-comma': requireOxfordComma,
  },
}

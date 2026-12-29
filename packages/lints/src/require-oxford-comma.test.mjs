import { describe, it } from 'node:test'
import { RuleTester } from 'oxlint/plugins-dev'
import plugin from '@rabbitry/lints'

RuleTester.describe = describe
RuleTester.it = it
const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } })
tester.run('require-oxford-comma', plugin.rules['require-oxford-comma'], {
  valid: [
    '<input placeholder="Name, tattoo, or breed" />',
    '<p>Choose a sire or dam.</p>',
    '<p>After import, review and save.</p>',
    '<p>Open the form, then review and save.</p>',
    '<p>Your name, phone number, and address appear here.</p>',
    '<p>Choose name, date and time, or breed.</p>',
    '<p>Save changes, and go back or close the tab.</p>',
    'const label = "Rabbits, litters. Save and close."',
    'const count = "1,000 or more"',
    'const values = [name, tattoo, breed]',
  ],
  invalid: [
    {
      code: `<input placeholder={rabbits ? 'Name, tattoo or breed' : 'Search records'} />`,
      errors: [{ message: 'Use an Oxford comma before “or” in a list of three or more items.' }],
    },
    { code: '<button aria-label="Add, edit or delete" />', errors: 1 },
    { code: '<p>Your name, phone number\n and address appear here.</p>', errors: 1 },
    { code: 'const format = { description: "Rabbits, litters and wool records." }', errors: 1 },
    { code: 'setError(`Use JPEG, PNG, GIF or WebP.`)', errors: 1 },
    { code: '<p>Neither names, tags nor dates match.</p>', errors: 1 },
  ],
})

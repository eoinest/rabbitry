import { describe, it } from 'node:test'
import { RuleTester } from 'oxlint/plugins-dev'
import plugin from '@rabbitry/lints'

RuleTester.describe = describe
RuleTester.it = it
const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } })
tester.run('no-greebling', plugin.rules['no-greebling'], {
  valid: [
    '<section><h1>Your rabbitry</h1><div><button>Add rabbit</button></div></section>',
    '<><h1>{name}</h1><p>{breed} · #{id}</p></>',
    '<><h2>Delete?</h2><p>This permanently deletes rabbit #{id}.</p></>',
    '<><h2>Import</h2><p role="alert">This replaces the current herd.</p></>',
    '<><h2>Import</h2><input /><p>Choose an XML file.</p></>',
  ],
  invalid: [
    {
      code: `<section>
        <h1>Your rabbitry</h1>
        <p className="mt-3 text-sm">Keep pedigrees, litters and wool records together.</p>
      </section>`,
      errors: 1,
    },
    {
      code: '<><h2>Litters</h2>{/* comment */}<small>View <em>all</em> litters.</small></>',
      errors: 1,
    },
    { code: '<><h3>{title}</h3><span>{"Everything in one place"}</span></>', errors: 1 },
    { code: '<><h1>Wool</h1>{show && <p>Track your wool.</p>}</>', errors: 1 },
  ],
})

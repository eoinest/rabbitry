const introduction = /^(?:after|before|for|if|once|since|to|unless|when|while)\b/i
const startsWithConnector = /^(?:and|or|nor|then)\b/i
// Limit the match to short list items to avoid treating entire clauses as items.
const joinedItems = /^(?:[\p{L}\p{N}’'-]+\s+){1,4}?(and|or|nor)\s+[\p{L}\p{N}]/iu

function missingComma(text) {
  for (const sentence of text.split(/[.!?;:]/)) {
    const parts = sentence.trim().split(/,\s+/)
    for (let i = 1; i < parts.length; i++) {
      // “After import, review and save” has an introduction and a pair.
      if (!parts[i - 1] || (i === 1 && introduction.test(parts[0]))) continue
      // Allow compound items in a punctuated list, e.g. “name, date and time, or breed”.
      if (startsWithConnector.test(parts[i]) || startsWithConnector.test(parts[i + 1] ?? ''))
        continue
      const match = joinedItems.exec(parts[i])
      if (match) return match[1]
    }
  }
}

export const requireOxfordComma = {
  create(context) {
    function check(node, text) {
      if (!text?.includes(',')) return
      const word = missingComma(text)
      if (word) {
        context.report({
          node,
          message: `Use an Oxford comma before “${word}” in a list of three or more items.`,
        })
      }
    }
    return {
      JSXText: (node) => check(node, node.value),
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value)
      },
      TemplateElement: (node) => check(node, node.value.cooked),
    }
  },
}

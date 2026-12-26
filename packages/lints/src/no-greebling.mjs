function isVisibleChild(node) {
  if (node.type === 'JSXText') return node.value.trim() !== ''
  return node.type !== 'JSXExpressionContainer' || node.expression.type !== 'JSXEmptyExpression'
}

// Only flag literal copy. Mixed or dynamic content often identifies a record.
function isStaticCopy(node) {
  if (node.type === 'JSXText') return true
  if (node.type === 'JSXExpressionContainer') return isStaticCopy(node.expression)
  if (node.type === 'Literal') return typeof node.value === 'string' && !!node.value.trim()
  if (node.type === 'TemplateLiteral') return node.expressions.length === 0
  if (node.type === 'LogicalExpression' && node.operator === '&&') return isStaticCopy(node.right)
  if (node.type === 'JSXElement') {
    const { name, attributes } = node.openingElement
    if (!['p', 'span', 'small', 'div', 'strong', 'em', 'b', 'i'].includes(name.name)) return false
    if (
      attributes.some(
        (a) => a.name?.name === 'role' && ['alert', 'status'].includes(a.value?.value),
      )
    ) {
      return false
    }
  } else if (node.type !== 'JSXFragment') return false
  const content = node.children.filter(isVisibleChild)
  return content.length > 0 && content.every(isStaticCopy)
}

export const noGreebling = {
  create(context) {
    function checkChildren(parent) {
      let afterHeading = false
      for (const child of parent.children) {
        if (!isVisibleChild(child)) continue
        if (afterHeading && isStaticCopy(child)) {
          context.report({
            node: child,
            message:
              'Remove the decorative subtitle. Put essential guidance next to the relevant control.',
          })
        }
        afterHeading = /^h[1-6]$/.test(child.openingElement?.name.name)
      }
    }
    return { JSXElement: checkChildren, JSXFragment: checkChildren }
  },
}

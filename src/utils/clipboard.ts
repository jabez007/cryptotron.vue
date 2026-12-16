export async function copyText(text: string): Promise<boolean> {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
    // Plain HTTP on the LAN may only offer selection-based copy.
    const previous = document.activeElement
    const field = document.createElement('textarea')
    try {
      field.value = text
      field.style.cssText = 'position:fixed;left:-9999px;top:0'
      document.body.appendChild(field)
      field.focus({ preventScroll: true })
      field.select()
      return document.execCommand('copy')
    } finally {
      field.remove()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  } catch {
    return false
  }
}

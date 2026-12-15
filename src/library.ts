import * as cipher from '@jabez007/cryptotron.js/lite'

const samples: Record<string, (text: string) => string> = {
  caesar: cipher.caesar.encrypt({ shift: 13 }),
  affine: cipher.affine.encrypt({ alpha: 1, beta: 1 }),
  substitution: cipher.substitution.encrypt({ cipherAlphabet: 'qwertyuiopasdfghjklzxcvbnm' }),
  vigenere: cipher.vigenere.encrypt({ keyword: 'LEMON' }),
  autokey: cipher.autokey.encrypt({ primer: 'B' }),
  beaufort: cipher.beaufort.encrypt({ keyword: 'KEY' }),
  'rail-fence': cipher.railFence.encrypt({ rails: 3 }),
  columnar: cipher.columnar.encrypt({ keyword: 'CAB' }),
  polybius: cipher.polybius.encrypt({ keyword: '', cipherChars: 'ABCDE' }),
  playfair: cipher.playfair.encrypt({ keyword: 'MONARCHY' }),
}

export const library = [
  [
    'caesar',
    'Caesar',
    'Substitution',
    'Shift every letter by the same distance. Try ROT13 twice to get back to the original message.',
    'HELLO',
  ],
  [
    'affine',
    'Affine',
    'Substitution',
    'Multiply each letter index by a factor, then add an offset.',
    'HELLO',
  ],
  [
    'substitution',
    'Simple substitution',
    'Substitution',
    'Replace the alphabet with a shuffled permutation.',
    'ABC',
  ],
  [
    'vigenere',
    'Vigenère',
    'Polyalphabetic',
    'A repeating keyword changes the shift on each letter.',
    'ATTACK · LEMON',
  ],
  [
    'autokey',
    'Autokey',
    'Polyalphabetic',
    'Extend a short primer with letters from the message itself.',
    'ABC · B',
  ],
  [
    'beaufort',
    'Beaufort',
    'Polyalphabetic',
    'Subtract each letter from a repeating key. The same operation reverses the cipher.',
    'ABC · KEY',
  ],
  [
    'rail-fence',
    'Rail-Fence',
    'Transposition',
    'Write along a zigzag and read across the rails.',
    'HELLO · 3 rails',
  ],
  [
    'columnar',
    'Columnar',
    'Transposition',
    'Write into columns, then read in the order given by a keyword.',
    'ABCDEF · CAB',
  ],
  [
    'polybius',
    'Polybius',
    'Grid & fractionation',
    'Find each letter at a row and column in a keyed square.',
    'HELLO',
  ],
  [
    'playfair',
    'Playfair',
    'Grid & fractionation',
    'Move pairs of letters through a square. Repeated letters need a spacer.',
    'HELLO · MONARCHY',
  ],
  [
    'bacon',
    "Bacon's encoding",
    'Steganography',
    'Use two styles of lettering to conceal a five-bit code.',
    'C',
    'aaaba',
  ],
  [
    'emoji-smuggling',
    'Emoji smuggling',
    'Steganography',
    'Hide a message in invisible Unicode characters. Reveal the payload to inspect it.',
    'HELLO + 👍',
    '👍',
  ],
  [
    'acrostic',
    'Acrostics',
    'Steganography',
    'Conceal letters at the start or end of each line.',
    'CAT',
    'Cold\nAmber\nTerminal',
  ],
].map(([id, label, category, description, input, output]) => {
  const [example, key] = input.split(' · ')
  return {
    id,
    name: 'cryptotron-' + id,
    label,
    category,
    description,
    example,
    key,
    output,
    preview: samples[id],
  }
})

export const destinations = [
  { name: 'cryptotron-home', label: 'Home', category: '' },
  { name: 'cryptotron-builder', label: 'Chain Builder', category: '' },
  { name: 'cryptotron-intercepts', label: 'Intercepts', category: '' },
  { name: 'cryptotron-about', label: 'About', category: '' },
  ...library,
]

export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s-]/g, '')
}

export function matches(text: string, query: string) {
  const source = normalize(text)
  let index = -1
  for (const char of normalize(query)) {
    index = source.indexOf(char, index + 1)
    if (index === -1) return false
  }
  return true
}

export function movement() {
  let lastG = 0
  return (key: string, current: number, length: number) => {
    const first = key === 'g' && Date.now() - lastG < 550
    lastG = key === 'g' && !first ? Date.now() : 0
    if (first || key === 'Home') return 0
    if (key === 'G' || key === 'End') return length - 1
    if (['j', 'l', 'ArrowDown', 'ArrowRight'].includes(key)) return (current + 1) % length
    if (['k', 'h', 'ArrowUp', 'ArrowLeft'].includes(key)) return (current + length - 1) % length
    return current
  }
}

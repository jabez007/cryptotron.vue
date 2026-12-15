export default (parentRouteName?: string) => {
  const rootPath = parentRouteName ? '' : '/'
  return [
    {
      name: 'cryptotron-home',
      path: rootPath,
      component: () => import('@/views/HomeView.vue'),
    },
    {
      name: 'cryptotron-about',
      path: `${rootPath}about`,
      component: () => import('@/views/AboutView.vue'),
    },
    {
      name: 'cryptotron-builder',
      path: `${rootPath}builder`,
      component: () => import('@/views/BuilderView.vue'),
    },
    {
      name: 'cryptotron-intercepts',
      path: `${rootPath}intercepts`,
      component: () => import('@/views/InterceptView.vue'),
    },
    /***************************************************/
    {
      name: 'cryptotron-affine',
      path: `${rootPath}affine`,
      component: () => import('@/views/AffineView.vue'),
    },
    {
      name: 'cryptotron-autokey',
      path: `${rootPath}autokey`,
      component: () => import('@/views/AutokeyView.vue'),
    },
    {
      name: 'cryptotron-beaufort',
      path: `${rootPath}beaufort`,
      component: () => import('@/views/BeaufortView.vue'),
    },
    {
      name: 'cryptotron-caesar',
      path: `${rootPath}caesar`,
      component: () => import('@/views/CaesarView.vue'),
    },
    {
      name: 'cryptotron-substitution',
      path: `${rootPath}substitution`,
      component: () => import('@/views/SubstitutionView.vue'),
    },
    {
      name: 'cryptotron-vigenere',
      path: `${rootPath}vigenere`,
      component: () => import('@/views/VigenereView.vue'),
    },
    {
      name: 'cryptotron-polybius',
      path: `${rootPath}polybius`,
      component: () => import('@/views/PolybiusView.vue'),
    },
    {
      name: 'cryptotron-rail-fence',
      path: `${rootPath}rail-fence`,
      component: () => import('@/views/RailFenceView.vue'),
    },
    {
      name: 'cryptotron-columnar',
      path: `${rootPath}columnar`,
      component: () => import('@/views/ColumnarView.vue'),
    },
    {
      name: 'cryptotron-playfair',
      path: `${rootPath}playfair`,
      component: () => import('@/views/PlayfairView.vue'),
    },
    {
      name: 'cryptotron-bacon',
      path: `${rootPath}bacon`,
      component: () => import('@/views/BaconView.vue'),
    },
    {
      name: 'cryptotron-emoji-smuggling',
      path: `${rootPath}emoji-smuggling`,
      component: () => import('@/views/EmojiSmugglingView.vue'),
    },
    {
      name: 'cryptotron-acrostic',
      path: `${rootPath}acrostic`,
      component: () => import('@/views/AcrosticsView.vue'),
    },
  ]
}

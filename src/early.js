// Put into the page by vite.config.ts, with APPS filled in: { <app>: { n: name, js: [code files], data: [data files] } }.
// Works out which app will open, the way initialBrand() in brand.ts does, and asks for its code and
// news while the main script is still downloading. A wrong guess costs a little data and nothing else.
;(function (all) {
  var id = 'knicks'
  try {
    var next = (sessionStorage.getItem('kt.next') || '').split(' ')
    var asked = Object.keys(all).find(function (b) {
      return b !== 'knicks' && (location.search.includes('app=' + b) || location.hash.startsWith('#' + b))
    })
    id = all[next[1]] && Date.now() - Number(next[0]) < 30e3 ? next[1] : asked || localStorage.getItem('kt.brand') || id
  } catch (_) {
    /* storage off */
  }
  var app = all[id] || all.knicks
  window.__opening = app.n
  window.__early = {}
  app.data.forEach(function (f) {
    window.__early[f] = fetch('./' + f)
    window.__early[f].catch(function () {}) // published.ts asks again
  })
  app.js.forEach(function (f) {
    var l = document.createElement('link')
    l.rel = 'modulepreload'
    l.crossOrigin = ''
    l.href = './' + f
    document.head.append(l)
  })
})(APPS)

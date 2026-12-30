// Capydown landing page — progressive enhancement only.
(function () {
  'use strict'
  var nav = document.querySelector('.nav')
  function onScroll() {
    if (nav) nav.classList.toggle('is-stuck', window.scrollY > 8)
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
})()

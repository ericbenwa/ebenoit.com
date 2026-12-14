/* ebenoit.com, 2027 redesign */
(function () {
  'use strict';

  function track(name, params) {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
  }

  // Portrait easter egg: laser eyes on click.
  var egg = document.querySelector('.egg');
  if (egg) {
    egg.addEventListener('click', function () {
      if (egg.classList.contains('on')) return;
      egg.classList.add('on');
      track('portrait_easter_egg');
      setTimeout(function () { egg.classList.remove('on'); }, 2400);
    });
  }

  // "+" in the footer reveals organizations, books and patents.
  var plus = document.querySelector('.plus');
  var clients = document.getElementById('clients');
  var foot = document.getElementById('contact');
  var closing = false;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var scrollBehavior = reduce ? 'auto' : 'smooth';

  if (plus && clients) {
    plus.addEventListener('click', function () {
      var open = plus.getAttribute('aria-expanded') === 'true';
      if (open) {
        if (closing) return;
        closing = true;
        plus.setAttribute('aria-expanded', 'false');
        clients.classList.add('out');
        if (foot) foot.scrollIntoView({ behavior: scrollBehavior, block: 'end' });
        setTimeout(function () {
          clients.hidden = true;
          clients.classList.remove('out');
          closing = false;
        }, reduce ? 0 : 460);
        return;
      }
      clients.hidden = false;
      plus.setAttribute('aria-expanded', 'true');
      track('clients_open');
      setTimeout(function () {
        clients.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
      }, 80);
    });
  }

  // GA4 events for contact links (mailto clicks are not tracked automatically).
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-track]');
    if (a) track(a.getAttribute('data-track'), { link_url: a.href });
  });
})();

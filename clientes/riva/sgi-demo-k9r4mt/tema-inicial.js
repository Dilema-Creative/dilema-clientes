/* La maqueta es solo modo oscuro: se fija antes de pintar. */
(function () {
  document.documentElement.setAttribute('data-tema', 'oscuro');
  try { localStorage.removeItem('riva-sgi-tema'); } catch (e) {}
})();

// runs after page-5 and a reload: the palette in use comes from the link, the colors people made come from this browser's memory
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), S = CM.state, bad = []; if (document.getElementById('intro').open) document.getElementById('introSkip').click();
if (S.palette !== 'even') bad.push(`palette ${S.palette}`); if (S.myMode !== 'each' || !S.myPicks || S.myPicks[4] !== '#123abc' || S.myPicks[0] !== '#0a64ff') bad.push(`colors ${S.myMode} ${S.myPicks}`);
document.querySelector('[data-palette="mine"]').click(); await wait(100); if (document.getElementById('legend').children[4].style.backgroundColor !== 'rgb(18, 58, 188)') bad.push('the legend does not show them'); if (CM.problems.length) bad.push(...CM.problems);
return { afterReload: bad.length ? bad : 'all good' };

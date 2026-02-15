const data = require('./storage/session_2026_02_15_12/page.json');

console.log('='.repeat(70));
console.log('PHASE 3 HARDENING - VALIDATION REPORT');
console.log('='.repeat(70));

data.pages.forEach((page, idx) => {
  console.log(`\n[Page ${idx}] ${page.url}`);
  const la = page.layoutAnalysis;
  const sm = la.structuralMetrics;
  
  console.log('1. NEW METRICS (8 fields):');
  console.log(`   totalSections: ${sm.totalSections}`);
  console.log(`   totalForms: ${sm.totalForms}`);
  console.log(`   totalTables: ${sm.totalTables}`);
  console.log(`   totalNavs: ${sm.totalNavs}`);
  console.log(`   totalHeaders: ${sm.totalHeaders}`);
  console.log(`   totalFooters: ${sm.totalFooters}`);
  console.log(`   totalDivs: ${sm.totalDivs}`);
  console.log(`   totalDepth: ${sm.totalDepth}`);
  
  console.log('2. LAYOUT WEIGHT SCORE:');
  const calc = (la.repeatBlocks.length * 3) + (la.blocks.length * 5) + (sm.totalSections * 2) + const data = require('./storage/session_2026_02_15_12/page.json');

console.log('='.repeagt
console.log('='.repeat(70));
console.log('PHASE 3 HARDENING - VA);
console.log('PHASE 3 HARDEN{lconsole.log('='.repeat(70));

data.pages.forEach((pa ?
data.pages.forEach((page, ons  console.log(`\n[Page ${idx}] ${pI   const la = page.layoutAnalysis;
  const sm')  const sm = la.structuralMetricnc  
  console.log('1. NEW METRICS    on  console.log(`   totalSections: ${sm.totalim  console.log(`   totalForms: ${sm.totalForms}`);
  co

  console.log(`   totalTables: ${sm.totalle.log('P  console.log(`   totalNavs: ${sm.totalNavs}d workin  co
console.log('='.repeat(70));
